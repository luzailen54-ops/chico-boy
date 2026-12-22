"use server";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { cancelCashOpening, confirmCashOpening, openCash, closeCash, confirmSale, receiveGoods, initializeCost, prepareCashOpening } from "@/modules/pos/operations";
import { CASH_OPENING_PERMISSION } from "@/modules/identity/policy";
import { PosError } from "@/modules/pos/domain";
import { AccessError } from "@/shared/errors";
import { ZodError,z } from "zod";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { saleFailure } from "@/modules/pos/sale-failure";
function message(error:unknown) {
  if(error instanceof PosError || error instanceof AccessError) return error.message;
  if(error instanceof ZodError || error instanceof SyntaxError) return "Revisa los campos y agrega al menos un producto o un servicio válido.";
  return "No se pudo registrar. Actualiza la pantalla y revisa tus datos; si reintentas una venta, conserva su referencia para evitar duplicarla.";
}
function refresh(){for(const p of ["/admin","/admin/pos","/admin/inventario","/admin/entradas","/admin/reportes","/admin/contabilidad","/catalogo"]) revalidatePath(p); revalidatePath("/producto","layout");}
export async function openAction(form:FormData) {
  let error="";
  try {
    const actor=await requirePermission("sales.use","sales");
    const revision = String(form.get("revision") ?? "");
    if (revision) {
      const opened = await confirmCashOpening(db, actor, revision, String(form.get("countedAmount")));
      if (!opened) error = "Se registró la diferencia. Contacta a un encargado para revisar el fondo.";
    } else {
      await openCash(db, actor, String(form.get("registerId")), String(form.get("openingAmount")??""),String(form.get("treasuryAccountId")??"")||undefined);
    }
  } catch(e){error=message(e);}
  const correct=z.uuid().safeParse(form.get("correct"));refresh();redirect(`/admin/pos?${error?`error=${encodeURIComponent(error)}`:"saved=1"}${correct.success?`&correct=${correct.data}`:""}`);
}
export async function prepareOpeningAction(form: FormData) {
  let error = "";
  try {
    const actor = await requirePermission(CASH_OPENING_PERMISSION, "sales");
    const cashierId = String(form.get("cashierId"));
    if (form.get("operation") === "cancel") {
      await cancelCashOpening(db, actor, cashierId, String(form.get("revision")));
    } else {
      await prepareCashOpening(db, actor, cashierId, String(form.get("registerId")), String(form.get("openingAmount")??""),String(form.get("treasuryAccountId")??"")||undefined);
    }
  } catch (e) {
    error = message(e);
  }
  revalidatePath("/admin/pos");
  redirect(error ? `/admin/pos?error=${encodeURIComponent(error)}` : "/admin/pos?openingSaved=1");
}
export async function closeAction(form:FormData) {
  let error="";
  try{const actor=await requirePermission("sales.use","sales"); await closeCash(db,actor,String(form.get("sessionId")),String(form.get("countedAmount")),{
    retained:String(form.get("retained")??""),destination:String(form.get("destination")??""),
    reference:String(form.get("reference")??"").trim().slice(0,120),note:String(form.get("note")??"").trim().slice(0,300),
    bankId:String(form.get("bankId")??""),responsible:String(form.get("responsible")??"").trim().slice(0,120),
  });}catch(e){error=message(e);}
  refresh();redirect(`/admin/pos?${error?`error=${encodeURIComponent(error)}`:"closed=1"}`);
}
export async function saleAction(form:FormData) {
  let id="";
  const key=String(form.get("key")??"");
  try {const actor=await requirePermission("sales.use","sales"); const sale=await confirmSale(db,actor,{...Object.fromEntries(form),tendered:String(form.get("tendered")??"0"),payments:form.get("payments")?JSON.parse(String(form.get("payments"))):undefined,items:JSON.parse(String(form.get("items")))});id=sale.id;}catch(e){return {error:saleFailure(e,key)};}
  refresh();redirect(`/admin/pos/ventas/${id}`);
}
export async function receiptAction(form:FormData) {
  try{
    const actor=await requirePermission("inventory.manage","inventory");
    const id=z.uuid().safeParse(form.get("supplierId"));
    const supplier=id.success?await db.supplier.findUnique({where:{id:id.data},select:{id:true,name:true}}):null;
    if(!supplier)throw new PosError("Selecciona un proveedor registrado.");
    await receiveGoods(db,actor,{...Object.fromEntries(form),supplier:supplier.name,supplierId:supplier.id,items:JSON.parse(String(form.get("items"))),
      paymentParts:form.get("paymentParts")?JSON.parse(String(form.get("paymentParts"))):undefined});
  }catch(e){return {error:message(e)};}
  refresh();redirect("/admin/entradas?saved=1");
}
export async function costAction(form:FormData) {
  let error="";
  try{const data=z.object({productId:z.uuid(),locationId:z.string().min(1),cost:z.string()}).parse(Object.fromEntries(form)); const actor=await requirePermission("inventory.manage","inventory");await initializeCost(db,actor,data.productId,data.locationId,data.cost);}catch(e){error=message(e);}
  refresh();redirect(`/admin/entradas?${error?`error=${encodeURIComponent(error)}`:"saved=1"}`);
}
