import "server-only";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { parseImport,type ImportSource } from "./parser";
import { randomUUID } from "node:crypto";
import { mkdir,writeFile,readFile } from "node:fs/promises";
import { join } from "node:path";
export async function stockImporter(){await requirePermission("inventory.manage","inventory");return requirePermission("inventory.manage","imports");}
export async function uploadStock(file:File,delimiter:","|";"|"\t"|"auto"){
 const actor=await stockImporter();if(!file||typeof file.arrayBuffer!=="function")throw new Error("Selecciona un archivo.");if(file.size>5*1024*1024)throw new Error("Máximo 5 MB.");
 const source=await parseImport(Buffer.from(await file.arrayBuffer()),file.name,delimiter),id=randomUUID(),storageKey=`${id}.json`;
 await mkdir(join(process.cwd(),".local","imports"),{recursive:true});await writeFile(join(process.cwd(),".local","imports",storageKey),JSON.stringify(source),{flag:"wx"});
 return db.importJob.create({data:{id,storageKey,createdById:actor.id,columnMap:{kind:"STOCK"}}});
}
export async function getStockImport(id:string){
 const actor=await stockImporter(),job=await db.importJob.findUniqueOrThrow({where:{id},include:{rows:{orderBy:{rowNumber:"asc"}}}});
 if(job.createdById!==actor.id||(job.columnMap as {kind?:string}).kind!=="STOCK"||!/^[a-f0-9-]+\.json$/.test(job.storageKey))throw new Error("Importación de inventario no autorizada.");
 const source:ImportSource=JSON.parse(await readFile(join(process.cwd(),".local","imports",job.storageKey),"utf8"));return {actor,job,source};
}
