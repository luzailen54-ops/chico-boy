import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readdirSync,readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {PrismaClient} from '../src/generated/client-commercial/client.ts';
import {createInitialCloudAdmin} from '../src/modules/identity/bootstrap.ts';
import {initialAdminInput} from './lib/terminal.mjs';
const root=resolve(fileURLToPath(new URL('..',import.meta.url)));process.chdir(root);
const command=process.argv[2]??'status';
const db=new PrismaClient();
function safe(text){let output=String(text).replace(/postgres(?:ql)?:\/\/[^\s'"<>]+/gi,'[conexión privada]');try{const u=new URL(process.env.DATABASE_URL);for(const value of [u.password,decodeURIComponent(u.password)])if(value)output=output.split(value).join('[privado]');}catch{}return output;}
async function run(args){await new Promise((ok,no)=>{const child=spawn(process.execPath,args,{cwd:root,env:process.env,stdio:['ignore','pipe','pipe'],windowsHide:true});child.stdout.on('data',b=>process.stdout.write(safe(b)));child.stderr.on('data',b=>process.stderr.write(safe(b)));child.once('error',()=>no(Error('No se pudo ejecutar la herramienta incluida en el contenedor.')));child.once('exit',code=>code===0?ok():no(Error('La preparación se detuvo. No se creó ni se cambió ninguna cuenta de administrador.')));});}
async function inspect(){const [r]=await db.$queryRaw`SELECT to_regclass('public."User"') IS NOT NULL AS users, to_regclass('public."Role"') IS NOT NULL AS roles, to_regclass('public."_prisma_migrations"') IS NOT NULL AS prisma, to_regclass('public."_local_migrations"') IS NOT NULL AS local`;
 const files=readdirSync(join(root,'prisma','migrations')).filter(n=>/^\d/.test(n)).sort();
 const history=r.prisma?await db.$queryRaw`SELECT migration_name,checksum,finished_at,rolled_back_at FROM "_prisma_migrations" ORDER BY started_at`:[];
 const active=history.filter(h=>!h.rolled_back_at),applied=active.filter(h=>h.finished_at).map(h=>h.migration_name),pending=files.filter(n=>!applied.includes(n)),failed=active.filter(h=>!h.finished_at).map(h=>h.migration_name);
 return {connection:'ok',tables:r.users,roles:r.roles,prismaHistory:r.prisma,localHistory:r.local,pending,failed,users:r.users?await db.user.count():0,superadmins:r.users&&r.roles?await db.userRole.count({where:{role:{key:'SUPERADMIN'}}}):0,history};}
try{
 if(!['status','setup','migrate'].includes(command))throw Error('Usa status, migrate o setup.');
 const state=await inspect();
 if(command==='status'){const {history,...publicState}=state;console.log(JSON.stringify(publicState,null,2));}
 else{
  if(state.localHistory)throw Error('Esta base contiene historial del iniciador local. No se aplicaron cambios: requiere conciliar migraciones antes de usar Prisma en producción.');
  if(state.tables&&!state.prismaHistory)throw Error('Hay tablas existentes sin historial Prisma. No se aplicaron cambios: requiere una revisión de migración/importación.');
  if(state.failed.length)throw Error('Hay una migración incompleta. Requiere revisión antes de continuar.');
  // Prisma validates checksums too; never accept an edited migration in this tool.
  const {createHash}=await import('node:crypto');for(const h of state.history.filter(h=>h.finished_at&&!h.rolled_back_at)){if(!readdirSync(join(root,'prisma','migrations')).includes(h.migration_name)||createHash('sha256').update(readFileSync(join(root,'prisma','migrations',h.migration_name,'migration.sql'))).digest('hex')!==h.checksum)throw Error('El historial aplicado no coincide con los archivos de esta versión. No se aplicaron cambios.');}
  await db.$disconnect();await run(['node_modules/prisma/build/index.js','migrate','deploy']);
  if(command==='setup'){
   if(await db.userRole.count({where:{role:{key:'SUPERADMIN'}}})){console.log('Ya existe un superadministrador. Se conservó su contraseña y configuración. Usa Mi cuenta para cambiarla.');}
   else{await run(['--import','tsx','prisma/seed.ts']);const input=await initialAdminInput();const user=await createInitialCloudAdmin(db,input);console.log('Superadministrador creado: '+user.email+'\nUsa la contraseña que acabas de introducir. No se imprimió ni guardó en archivos de texto.');}
  }
 }
}catch(e){console.error(e?.name==='ZodError'?'Revisa nombre, correo, contraseña de 6 a 128 caracteres y confirmación.':e instanceof Error&&!('code' in e)&&!e.name.startsWith('Prisma')?safe(e.message):'No se pudo revisar o preparar la base. Revisa DATABASE_URL, SSL, permisos y conexión. No compartas las credenciales.');process.exitCode=1;}
finally{await db.$disconnect();}
