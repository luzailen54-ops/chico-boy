import type {PrismaClient} from "@/generated/client-commercial/client";
import {assertAccess,type Principal} from "@/modules/identity/policy";
import {nextBackupTime} from "./schedule";
import {backupFile,createBackupArchive,hashFile} from "./archive";
import {rm} from "node:fs/promises";
export async function configureBackups(db:PrismaClient,actor:Principal,enabled:boolean,hour:number,retention:number){
 assertAccess(actor,"settings.manage");if(!Number.isInteger(retention)||retention<2||retention>90)throw Error("Conserva entre 2 y 90 copias completas.");const next=nextBackupTime(new Date(),hour);
 await db.$transaction(async tx=>{await tx.backupConfig.upsert({where:{id:"main"},create:{id:"main",enabled,hour,retention,nextRunAt:enabled?next:null},update:{enabled,hour,retention,nextRunAt:enabled?next:null}});await tx.auditEvent.create({data:{actorId:actor.id,action:"backup.configure",entity:"BackupConfig",entityId:"main",metadata:{enabled,hour,retention}}});});
}
export async function queueBackup(db:PrismaClient,actor:Principal){assertAccess(actor,"settings.manage");return db.$transaction(async tx=>{await tx.$queryRaw`SELECT pg_advisory_xact_lock(6839411)::text`;if(await tx.backupJob.count({where:{status:{in:["QUEUED","RUNNING"]}}}))throw Error("Ya hay un respaldo pendiente o en proceso.");const job=await tx.backupJob.create({data:{kind:"MANUAL",requestedById:actor.id}});await tx.auditEvent.create({data:{actorId:actor.id,action:"backup.request",entity:"BackupJob",entityId:job.id}});return job;});}
export async function verifyBackup(db:PrismaClient,actor:Principal,id:string){assertAccess(actor,"settings.manage");const job=await db.backupJob.findUniqueOrThrow({where:{id}});if(job.status!=="SUCCESS"||!job.fileName||!job.checksum)throw Error("La copia no está disponible.");if(await hashFile(backupFile(job.fileName))!==job.checksum)throw Error("La copia no supera la verificación de integridad. No la uses para restaurar.");await db.auditEvent.create({data:{actorId:actor.id,action:"backup.verify",entity:"BackupJob",entityId:id}});return job;}
export async function backupTick(db:PrismaClient){
 const job=await db.$transaction(async tx=>{await tx.$queryRaw`SELECT pg_advisory_xact_lock(6839411)::text`;await tx.backupJob.updateMany({where:{status:"RUNNING",heartbeatAt:{lt:new Date(Date.now()-5*60000)}},data:{status:"FAILED",finishedAt:new Date(),error:"El proceso se interrumpió. Crea una nueva copia; esta no está confirmada."}});
  const config=await tx.backupConfig.upsert({where:{id:"main"},create:{id:"main"},update:{}});let active=await tx.backupJob.findFirst({where:{status:{in:["QUEUED","RUNNING"]}},orderBy:{createdAt:"asc"}});
  if(!active&&config.enabled&&(!config.nextRunAt||config.nextRunAt<=new Date())){active=await tx.backupJob.create({data:{kind:"AUTO"}});await tx.backupConfig.update({where:{id:"main"},data:{nextRunAt:nextBackupTime(new Date(),config.hour)}});}
  if(!active||active.status!=="QUEUED")return null;return tx.backupJob.update({where:{id:active.id},data:{status:"RUNNING",startedAt:new Date(),heartbeatAt:new Date()}});
 });if(!job)return;
 const beat=setInterval(()=>{void db.backupJob.updateMany({where:{id:job.id,status:"RUNNING"},data:{heartbeatAt:new Date()}}).catch(()=>{});},10000);beat.unref();
 try{const result=await createBackupArchive(db,job.id);const saved=await db.backupJob.updateMany({where:{id:job.id,status:"RUNNING"},data:{status:"SUCCESS",finishedAt:new Date(),...result}});if(!saved.count){await rm(backupFile(result.fileName),{force:true});return;}
  await db.auditEvent.create({data:{actorId:job.requestedById,action:"backup.complete",entity:"BackupJob",entityId:job.id,metadata:{kind:job.kind,checksum:result.checksum}}});
  const config=await db.backupConfig.findUniqueOrThrow({where:{id:"main"}}),old=await db.backupJob.findMany({where:{status:"SUCCESS"},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:config.retention});
  for(const item of old){if(!item.fileName)continue;await rm(backupFile(item.fileName),{force:true});await db.backupJob.update({where:{id:item.id},data:{status:"EXPIRED"}});await db.auditEvent.create({data:{action:"backup.expire",entity:"BackupJob",entityId:item.id}});}
 }catch(error){await db.backupJob.updateMany({where:{id:job.id,status:"RUNNING"},data:{status:"FAILED",finishedAt:new Date(),error:error instanceof Error&&!("code" in error)?error.message.slice(0,300):"No se pudieron leer o escribir los archivos del respaldo. Revisa almacenamiento, permisos y espacio disponible."}});}finally{clearInterval(beat);}
}
