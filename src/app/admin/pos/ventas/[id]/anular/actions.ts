"use server";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {cancelSale,correctSale} from "@/modules/pos/cancellations";
import {PosError} from "@/modules/pos/domain";
import {AccessError} from "@/shared/errors";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {saleFailure} from "@/modules/pos/sale-failure";
async function cancellationInput(form:FormData,voidInvoice=false){
 const saleId=String(form.get("cancelSaleId"));
 const sale=await db.posSale.findUniqueOrThrow({where:{id:saleId},select:{sessionId:true,payments:{select:{id:true}}}});
 return {
  key:String(form.get("cancelKey")),saleId,
  sessionId:voidInvoice?sale.sessionId:String(form.get("cancelSessionId")),
  reason:String(form.get("cancelReason")),
  cashRefundAccountId:String(form.get("cashRefundAccountId")??"")||undefined,
  creditDisposition:String(form.get("creditDisposition")??"")||undefined,
  creditTreasuryAccountId:String(form.get("creditTreasuryAccountId")??"")||undefined,
  creditReference:String(form.get("creditReference")??""),
  restock:form.get("restock")==="yes",confirmed:form.get("cancelConfirmed")==="on",
  refunds:sale.payments.map(p=>({paymentId:p.id,reference:String(form.get(`refund_${p.id}`)??"")})),
 };
}
function refresh(){for(const path of ["/admin","/admin/ventas","/admin/pos","/admin/reportes","/admin/inventario","/admin/contabilidad","/catalogo"])revalidatePath(path,"layout");}
function message(e:unknown){return e instanceof PosError||e instanceof AccessError?e.message:"No se registró la operación. Revisa la caja, el motivo, las referencias y la confirmación.";}
export async function cancelSaleAction(form:FormData){let error="";const id=String(form.get("cancelSaleId"));try{const actor=await requirePermission("sales.cancel","sales");await cancelSale(db,actor,await cancellationInput(form,true));}catch(e){error=message(e);}refresh();redirect(error?`/admin/pos/ventas/${encodeURIComponent(id)}/anular?error=${encodeURIComponent(error)}`:`/admin/pos/ventas/${encodeURIComponent(id)}`);}
export async function correctSaleAction(form:FormData){
 const key=String(form.get("key")??"");
 let id:string;
 try{
  const actor=await requirePermission("sales.cancel","sales");
  const sale=await correctSale(db,actor,await cancellationInput(form),{...Object.fromEntries(form),items:JSON.parse(String(form.get("items"))),payments:form.get("payments")?JSON.parse(String(form.get("payments"))):undefined,tendered:String(form.get("tendered")??"0")});
  id=sale.id;
 }catch(error){return {error:saleFailure(error,key)};}
 refresh();
 redirect(`/admin/pos/ventas/${id}`);
}
