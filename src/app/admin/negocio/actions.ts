
"use server";
import {markupSchema} from "@/modules/pos/price-floor";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
const receiptPhone=z.string().trim().max(32).refine(value=>!value||/^[+0-9(). xX-]+$/.test(value)&&value.replace(/\D/g,"").length>=7).optional();
export async function companyAction(form:FormData){
 let error=false;
 try{const actor=await requirePermission("settings.manage"); const data=z.object({name:z.string().trim().min(2).max(150),rnc:z.string().trim().max(11).regex(/^(?:\d{9}|\d{11})?$/),address:z.string().trim().max(300),phone:receiptPhone,alternatePhone:receiptPhone,minimumMarkupPercent:markupSchema.optional()}).parse(Object.fromEntries(form));await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "Company" WHERE id='main' FOR UPDATE`;const previous=await tx.company.findUniqueOrThrow({where:{id:"main"}});await tx.company.update({where:{id:"main"},data:{...data,rnc:data.rnc||null}});await tx.auditEvent.create({data:{actorId:actor.id,action:"company.update",entity:"Company",entityId:"main",metadata:{previousMinimumMarkupPercent:previous.minimumMarkupPercent.toFixed(2),minimumMarkupPercent:data.minimumMarkupPercent??previous.minimumMarkupPercent.toFixed(2)}}});});}catch{error=true;}
 revalidatePath("/admin/negocio");redirect(`/admin/negocio?${error?"error=1":"saved=1"}`);
}
export async function branchAction(form:FormData){
 let error=false;
 try{const actor=await requirePermission("settings.manage");const data=z.object({code:z.string().trim().regex(/^[A-Z0-9-]{2,30}$/),name:z.string().trim().min(2).max(100)}).parse(Object.fromEntries(form));await db.$transaction(async tx=>{const branch=await tx.branch.create({data:{...data,companyId:"main"}});await tx.location.create({data:{branchId:branch.id,code:`S-${data.code}`,name:`Almacén ${data.name}`,type:"STORE",fulfillsCatalog:false}});await tx.auditEvent.create({data:{actorId:actor.id,action:"branch.create",entity:"Branch",entityId:branch.id}});});}catch{error=true;}
 revalidatePath("/admin/negocio");redirect(`/admin/negocio?${error?"error=1":"saved=1"}`);
}
export async function registerAction(form:FormData){
 let error=false;
 try{const actor=await requirePermission("settings.manage");const data=z.object({locationId:z.string().min(1),code:z.string().trim().regex(/^[A-Z0-9-]{2,30}$/),name:z.string().trim().min(2).max(100)}).parse(Object.fromEntries(form));await db.$transaction(async tx=>{const location=await tx.location.findFirstOrThrow({where:{id:data.locationId,active:true,branchId:{not:null}}});const register=await tx.cashRegister.create({data:{...data,branchId:location.branchId!}});await tx.auditEvent.create({data:{actorId:actor.id,action:"register.create",entity:"CashRegister",entityId:register.id}});});}catch{error=true;}
 revalidatePath("/admin/negocio");redirect(`/admin/negocio?${error?"error=1":"saved=1"}`);
}

export async function brandingAction(form:FormData){
 let failure="";
 try{const actor=await requirePermission("settings.manage");const {saveBranding}=await import("@/modules/branding/service");await saveBranding(db,actor,form);}catch(e){failure=e instanceof Error&&!('code' in e)?e.message:"No se pudo guardar la imagen de la empresa.";}
 revalidatePath("/admin","layout");redirect(`/admin/negocio?${failure?`brandingError=${encodeURIComponent(failure)}`:"saved=1"}`);
}
