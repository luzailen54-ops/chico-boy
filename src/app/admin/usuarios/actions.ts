"use server";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ROLE_DEFINITIONS} from "@/modules/identity/policy";
import {passwordSchema} from "@/modules/identity/passwords";
import {hashPassword} from "better-auth/crypto";
import {z} from "zod";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
export async function userAction(form:FormData){
 let error="";try{
 const actor=await requirePermission("identity.manage"),id=String(form.get("id")??""),roleKey=String(form.get("role")),password=String(form.get("password")??"");
 if(!(roleKey in ROLE_DEFINITIONS)||roleKey==="SUPERADMIN")throw Error();
 const data=z.object({name:z.string().trim().min(2).max(100),email:z.email().transform(v=>v.toLowerCase()),active:z.boolean()}).parse({name:form.get("name"),email:form.get("email"),active:form.get("active")==="on"});
 if(!id||password)passwordSchema.parse(password);
 const hashed=password?await hashPassword(password):null;
 await db.$transaction(async tx=>{
  if(id===actor.id||id&&await tx.userRole.count({where:{userId:id,role:{key:"SUPERADMIN"}}}))throw Error("La cuenta principal se conserva protegida.");
  const role=await tx.role.findUniqueOrThrow({where:{key:roleKey}}),user=id?await tx.user.update({where:{id},data}):await tx.user.create({data});
  await tx.userRole.deleteMany({where:{userId:user.id}});await tx.userRole.create({data:{userId:user.id,roleId:role.id}});
  const grants=["sales.discount.manual","inventory.writeoff","sales.price.manual","sales.wholesale.override","sales.approve","pricing.manage","customers.manage"].filter(k=>form.get(k)==="on");
  const custom=await tx.role.upsert({where:{key:"USER-"+user.id},create:{key:"USER-"+user.id,name:"Permisos adicionales de "+user.name},update:{}});
  await tx.rolePermission.deleteMany({where:{roleId:custom.id}});if(grants.length)await tx.rolePermission.createMany({data:grants.map(permissionKey=>({roleId:custom.id,permissionKey}))});await tx.userRole.create({data:{userId:user.id,roleId:custom.id}});
  const locations=await tx.location.findMany({where:{id:{in:form.getAll("locationIds").map(String)},active:true}});await tx.locationAccess.deleteMany({where:{userId:user.id}});if(locations.length)await tx.locationAccess.createMany({data:locations.map(l=>({userId:user.id,locationId:l.id}))});
  if(hashed){await tx.account.upsert({where:{providerId_accountId:{providerId:"credential",accountId:user.id}},create:{providerId:"credential",accountId:user.id,userId:user.id,password:hashed},update:{password:hashed}});}
  await tx.session.deleteMany({where:{userId:user.id}});await tx.auditEvent.create({data:{actorId:actor.id,action:"identity.user.save",entity:"User",entityId:user.id,metadata:{role:roleKey,grants,locations:locations.map(l=>l.id),active:data.active}}});
 });
 }catch{error="No se pudo guardar. Verifica correo único, contraseña de 6 caracteres, perfil y permisos. Tu cuenta y el superadministrador están protegidos.";}revalidatePath("/admin/usuarios");redirect(`/admin/usuarios?${error?`error=${encodeURIComponent(error)}`:"saved=1"}`);
}
