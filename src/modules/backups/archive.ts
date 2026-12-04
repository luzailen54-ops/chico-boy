import {resolve,join,sep} from "node:path";
import {createReadStream,createWriteStream,existsSync} from "node:fs";
import {mkdir,stat,lstat,copyFile,rename,rm} from "node:fs/promises";
import {createHash} from "node:crypto";
import {spawn} from "node:child_process";
import {pipeline} from "node:stream/promises";
import archiver from "archiver";
import type {PrismaClient} from "@/generated/client-commercial/client";
export const backupRoot=()=>resolve(process.env.BACKUP_DIR??join(dataRoot(),"backups"));
export const dataRoot=()=>resolve(process.env.BACKUP_DATA_DIR??join(process.cwd(),".local"));
export function backupFile(name:string){if(!/^[a-f0-9-]{36}\.zip$/.test(name))throw Error("Nombre de respaldo inválido.");return join(backupRoot(),name);}
export function pgTool(name:"pg_dump"|"pg_restore"){
 const configured=process.env[name==="pg_dump"?"PG_DUMP_PATH":"PG_RESTORE_PATH"];if(configured)return configured;
 const local=join(process.cwd(),".tools","pgsql17","bin",name+(process.platform==="win32"?".exe":""));
 return existsSync(local)?local:name;
}
export async function hashFile(path:string){const hash=createHash("sha256");for await(const part of createReadStream(path))hash.update(part);return hash.digest("hex");}
export async function pgCommand(tool:"pg_dump"|"pg_restore",args:string[],connection=process.env.DATABASE_URL!){
 const url=new URL(connection);if(!["postgres:","postgresql:"].includes(url.protocol))throw Error("La base de datos no es PostgreSQL.");
 const env={...process.env,PGHOST:url.hostname.replace(/^\[|\]$/g,""),PGPORT:url.port||"5432",PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:decodeURIComponent(url.pathname.slice(1)),PGCONNECT_TIMEOUT:"15",...(url.searchParams.get("sslmode")?{PGSSLMODE:url.searchParams.get("sslmode")!}:{})};
 await new Promise<void>((ok,fail)=>{const child=spawn(pgTool(tool),args,{env,windowsHide:true,stdio:["ignore","ignore","pipe"],timeout:15*60*1000});child.stderr?.resume();child.once("error",()=>fail(Error("No se pudo ejecutar la herramienta de PostgreSQL. Revisa su instalación y permisos.")));child.once("exit",(code)=>code===0?ok():fail(Error("PostgreSQL no pudo completar el respaldo/restauración. Revisa conexión, espacio, permisos y compatibilidad de versiones.")));});
}
export async function createBackupArchive(db:PrismaClient,id:string){
 const root=backupRoot(),work=resolve(root,"work",id);if(!/^[a-f0-9-]{36}$/.test(id)||!work.startsWith(root+sep))throw Error("Referencia inválida.");
 await mkdir(work,{recursive:true});const file=backupFile(id+".zip"),partial=file+".partial",entries=new Map<string,{source:string;size:number;sha256:string}>();
 try{
  async function copyAssets(){const [media,imports]=await Promise.all([db.mediaAsset.findMany({select:{storageKey:true}}),db.importJob.findMany({select:{storageKey:true}})]);
   for(const [folder,keys] of [["media",media.map(x=>x.storageKey)],["imports",imports.map(x=>x.storageKey)]] as const)for(const key of keys){if(!/^[a-f0-9-]+\.(png|jpg|webp|json)$/.test(key))throw Error("Hay una referencia de archivo no admitida. Revisa el almacenamiento antes de respaldar.");const name=folder+"/"+key;if(entries.has(name))continue;const source=join(dataRoot(),folder,key);let info;try{info=await lstat(source);}catch{throw Error("Faltan archivos de imágenes o importaciones. Revisa el almacenamiento antes de crear una copia completa.");}const folderInfo=await lstat(join(dataRoot(),folder));if(!folderInfo.isDirectory()||folderInfo.isSymbolicLink()||!info.isFile()||info.isSymbolicLink())throw Error("El almacenamiento contiene un archivo no admitido.");const target=join(work,folder,key);await mkdir(join(work,folder),{recursive:true});await copyFile(source,target);entries.set(name,{source:target,size:info.size,sha256:await hashFile(target)});}}
  await copyAssets();const dump=join(work,"database.dump");await pgCommand("pg_dump",["--format=custom","--no-owner","--no-privileges","--file",dump]);await pgCommand("pg_restore",["--list",dump]);await copyAssets();entries.set("database.dump",{source:dump,size:(await stat(dump)).size,sha256:await hashFile(dump)});
  const manifest={format:"chico-boy-backup-v1",createdAt:new Date().toISOString(),databaseFormat:"PostgreSQL custom archive",files:[...entries].map(([name,value])=>({name,size:value.size,sha256:value.sha256})),excludes:[".env","configuración privada del servidor","contraseñas de conexión","programa y herramientas"],restore:"Restaurar database.dump en una base PostgreSQL vacía y copiar media/imports. Mantener la configuración privada del entorno por separado. No abrir la aplicación restaurada sin revisar programación y trabajos de respaldo."};
  const archive=archiver("zip",{zlib:{level:6}}),out=createWriteStream(partial,{flags:"wx",mode:0o600});archive.on("warning",(error:Error)=>archive.destroy(error));const done=pipeline(archive,out);for(const [name,entry] of entries)archive.file(entry.source,{name});archive.append(JSON.stringify(manifest,null,2),{name:"manifest.json"});await Promise.all([archive.finalize(),done]);await rename(partial,file);return {fileName:id+".zip",sizeBytes:BigInt((await stat(file)).size),checksum:await hashFile(file)};
 }catch(error){await rm(partial,{force:true}).catch(()=>{});throw error;}finally{if(work.startsWith(root+sep)&&work!==root)await rm(work,{recursive:true,force:true}).catch(()=>{});}
}
