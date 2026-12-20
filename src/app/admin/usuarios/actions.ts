"use server";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ROLE_DEFINITIONS} from "@/modules/identity/policy";
import {USER_GRANTS} from "@/modules/identity/user-grants";
import {USER_MODULES} from "@/modules/identity/module-access";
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
 const enabledModules=new Set(form.getAll("allowedModules").map(String));
 const blockedModules=Object.keys(USER_MODULES).filter(key=>!enabledModules.has(key));
 const costAccess=z.enum(["PROFILE","ALLOW","DENY"]).parse(form.get("costAccess"));
 if(!id||password)passwordSchema.parse(password);
 const hashed=password?await hashPassword(password):null;
 await db.$transaction(async tx=>{
  if(id===actor.id||id&&await tx.userRole.count({where:{userId:id,role:{key:"SUPERADMIN"}}}))throw Error("La cuenta principal se conserva protegida.");
  const role=await tx.role.findUniqueOrThrow({where:{key:roleKey}});
  const accessData={...data,blockedModules,costAccess:costAccess==="PROFILE"?null:costAccess};
  const user=id?await tx.user.update({where:{id},data:accessData}):await tx.user.create({data:accessData});
  await tx.userRole.deleteMany({where:{userId:user.id}});await tx.userRole.create({data:{userId:user.id,roleId:role.id}});
  const grants=Object.keys(USER_GRANTS).filter(k=>form.get(k)==="on");
  const custom=await tx.role.upsert({where:{key:"USER-"+user.id},create:{key:"USER-"+user.id,name:"Permisos adicionales de "+user.name},update:{}});
  await tx.rolePermission.deleteMany({where:{roleId:custom.id}});if(grants.length)await tx.rolePermission.createMany({data:grants.map(permissionKey=>({roleId:custom.id,permissionKey}))});await tx.userRole.create({data:{userId:user.id,roleId:custom.id}});
  const locations=await tx.location.findMany({where:{id:{in:form.getAll("locationIds").map(String)},active:true}});await tx.locationAccess.deleteMany({where:{userId:user.id}});if(locations.length)await tx.locationAccess.createMany({data:locations.map(l=>({userId:user.id,locationId:l.id}))});
  const routeIds=z.array(z.uuid()).parse(form.getAll("routeIds"));
  const routes=await tx.salesRoute.findMany({where:{id:{in:routeIds},active:true},select:{id:true}});
  await tx.salesRouteAccess.deleteMany({where:{userId:user.id}});
  if(routes.length)await tx.salesRouteAccess.createMany({data:routes.map(route=>({userId:user.id,routeId:route.id}))});
  if(hashed){await tx.account.upsert({where:{providerId_accountId:{providerId:"credential",accountId:user.id}},create:{providerId:"credential",accountId:user.id,userId:user.id,password:hashed},update:{password:hashed}});}
  await tx.session.deleteMany({where:{userId:user.id}});await tx.auditEvent.create({data:{actorId:actor.id,action:"identity.user.save",entity:"User",entityId:user.id,metadata:{role:roleKey,grants,blockedModules,costAccess,locations:locations.map(l=>l.id),routes:routes.map(route=>route.id),active:data.active}}});
 });
 }catch{error="No se pudo guardar. Verifica correo único, contraseña de 6 caracteres, perfil y permisos. Tu cuenta y el superadministrador están protegidos.";}revalidatePath("/admin/usuarios");redirect(`/admin/usuarios?${error?`error=${encodeURIComponent(error)}`:"saved=1"}`);
}
