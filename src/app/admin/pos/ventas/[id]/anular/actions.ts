"use server";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {cancelSale,correctSale} from "@/modules/pos/cancellations";
import {PosError} from "@/modules/pos/domain";
import {AccessError} from "@/shared/errors";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
async function cancellationInput(form:FormData){const saleId=String(form.get("cancelSaleId")),sale=await db.posSale.findUniqueOrThrow({where:{id:saleId},select:{payments:{select:{id:true}}}});return {key:String(form.get("cancelKey")),saleId,sessionId:String(form.get("cancelSessionId")),reason:String(form.get("cancelReason")),restock:form.get("restock")==="yes",confirmed:form.get("cancelConfirmed")==="on",refunds:sale.payments.map(p=>({paymentId:p.id,reference:String(form.get(`refund_${p.id}`)??"")}))};}
function refresh(){for(const path of ["/admin","/admin/ventas","/admin/pos","/admin/reportes","/admin/inventario","/admin/contabilidad","/catalogo"])revalidatePath(path,"layout");}
function message(e:unknown){return e instanceof PosError||e instanceof AccessError?e.message:"No se registró la operación. Revisa la caja, el motivo, las referencias y la confirmación.";}
export async function cancelSaleAction(form:FormData){let error="";const id=String(form.get("cancelSaleId"));try{const actor=await requirePermission("sales.cancel","sales");await cancelSale(db,actor,await cancellationInput(form));}catch(e){error=message(e);}refresh();redirect(error?`/admin/pos/ventas/${encodeURIComponent(id)}/anular?error=${encodeURIComponent(error)}`:`/admin/pos/ventas/${encodeURIComponent(id)}`);}
export async function correctSaleAction(form:FormData){let error="",id="";const source=String(form.get("cancelSaleId")),key=String(form.get("key"));try{const actor=await requirePermission("sales.cancel","sales"),sale=await correctSale(db,actor,await cancellationInput(form),{...Object.fromEntries(form),items:JSON.parse(String(form.get("items"))),payments:form.get("payments")?JSON.parse(String(form.get("payments"))):undefined,tendered:String(form.get("tendered")??"0")});id=sale.id;}catch(e){error=message(e);}refresh();redirect(error?`/admin/pos?correct=${encodeURIComponent(source)}&correctionSession=${encodeURIComponent(String(form.get("sessionId")??""))}&retry=${encodeURIComponent(key)}&error=${encodeURIComponent(error)}`:`/admin/pos/ventas/${id}`);}
