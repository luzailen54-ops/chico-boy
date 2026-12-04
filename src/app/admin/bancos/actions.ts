"use server";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {z} from "zod";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
export async function bankAction(form:FormData){let error="";try{const actor=await requirePermission("settings.manage"),name=z.string().trim().min(2).max(100).parse(form.get("name")),id=String(form.get("id")??"");await db.$transaction(async tx=>{const bank=id?await tx.bank.update({where:{id},data:{name,active:form.get("active")==="on"}}):await tx.bank.create({data:{name,active:form.get("active")==="on"}});await tx.auditEvent.create({data:{actorId:actor.id,action:"bank.save",entity:"Bank",entityId:bank.id,metadata:{name,active:bank.active}}});});}catch{error="No se pudo guardar. Usa un nombre único y verifica tus permisos.";}revalidatePath("/admin/bancos");revalidatePath("/admin/pos");redirect(`/admin/bancos?${error?`error=${encodeURIComponent(error)}`:"saved=1"}`);}
