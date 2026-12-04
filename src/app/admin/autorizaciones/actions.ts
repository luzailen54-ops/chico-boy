"use server";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {requestPriceApproval,decidePriceApproval} from "@/modules/pos/approvals";
import {PosError} from "@/modules/pos/domain";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
export async function requestApprovalAction(input:unknown,reason:string){
 try{const actor=await requirePermission("sales.use","sales"),request=await requestPriceApproval(db,actor,input,reason);revalidatePath("/admin/autorizaciones");return {id:request.id,status:request.status,error:""};}catch(e){return {id:"",status:"",error:e instanceof PosError?e.message:"No se pudo solicitar. Revisa los precios, topes, motivo y tu caja."};}
}
export async function approvalStatusAction(id:string){
 const actor=await requirePermission("sales.use","sales"),request=await db.priceApproval.findFirst({where:{id,requestedById:actor.id}});return request?{status:request.expiresAt<=new Date()?"EXPIRED":request.usedAt?"USED":request.status}: {status:"MISSING"};
}
export async function decideApprovalAction(form:FormData){
 let error="";try{const actor=await requirePermission("sales.approve","sales");await decidePriceApproval(db,actor,String(form.get("id")),form.get("decision")==="approve");}catch(e){error=e instanceof PosError?e.message:"No tienes permiso o la solicitud no está disponible.";}revalidatePath("/admin/autorizaciones");redirect(`/admin/autorizaciones${error?`?error=${encodeURIComponent(error)}`:""}`);
}
