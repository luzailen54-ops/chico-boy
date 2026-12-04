import {readFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createServer} from 'node:net';
import {spawnSync} from 'node:child_process';
import {createInterface,emitKeypressEvents} from 'node:readline';
import EmbeddedPostgres from 'embedded-postgres';
import {PrismaClient} from '../src/generated/client-commercial/client.ts';
import {recoverLocalSuperadmin} from '../src/modules/identity/passwords.ts';
const root=resolve(import.meta.dirname,'..');process.chdir(root);
const local=process.env.LOCAL_DATA_DIR?resolve(process.env.LOCAL_DATA_DIR):join(root,'.local');
if(process.env.LOCAL_DATA_DIR&&(process.env.LOCAL_CHECK!=='1'||local===join(root,'.local')))throw Error('La recuperación normal utiliza la carpeta .local de esta instalación.');
let port=Number(process.env.LOCAL_CHECK==='1'?process.env.LOCAL_DB_PORT??0:0);
let db,pg,binaries;
async function secret(label){process.stdout.write(label);emitKeypressEvents(process.stdin);const wasRaw=process.stdin.isRaw;process.stdin.setRawMode(true);process.stdin.resume();try{return await new Promise((ok,no)=>{let value='';function keypress(text,key){if(key?.ctrl&&key.name==='c'){cleanup();no(Error('Recuperación cancelada.'));}else if(key?.name==='return'||key?.name==='enter'){cleanup();ok(value);}else if(key?.name==='backspace')value=[...value].slice(0,-1).join('');else if(text&&!key?.ctrl&&!key?.meta&&!text.includes('\x1b'))value+=text.replace(/[\r\n\x00-\x1f\x7f]/g,'');}function cleanup(){process.stdin.off('keypress',keypress);}process.stdin.on('keypress',keypress);});}finally{process.stdin.setRawMode(wasRaw??false);process.stdin.pause();process.stdout.write('\n');}}
async function input(){if(!process.stdin.isTTY){let text='';for await(const chunk of process.stdin){text+=chunk;if(text.length>2000)throw Error('Entrada inválida.');}return JSON.parse(text);}const rl=createInterface({input:process.stdin,output:process.stdout});const email=await new Promise(ok=>rl.question('Correo del superadministrador: ',ok));rl.close();const code=await secret('Código privado de recuperación (oculto): '),password=await secret('Nueva contraseña, mínimo 6 caracteres (oculta): '),confirmation=await secret('Repite la nueva contraseña (oculta): ');return {email,code,password,confirmation};}
try{
 console.log('RECUPERACIÓN LOCAL DE CHICO BOY\nCierra el programa antes de continuar. Se requiere el código generado en Mi cuenta.');
 if(!existsSync(join(local,'config.json'))||!existsSync(join(local,'database','PG_VERSION')))throw Error('No se encontró una instalación local existente. No se creó ni modificó ninguna base.');
 binaries=await import(`@embedded-postgres/${process.platform==='win32'?'windows':process.platform}-${process.arch}`);const status=spawnSync(binaries.pg_ctl,['-D',join(local,'database'),'status'],{stdio:'ignore',timeout:10000});if(status.status===0)throw Error('Chico Boy sigue abierto. Cierra su ventana y vuelve a ejecutar la recuperación.');
 await new Promise((ok,no)=>{const server=createServer();server.once('error',e=>no(Error(e.code==='EADDRINUSE'?'El puerto de la base está ocupado. Cierra Chico Boy antes de recuperar.':'No se pudo comprobar el puerto local: '+e.code)));server.listen(port,'127.0.0.1',()=>{port=server.address().port;server.close(ok);});});
 const values=await input();if(typeof values.email!=='string'||typeof values.code!=='string'||typeof values.password!=='string'||values.password!==values.confirmation)throw Error('Revisa correo, código y que ambas contraseñas coincidan.');
 const config=JSON.parse(readFileSync(join(local,'config.json'),'utf8'));if(!config.databasePassword)throw Error('Configuración local inválida.');
 pg=new EmbeddedPostgres({databaseDir:join(local,'database'),user:'chicoboy',password:config.databasePassword,port,persistent:true,postgresFlags:['-h','127.0.0.1'],onLog:()=>{},onError:()=>{}});await pg.start();
 db=new PrismaClient({datasourceUrl:`postgresql://chicoboy:${encodeURIComponent(config.databasePassword)}@127.0.0.1:${port}/chicoboy`});
 await recoverLocalSuperadmin(db,values.email,values.code,values.password);
 console.log('Contraseña recuperada. Se cerraron las sesiones anteriores y se consumió el código.\nAbre INICIAR-CHICO-BOY.cmd, entra con tu nueva contraseña y genera otro código en Mi cuenta.');
}catch(error){console.error(error?.name==='ZodError'?'La contraseña debe tener de 6 a 128 caracteres y no ser solo espacios.':error instanceof Error&&!('code' in error)?error.message:'No se pudo recuperar. Revisa la instalación y el código privado.');process.exitCode=1;}
finally{await db?.$disconnect();if(pg?.process){const stopped=spawnSync(binaries.pg_ctl,['-D',join(local,'database'),'-m','fast','-w','-t','15','stop'],{stdio:'ignore',timeout:20000});pg.process=undefined;if(stopped.status!==0){console.error('No se pudo confirmar el cierre de PostgreSQL. Revisa el proceso antes de volver a iniciar Chico Boy.');process.exitCode=1;}}}

process.exit(process.exitCode??0);
