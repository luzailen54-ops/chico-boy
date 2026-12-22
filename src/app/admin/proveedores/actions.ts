"use server";
import {z} from "zod";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";

const fields=z.object({
 name:z.string().trim().min(2).max(150),
 phone:z.string().trim().max(30),
 email:z.union([z.literal(""),z.email()]),
 rnc:z.string().trim().max(30),
});

export async function createSupplier(form:FormData){
 const actor=await requirePermission("inventory.manage","inventory");
 const parsed=fields.safeParse(Object.fromEntries(form));
 if(!parsed.success)redirect("/admin/proveedores?error=Revisa%20los%20datos%20del%20proveedor");
 const {name,phone,email,rnc}=parsed.data;
 let id:string;
 try{
  id=await db.$transaction(async tx=>{
   const [row]=await tx.$queryRaw<{key:string}[]>`SELECT catalog_product_name_key(${name}) AS key`;
   const supplier=await tx.supplier.create({data:{name,nameKey:row.key,phone:phone||null,email:email||null,rnc:rnc||null}});
   await tx.auditEvent.create({data:{actorId:actor.id,action:"supplier.create",entity:"Supplier",entityId:supplier.id}});
   return supplier.id;
  });
 }catch(error){
  const message=error&&typeof error==="object"&&"code" in error&&error.code==="P2002"
   ?"Ya existe un proveedor con ese nombre. Búscalo en el listado.":"No se pudo guardar el proveedor.";
  redirect(`/admin/proveedores?${new URLSearchParams({error:message})}`);
 }
 revalidatePath("/admin/proveedores");
 if(form.get("from")==="entradas")redirect(`/admin/entradas?${new URLSearchParams({supplier:id})}`);
 redirect("/admin/proveedores?saved=1");
}
