"use server";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {availableApprovers,approveAtRegister,requestPriceApproval,decidePriceApproval,type ApprovalPayload} from "@/modules/pos/approvals";
import {PosError} from "@/modules/pos/domain";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {z} from "zod";
import {INVOICE_MANAGER_ROLES} from "@/modules/identity/policy";
import {moneySchema} from "@/modules/pos/pricing";

export async function approverListAction(sessionId:string,includeSelf=false,adminOnly=false){
 const actor=await requirePermission("sales.use","sales");
 return availableApprovers(db,actor,sessionId,includeSelf===true,adminOnly===true);
}
export async function requestApprovalAction(input:unknown,reason:string,recipient:string){
 try{
  const actor=await requirePermission("sales.use","sales");
  const request=await requestPriceApproval(db,actor,input,reason,z.uuid().parse(recipient));
  revalidatePath("/admin/autorizaciones");
  return {id:request.id,status:request.status,error:""};
 }catch(e){return {id:"",status:"",error:e instanceof PosError?e.message:"No se pudo solicitar. Revisa los precios, el motivo y tu caja."};}
}
export async function approveAtRegisterAction(id:string,password:string){
 try{
  const actor=await requirePermission("sales.use","sales");
  await approveAtRegister(db,actor,z.uuid().parse(id),z.string().min(1).max(128).parse(password));
  revalidatePath("/admin/autorizaciones");
  return {error:""};
 }catch(e){return {error:e instanceof PosError?e.message:"No se pudo autorizar en caja."};}
}
export async function approvalStatusAction(id:string){
 const actor=await requirePermission("sales.use","sales"),request=await db.priceApproval.findFirst({where:{id,requestedById:actor.id}});
 return request?{status:request.usedAt?"USED":request.expiresAt<=new Date()?"EXPIRED":request.status,adjustments:request.status==="ADJUSTED"?(request.payload as unknown as ApprovalPayload).adjustments??[]:[]}: {status:"MISSING",adjustments:[]};
}
export async function pendingApprovalsAction(){
 try{
  const actor=await requirePermission("sales.approve","sales");
  const manager=await db.userRole.count({where:{userId:actor.id,role:{key:{in:INVOICE_MANAGER_ROLES}}}});
  if(!manager)return 0;
  const where={assignedToId:actor.id,status:"PENDING",expiresAt:{gt:new Date()},...(actor.permissions.includes("inventory.all")?{}:{locationId:{in:actor.locationIds}})};
  const [prices,drawers]=await Promise.all([db.priceApproval.count({where:{...where,requestedById:{not:actor.id}}}),db.drawerOpeningRequest.count({where})]);
  return prices+drawers;
 }catch{return 0;}
}

export async function discardTicketApprovalAction(key:string){
 const actor=await requirePermission("sales.use","sales"),saleKey=z.uuid().parse(key);
 await db.$transaction(async tx=>{
  const lock="sale:"+saleKey;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))::text`;
  await tx.priceApproval.updateMany({where:{saleKey,requestedById:actor.id,usedAt:null,status:{in:["PENDING","APPROVED","ADJUSTED"]}},data:{status:"SUPERSEDED"}});
 });
 revalidatePath("/admin/autorizaciones");
}
export async function decideApprovalAction(form:FormData){
 let error="";
 try{
  const actor=await requirePermission("sales.approve","sales"),decision=z.enum(["approve","reject","adjust"]).parse(form.get("decision"));
  const adjustments=decision==="adjust"?[...form.entries()]
    .filter(([key,value])=>key.startsWith("price_")&&typeof value==="string"&&value.trim()!=="")
    .map(([key,value])=>({productId:z.uuid().parse(key.slice(6)),price:moneySchema.parse(value)})):[];
  if(decision==="adjust"&&!adjustments.length)throw new PosError("Indica al menos un precio ajustado.");
  await decidePriceApproval(db,actor,z.uuid().parse(form.get("id")),decision!=="reject",adjustments);
 }catch(e){error=e instanceof PosError?e.message:"No se pudo registrar la respuesta. Revisa los precios y permisos.";}
 revalidatePath("/admin/autorizaciones");
 redirect(`/admin/autorizaciones${error?`?error=${encodeURIComponent(error)}`:""}`);
}
