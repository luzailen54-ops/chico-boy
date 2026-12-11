import {ListNavigation,ListSearch} from "@/components/list-navigation";
import {pageNumber,pageWindow} from "@/shared/pagination";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { ItemForm } from "../pos/item-form";
import { receiptAction,costAction } from "../pos/actions";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {lastReceiptCosts} from "@/modules/pos/purchase-history";
import { amount, money, units } from "@/modules/pos/domain";
import Link from "next/link";
import {Prisma} from "@/generated/client-commercial/client";
import {cashExpected} from "@/modules/pos/cash-balance";
import {treasuryBalance} from "@/modules/pos/treasury";
import { SupplierPaymentForm,type TreasuryChoice } from "./payment-fields";
import { redirect } from "next/navigation";
export default async function Receipts({searchParams}:{searchParams:Promise<{error?:string;saved?:string;retry?:string;q?:string;page?:string;unknownPage?:string;pending?:string}>}){
 const actor=await requirePermission("inventory.manage","inventory"),q=await searchParams;
 if(!z.uuid().safeParse(q.retry).success){const params=new URLSearchParams();params.set("retry",randomUUID());if(q.error)params.set("error",q.error);if(q.saved)params.set("saved",q.saved);if(q.q)params.set("q",q.q);if(q.page)params.set("page",q.page);if(q.unknownPage)params.set("unknownPage",q.unknownPage);if(q.pending==="1")params.set("pending","1");redirect(`/admin/entradas?${params}`);}
 const scope=actor.permissions.includes("inventory.all")?{}:{id:{in:actor.locationIds}};
 const pendingIds=q.pending==="1"?await db.$queryRaw<{id:string}[]>`SELECT r.id FROM "GoodsReceipt" r WHERE r.total>(SELECT COALESCE(SUM(p.amount),0) FROM "SupplierPayment" p WHERE p."receiptId"=r.id) ${actor.permissions.includes("inventory.all")?Prisma.empty:actor.locationIds.length?Prisma.sql`AND r."locationId" IN (${Prisma.join(actor.locationIds)})`:Prisma.sql`AND FALSE`}`:null;
 const text=(q.q??"").trim().slice(0,150),search={contains:text,mode:"insensitive" as const},receiptWhere={...(pendingIds?{id:{in:pendingIds.map(row=>row.id)}}:{}),...(actor.permissions.includes("inventory.all")?{}:{locationId:{in:actor.locationIds}}),...(text?{OR:[{supplier:search},{reference:search},{items:{some:{OR:[{sku:search},{name:search}]}}}]}:{})},unknownWhere={averageCost:null,onHand:{gt:0},location:scope,...(text?{product:{OR:[{sku:search},{name:search}]}}:{})},[receiptTotal,unknownTotal]=await Promise.all([db.goodsReceipt.count({where:receiptWhere}),db.stockBalance.count({where:unknownWhere})]),window=pageWindow(receiptTotal,pageNumber(q.page)),unknownWindow=pageWindow(unknownTotal,pageNumber(q.unknownPage));
 const [locations,products,unknown,receipts]=await Promise.all([db.location.findMany({where:{active:true,...scope},orderBy:{name:"asc"}}),db.product.findMany({where:{active:true},take:20,orderBy:{name:"asc"}}),db.stockBalance.findMany({where:unknownWhere,include:{product:true,location:true},orderBy:[{productId:"asc"},{locationId:"asc"}],skip:unknownWindow.skip,take:unknownWindow.take}),db.goodsReceipt.findMany({where:receiptWhere,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:window.skip,take:window.take,include:{items:true,supplierPayments:{orderBy:{createdAt:"asc"},include:{treasuryAccount:{select:{name:true}}}}}})]);
 const lastCosts=await lastReceiptCosts(actor,products.map(product=>product.id));
 const accounts=actor.permissions.includes("accounting.read")?await db.treasuryAccount.findMany({where:{active:true},select:{id:true,name:true,kind:true},orderBy:[{kind:"desc"},{name:"asc"}]}):[];
 const treasuryAccounts:TreasuryChoice[]=await Promise.all(accounts.map(async account=>({...account,balance:amount(await treasuryBalance(db,account.id))})));
 const drawer=actor.permissions.includes("accounting.read")?await db.cashSession.findFirst({where:{openedById:actor.id,closedAt:null,register:{active:true}},include:{register:true}}):null;
 if(drawer)treasuryAccounts.push({id:"drawer",name:drawer.register.name,kind:"DRAWER",balance:amount(await cashExpected(db,drawer.id)),locationId:drawer.register.locationId});
 const field="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3";
 return <><h1 className="text-3xl font-bold">Entradas de mercancía</h1><p className="my-3 text-slate-500">Compras por proveedor, cantidades y costo de adquisición. Importes en DOP; registra el costo que corresponde al inventario.</p>{q.error&&<p role="alert" className="my-5 text-red-700">{q.error}</p>}{q.saved&&<p role="status" className="my-5 text-emerald-700">Operación registrada.</p>}
 <ListSearch query={q.q} placeholder="Proveedor, referencia o producto"/>{unknownTotal>0&&<section className="my-8 rounded-xl border border-amber-300 p-6"><h2 className="text-xl font-bold">Existencias anteriores sin costo</h2><p className="my-3 text-slate-500">No inventamos costos para mercancía ya registrada. Define su costo unitario real antes de vender o recibir más unidades. Se registrará un saldo inicial en contabilidad interna; no cambia la cantidad.</p>{unknown.map(b=><form key={`${b.productId}-${b.locationId}`} action={costAction} className="my-4 grid gap-4 border-t border-slate-200 pt-4 md:grid-cols-3"><input type="hidden" name="productId" value={b.productId}/><input type="hidden" name="locationId" value={b.locationId}/><p>{b.product.sku} · {b.product.name}<span className="block text-sm text-slate-500">{b.location.name} · {b.onHand} unidades</span></p><label>Costo unitario inicial<input name="cost" type="number" min={0} step="0.0001" required className={field}/></label><button className="self-end rounded-lg border border-teal-600 p-3 text-teal-700">Guardar costo inicial</button></form>)}<ListNavigation path="/admin/entradas" query={{...q,retry:q.retry}} {...unknownWindow} total={unknownTotal} pageKey="unknownPage" label="saldos sin costo"/></section>}
 <section className="my-8 rounded-xl border border-slate-200 p-6"><h2 className="mb-6 text-xl font-bold">Nueva entrada</h2><ItemForm receipt action={receiptAction} products={products.map(p=>({id:p.id,sku:p.sku,name:p.name,purchaseCost:lastCosts.get(p.id)??p.purchaseCost?.toFixed(4),retailPrice2:p.retailPrice2?.toFixed(2),price:p.price.toFixed(2),wholesalePrice:p.wholesalePrice?.toFixed(2),maxRetailDiscount:p.maxRetailDiscount?.toFixed(2),maxWholesaleDiscount:p.maxWholesaleDiscount?.toFixed(2),maxRetailDiscountAmount:p.maxRetailDiscountAmount?.toFixed(2),maxWholesaleDiscountAmount:p.maxWholesaleDiscountAmount?.toFixed(2),allowManualPrice:p.allowManualPrice}))} permissions={actor.permissions} locations={locations} treasuryAccounts={treasuryAccounts} referenceKey={z.uuid().safeParse(q.retry).success?q.retry!:randomUUID()}/></section>
 <div id="entradas-registradas" className="flex flex-wrap items-center gap-4"><h2 className="text-xl font-bold">{q.pending==="1"?"Compras pendientes de pago":"Entradas registradas"}</h2><Link className="rounded-lg border border-teal-700 px-4 py-2 font-semibold text-teal-800" href={q.pending==="1"?"/admin/entradas#entradas-registradas":"/admin/entradas?pending=1#entradas-registradas"}>{q.pending==="1"?"Ver todas las entradas":"Ver compras pendientes de pago"}</Link></div>{q.pending==="1"&&!receiptTotal&&<p className="mt-4 text-slate-600">No hay compras pendientes de pago para estos filtros.</p>}
 <div className="my-5 space-y-4">{receipts.map(r=>{
  const balance=units(r.total)-r.supplierPayments.reduce((paid,payment)=>paid+units(payment.amount),0);
  return <details key={r.id} className="rounded-lg bg-white p-4">
   <summary>#{r.number} · {r.supplier} · {r.reference} · {money(r.total)} · {balance>0?`Pendiente ${money(amount(balance))}`:"Sin saldo pendiente"}</summary>
   <p className="mt-3">{r.paymentTerms==="IMMEDIATE"?"Contado":"Crédito"} · {r.createdAt.toLocaleString("es-DO",{timeZone:"America/Santo_Domingo"})}{r.dueDate?` · Vence ${r.dueDate.toLocaleDateString("es-DO",{timeZone:"UTC"})}`:""}</p>
   <ul className="mt-4 space-y-2">{r.items.map(i=><li key={i.id}>{i.sku} · {i.name} · {i.quantity} × RD$ {i.unitCost.toFixed(4)} = {money(i.total)}</li>)}</ul>
   {r.supplierPayments.length>0&&<ul className="mt-4 space-y-2">{r.supplierPayments.map(p=><li key={p.id}>
    Pago {money(p.amount)} · {p.method==="CASH"?"Efectivo":p.method==="CARD"?"Tarjeta":"Transferencia"} · {p.createdAt.toLocaleDateString("es-DO",{timeZone:"America/Santo_Domingo"})}{p.treasuryAccount&&` · ${p.treasuryAccount.name}`}{p.reference&&` · ${p.reference}`}
   </li>)}</ul>}
   {balance>0&&actor.permissions.includes("accounting.read")&&<SupplierPaymentForm receiptId={r.id} balance={amount(balance)} accounts={treasuryAccounts} requestKey={randomUUID()} locationId={r.locationId}/>}
  </details>;
 })}</div><ListNavigation path="/admin/entradas" query={q} {...window} total={receiptTotal} label="entradas"/></>;
}
