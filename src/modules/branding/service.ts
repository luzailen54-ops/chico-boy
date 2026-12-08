import type {PrismaClient} from "@/generated/client-commercial/client";
import {assertAccess,type Principal} from "@/modules/identity/policy";
import {normalizeLogo} from "./logo";
import {PRINT_PROFILES,type Paper,type PrinterProfile} from "./profiles";
import {randomUUID} from "node:crypto";
import {readReceiptHeadingLayout,readReceiptLogoLayout,type ReceiptHeadingLayout,type ReceiptLogoLayout} from "./receipt-layout";
export async function saveBranding(db:PrismaClient,actor:Principal,form:FormData){
 assertAccess(actor,"settings.manage");
 const printerProfile=String(form.get("printerProfile"));if(!Object.hasOwn(PRINT_PROFILES,printerProfile))throw Error("Selecciona un formato de impresión válido.");
 const paper=PRINT_PROFILES[printerProfile as PrinterProfile].paper;
 const changes:Partial<ReceiptLogoLayout>&ReceiptHeadingLayout&{logo?:Uint8Array<ArrayBuffer>|null;printLogo?:Uint8Array<ArrayBuffer>|null;logoVersion?:string|null;printLogoVersion?:string|null;paper:Paper;printerProfile:PrinterProfile}={paper:paper as Paper,printerProfile:printerProfile as PrinterProfile,...readReceiptLogoLayout(form),...readReceiptHeadingLayout(form)};
 for(const name of ["logo","printLogo"] as const){const file=form.get(name),clear=form.get("clear"+name)==="on";
 if(clear&&file instanceof File&&file.size)throw Error("Elige cargar o quitar el logo, no ambas opciones.");
 if(clear){changes[name]=null;changes[name==="logo"?"logoVersion":"printLogoVersion"]=null;}
 else if(file instanceof File&&file.size){changes[name]=new Uint8Array(await normalizeLogo(file));changes[name==="logo"?"logoVersion":"printLogoVersion"]=randomUUID();}}
 await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "Company" WHERE id='main' FOR UPDATE`;await tx.companyBranding.upsert({where:{companyId:"main"},create:{companyId:"main",...changes},update:changes});await tx.auditEvent.create({data:{actorId:actor.id,action:"company.branding.update",entity:"Company",entityId:"main",metadata:{paper,printerProfile,logoChanged:changes.logoVersion!==undefined,printLogoChanged:changes.printLogoVersion!==undefined}}});});
}
