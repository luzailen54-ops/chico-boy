import {db} from "@/infrastructure/database";
import {COST_READ} from "@/modules/identity/module-access";
import {requirePermission} from "@/modules/identity/access";
import {verifyBackup} from "@/modules/backups/service";
import {backupFile} from "@/modules/backups/archive";
import {createReadStream} from "node:fs";
import {Readable} from "node:stream";
import {AccessError} from "@/shared/errors";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){try{const actor=await requirePermission("settings.manage");await requirePermission(COST_READ);const {id}=await params,job=await verifyBackup(db,actor,id);return new Response(Readable.toWeb(createReadStream(backupFile(job.fileName!))) as ReadableStream,{headers:{"Content-Type":"application/zip","Content-Disposition":`attachment; filename="chico-boy-${job.id}.zip"`,"Content-Length":String(job.sizeBytes),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});}catch(e){return new Response(e instanceof AccessError?e.message:"La copia no está disponible o no supera la verificación de integridad.",{status:e instanceof AccessError?e.status:409,headers:{"Cache-Control":"no-store"}});}}
