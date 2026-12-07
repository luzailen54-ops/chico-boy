import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {resolve,join} from 'node:path';
import {existsSync,mkdirSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import EmbeddedPostgres from 'embedded-postgres';
import {PrismaClient} from '../src/generated/client-commercial/client.ts';
import {verifyPassword} from 'better-auth/crypto';
const root=resolve(import.meta.dirname,'..');process.chdir(root);
const base=resolve('../../work/verification'),directory=resolve(process.env.CLOUD_TEST_DATA_DIR??join(base,'cloud-data-01'));
if(!directory.startsWith(base+'\\')&&!directory.startsWith(base+'/'))throw Error('Solo datos aislados de verificación.');
if(existsSync(join(directory,'database','PG_VERSION')))throw Error('Selecciona una carpeta de prueba nueva.');
mkdirSync(directory,{recursive:true});mkdirSync(join(directory,'tmp'),{recursive:true});process.env.TEMP=join(directory,'tmp');process.env.TMP=process.env.TEMP;
const port=await new Promise(ok=>{const server=createServer();server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(()=>ok(port));});}),password=randomBytes(24).toString('hex'),url=`postgresql://cloud_test:${password}@127.0.0.1:${port}/cloud_test`;
const pg=new EmbeddedPostgres({databaseDir:join(directory,'database'),user:'cloud_test',password,port,persistent:true,postgresFlags:['-h','127.0.0.1'],onLog:()=>{},onError:()=>{}});
let db,app;
const env={...process.env,DATABASE_URL:url,BETTER_AUTH_URL:'http://127.0.0.1:3103',BETTER_AUTH_SECRET:randomBytes(48).toString('base64url'),LOCAL_DEVELOPMENT:'1',BACKUP_WORKER_ENABLED:'0',NEXT_TELEMETRY_DISABLED:'1'};
async function cli(command,input,extra={}){return new Promise((ok,no)=>{const child=spawn(process.execPath,['--import','tsx','scripts/cloud.mjs',command],{cwd:root,env:{...env,...extra},stdio:['pipe','pipe','pipe'],windowsHide:true}),chunks=[],errors=[];child.stdout.on('data',b=>chunks.push(b));child.stderr.on('data',b=>errors.push(b));child.on('error',no);child.on('exit',code=>ok({code,out:Buffer.concat(chunks).toString(),err:Buffer.concat(errors).toString()}));child.stdin.end(input?JSON.stringify(input):'');});}
try{
 await pg.initialise();await pg.start();await pg.createDatabase('cloud_test');db=new PrismaClient({datasourceUrl:url});
 let result=await cli('status');assert.equal(result.code,0,result.err);let state=JSON.parse(result.out);assert.equal(state.connection,'ok');assert.equal(state.tables,false);assert.ok(state.pending.length>0);
 const input={name:'Administrador nube prueba',email:'cloud-admin@test.local',password:'123456',confirmation:'123456'};
 result=await cli('setup',input);assert.equal(result.code,0,result.err+'\n'+result.out);assert.ok(result.out.includes('Superadministrador creado'));assert.ok(!result.out.includes(input.password));assert.ok(!result.out.includes(password));
 result=await cli('status');assert.equal(result.code,0,result.err);state=JSON.parse(result.out);assert.equal(state.users,1);assert.equal(state.superadmins,1);assert.deepEqual(state.pending,[]);assert.deepEqual(state.failed,[]);assert.equal(state.localHistory,false);assert.equal(state.prismaHistory,true);
 assert.equal(await db.product.count(),0);assert.equal(await db.posSale.count(),0);assert.equal(await db.cashRegister.count(),1);assert.equal((await db.moduleSetting.findUniqueOrThrow({where:{key:'sales'}})).enabled,true);
 const admin=await db.user.findUniqueOrThrow({where:{email:input.email}}),before=await db.account.findUniqueOrThrow({where:{providerId_accountId:{providerId:'credential',accountId:admin.id}}});assert.ok(await verifyPassword({hash:before.password,password:input.password}));
 await db.moduleSetting.update({where:{key:'catalog'},data:{enabled:false}});result=await cli('setup',{...input,password:'654321',confirmation:'654321'});assert.equal(result.code,0,result.err);assert.ok(result.out.includes('Ya existe'));assert.equal(await db.user.count(),1);assert.equal((await db.account.findUniqueOrThrow({where:{id:before.id}})).password,before.password);assert.equal((await db.moduleSetting.findUniqueOrThrow({where:{key:'catalog'}})).enabled,false);
 result=await cli('migrate');assert.equal(result.code,0,result.err);
 await db.$executeRawUnsafe('CREATE TABLE "_local_migrations" (name text PRIMARY KEY, checksum text NOT NULL)');result=await cli('setup',input);assert.equal(result.code,1);assert.ok(result.err.includes('historial del iniciador local'));assert.equal((await db.account.findUniqueOrThrow({where:{id:before.id}})).password,before.password);await db.$executeRawUnsafe('DROP TABLE "_local_migrations"');
 result=await cli('status',null,{DATABASE_URL:'postgresql://cloud_test:wrong@127.0.0.1:'+port+'/cloud_test'});assert.equal(result.code,1);assert.ok(!result.err.includes('wrong@'));assert.ok(result.err.includes('DATABASE_URL'));
 app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3103','-H','127.0.0.1'],{cwd:root,env,stdio:'ignore',windowsHide:true});let ready=false;for(let i=0;i<60;i++){try{if((await fetch(env.BETTER_AUTH_URL+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(ok=>setTimeout(ok,500));}assert.ok(ready,'Servidor de prueba listo');
 const login=await fetch(env.BETTER_AUTH_URL+'/api/auth/sign-in/email',{method:'POST',headers:{Origin:env.BETTER_AUTH_URL,'Content-Type':'application/json'},body:JSON.stringify({email:input.email,password:input.password})});assert.equal(login.status,200,await login.clone().text());const cookie=login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');assert.equal((await fetch(env.BETTER_AUTH_URL+'/admin',{headers:{cookie}})).status,200);assert.equal((await fetch(env.BETTER_AUTH_URL+'/admin/pos',{headers:{cookie}})).status,200);
 const username = 'chicoboy.admin';
 await db.user.update({ where: { id: admin.id }, data: { username } });
 const usernameLogin = await fetch(env.BETTER_AUTH_URL + '/api/auth/sign-in/username', {
  method: 'POST',
  headers: { Origin: env.BETTER_AUTH_URL, 'Content-Type': 'application/json' },
  body: JSON.stringify({ username, password: input.password })
 });
 assert.equal(usernameLogin.status, 200, await usernameLogin.clone().text());
 const usernameCookie = usernameLogin.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
 assert.equal((await fetch(env.BETTER_AUTH_URL + '/admin', { headers: { cookie: usernameCookie } })).status, 200);
 console.log('NUBE VERIFICADA: base vacía, migraciones Prisma, seed, administrador de seis caracteres, acceso HTTP y POS, reejecución sin duplicar ni cambiar clave/configuración, historial local rechazado, conexión errada sin secretos. Datos aislados.');
}catch(e){console.error(e.stack);process.exitCode=1;}
finally{app?.kill();await db?.$disconnect();const binaries=await import(`@embedded-postgres/${process.platform==='win32'?'windows':process.platform}-${process.arch}`);if(pg.process){const result=spawnSync(binaries.pg_ctl,['-D',join(directory,'database'),'-m','fast','-w','-t','15','stop'],{stdio:'ignore',timeout:20000});pg.process=undefined;if(result.status!==0){console.error('Revisa el cierre del PostgreSQL aislado.');process.exitCode=1;}}}
process.exit(process.exitCode??0);
