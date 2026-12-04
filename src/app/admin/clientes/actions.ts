"use server";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {z} from "zod";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
export async function customerAction(form:FormData){
 let error="";
 try{const actor=await requirePermission("customers.manage","sales"),data=z.object({name:z.string().trim().min(2).max(150),phone:z.string().trim().max(30),email:z.union([z.email(),z.literal("")]),wholesale:z.boolean(),active:z.boolean()}).parse({name:form.get("name"),phone:form.get("phone"),email:form.get("email"),wholesale:form.get("wholesale")==="on",active:form.get("active")==="on"}),id=String(form.get("id")??"");
 await db.$transaction(async tx=>{const customer=id?await tx.customer.update({where:{id},data:{...data,email:data.email||null}}):await tx.customer.create({data:{...data,email:data.email||null}});await tx.auditEvent.create({data:{actorId:actor.id,action:"customer.save",entity:"Customer",entityId:customer.id,metadata:{wholesale:data.wholesale,active:data.active}}});});
 }catch{error="No se pudo guardar. Revisa nombre, correo y permisos.";}revalidatePath("/admin/clientes");revalidatePath("/admin/pos");redirect(`/admin/clientes?${error?`error=${encodeURIComponent(error)}`:"saved=1"}`);
}
