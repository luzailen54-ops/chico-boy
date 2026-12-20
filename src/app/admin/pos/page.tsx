import {InvoiceActivity} from "./invoice-activity";
import {COST_READ} from "@/modules/identity/module-access";
import {CancellationFields} from "@/components/cancellation-fields";
import {correctSaleAction} from "./ventas/[id]/anular/actions";
import {returnPlan} from "@/modules/pos/cancellation-plan";
import {invoiceStatus,invoiceVisibility} from "@/modules/pos/invoice-visibility";
import {cashExpected} from "@/modules/pos/cash-balance";
import type {Row} from "./item-form";
import {minimumSalePrice} from "@/modules/pos/price-floor";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { closeAction,saleAction } from "./actions";
import {CreditDisposition} from "./ventas/[id]/credit-disposition";
import { CashOpeningPanel, PrepareOpeningPanel } from "./opening";
import { DrawerButton } from "./drawer-button";
import { ItemForm } from "./item-form";
import { money } from "@/modules/pos/domain";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminIcon } from "@/components/admin-icon";
export default async function Pos({searchParams}:{searchParams:Promise<{error?:string;saved?:string;openingSaved?:string;closed?:string;retry?:string;correct?:string;correctionSession?:string}>}){
 const actor=await requirePermission("sales.use","sales"),q=await searchParams;
 if(q.correct&&(!z.uuid().safeParse(q.correct).success||!actor.permissions.includes("sales.cancel")))return <p>No tienes permiso o la referencia de corrección no es válida.</p>;
 const original=q.correct?await db.posSale.findFirst({where:{id:q.correct,...(actor.permissions.includes("inventory.all")?{}:{session:{register:{locationId:{in:actor.locationIds}}}})},include:{items:true,payments:true,cancellation:true,customer:true,session:{include:{register:true}}}}):null;
 if(q.correct&&(!original||original.cancellation))return <p>La factura no está disponible para corregir. <Link href="/admin/ventas">Consultar facturas</Link></p>;
 const correctionSessions=original?await db.cashSession.findMany({
  where:{closedAt:null,register:{active:true,branchId:original.session.register.branchId,...(actor.permissions.includes("inventory.all")?{}:{locationId:{in:actor.locationIds}})},
   OR:[{openedById:actor.id},{register:{locationId:original.session.register.locationId}}]},
  select:{id:true,openedById:true,register:{select:{id:true,name:true}}},
  orderBy:{openedAt:"desc"},
 }):[];
 const correctionSession=correctionSessions.find(s=>s.id===q.correctionSession)
  ??correctionSessions.find(s=>s.register.id===original?.session.registerId)
  ??correctionSessions.find(s=>s.openedById===actor.id)
  ??correctionSessions[0];
 const session=original&&!correctionSession?null:await db.cashSession.findFirst({
  where:correctionSession?{id:correctionSession.id,closedAt:null}:{openedById:actor.id,closedAt:null},
  include:{register:{include:{branch:true}}},
 });
 if(session&&!z.uuid().safeParse(q.retry).success){const params=new URLSearchParams();params.set("retry",randomUUID());if(q.error)params.set("error",q.error);if(q.correct)params.set("correct",q.correct);if(correctionSession)params.set("correctionSession",correctionSession.id);redirect(`/admin/pos?${params}`);}
 if(session&&q.retry){const previous=await db.posSale.findUnique({where:{key:q.retry}});if(previous?.createdById===actor.id)redirect(`/admin/pos/ventas/${previous.id}`);}
 let products=session?await db.product.findMany({where:{active:true},take:20,include:{balances:{where:{locationId:session.register.locationId}},category:true,images:{where:{primary:true},select:{assetId:true},take:1}},orderBy:[{name:"asc"},{id:"asc"}]}):[];
 let customers=session?await db.customer.findMany({where:{active:true},select:{id:true,name:true,wholesale:true},take:20,orderBy:{name:"asc"}}):[];
 const recentSales=session?await db.posSale.findMany({where:{AND:[invoiceVisibility(actor),{OR:[{sessionId:session.id},{correctionRoot:{original:{sessionId:session.id}}}]}]},include:{cancellation:{select:{kind:true}}},orderBy:[{createdAt:"desc"},{id:"desc"}],take:20}):[];
 const expected=session?await cashExpected(db,session.id):0;
 const closingAccounts=session&&!original?await db.treasuryAccount.findMany({where:{active:true,kind:{in:["VAULT","IN_TRANSIT","BANK"]}},orderBy:[{kind:"desc"},{name:"asc"}]}):[];
 const drawerRequest=session&&!original&&session.openedById===actor.id?await db.drawerOpeningRequest.findFirst({
  where:{sessionId:session.id,requestedById:actor.id,status:{in:["PENDING","APPROVED","SENDING"]},expiresAt:{gt:new Date()}},
  orderBy:{createdAt:"desc"},select:{id:true,status:true},
 }):null;
 const company=await db.company.findUniqueOrThrow({where:{id:"main"}});
 if(original&&session&&original.session.register.branchId!==session.register.branchId)return <p>Abre una caja de la misma sucursal de la factura original.</p>;
 const initialRows:Row[]=[],returnQuantities:Record<string,number>={},returnMinimumPrices:Record<string,string>={};
 if(original&&session){
  const extra=await db.product.findMany({where:{id:{in:original.items.map(i=>i.productId)}},include:{balances:{where:{locationId:session.register.locationId}},category:true,images:{where:{primary:true},select:{assetId:true},take:1}}});products=[...new Map([...products,...extra].map(p=>[p.id,p])).values()];
  if(original.customer?.active&&!customers.some(c=>c.id===original.customerId))customers.push({id:original.customer.id,name:original.customer.name,wholesale:original.customer.wholesale});
  for(const item of original.items){const p=products.find(p=>p.id===item.productId);if(!p)continue;
   const mode:Row["priceMode"]=item.priceMode==="MANUAL"&&p.allowManualPrice&&actor.permissions.includes("sales.price.manual")?"MANUAL":item.priceMode==="WHOLESALE"&&p.wholesalePrice!==null?"WHOLESALE":item.priceMode==="RETAIL2"&&p.retailPrice2!==null?"RETAIL2":"RETAIL";
   const tariff=mode==="WHOLESALE"?p.wholesalePrice:mode==="RETAIL2"?p.retailPrice2:p.promotionalPrice??p.price;
   const previousIncrease=mode!=="MANUAL"&&tariff!==null&&item.lineDiscount.isZero()&&item.unitPrice.gt(tariff);
   initialRows.push({productId:p.id,quantity:item.quantity,cost:"",complimentary:item.lineTotal.eq(0)&&item.lineDiscount.gt(0)?true:undefined,priceMode:mode,manualPrice:mode==="MANUAL"?item.unitPrice.toFixed(2):"",finalUnitPrice:previousIncrease?item.unitPrice.toFixed(2):undefined,discountType:item.discountType==="AMOUNT"?"AMOUNT":"PERCENT",discountPercent:mode===item.priceMode&&actor.permissions.includes("sales.discount.manual")?item.discountPercent.toFixed(2):"0",discountAmount:mode===item.priceMode&&actor.permissions.includes("sales.discount.manual")?item.discountUnitAmount.toFixed(2):"0"});
   if(original.session.register.locationId===session.register.locationId){const b=p.balances[0];try{const plan=returnPlan({quantity:b?.onHand??0,cost:b?.averageCost?.toFixed(4)??null},{quantity:item.quantity,unitCost:item.unitCost.toFixed(4)},true);returnQuantities[p.id]=item.quantity;if(actor.permissions.includes(COST_READ))returnMinimumPrices[p.id]=minimumSalePrice(plan.cost,company.minimumMarkupPercent,p.minMarkupPercent).price;}catch{return <p>No se puede preparar la corrección: revisa el costo y la existencia de {p.sku} antes de continuar.</p>;}}
  }
 }
 const field="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3";
 return <>{original&&<p className="my-4 rounded-lg bg-amber-50 p-4 font-semibold">Factura #{original.number}. Cambia los datos necesarios y revisa la diferencia antes de guardar.</p>}<Link className="mb-4 inline-block text-teal-700" href="/admin/ventas">Buscar facturas →</Link><Link className="ml-5 mb-4 inline-block text-teal-700" href="/admin/compromisos">Cotizaciones y apartados →</Link><Link className="ml-5 mb-4 inline-block text-teal-700" href="/admin/compromisos/nuevo?kind=ORDER">Nuevo pedido provisional →</Link><div className="page-heading"><div><p className="eyebrow">VENTAS Y COBROS</p><h1>Punto de venta</h1><p>Todo listo para tu próxima venta.</p></div><span className="status-pill"><span/>{session?"Caja abierta":"Caja por abrir"}</span></div>{q.error&&<p role="alert" className="my-5 text-red-700">{q.error}</p>}{q.closed&&<p role="status" className="my-5 text-emerald-700">Caja cerrada. El arqueo está disponible en Reportes.</p>}{!original&&<InvoiceActivity actor={actor}/>}
 {q.openingSaved&&<p role="status" className="my-5 text-emerald-700">Preparaciones de caja actualizadas.</p>}
 {!original&&<PrepareOpeningPanel actor={actor}/>}
 {original&&session&&correctionSessions.length>1&&<form className="my-5 flex flex-wrap items-end gap-3 rounded-lg border bg-white p-4">
  <input type="hidden" name="correct" value={original.id}/>
  <label>Caja donde se registrará la corrección<select name="correctionSession" defaultValue={session.id} className={field}>
   {correctionSessions.map(option=><option key={option.id} value={option.id}>{option.register.name}</option>)}
  </select></label>
  <button className="rounded-lg border px-4 py-3 text-teal-800">Seleccionar caja</button>
 </form>}
 {!original&&<section className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
  <div><h2 className="font-semibold">Cajón USB</h2><p className="text-sm text-slate-600">{session?"Apertura física sin imprimir una factura.":"Entra con la cuenta que tiene la caja abierta para solicitar una apertura."}</p></div>
  {session?.openedById===actor.id&&<DrawerButton key={session.id} sessionId={session.id} initial={drawerRequest}/>}
 </section>}
 {!session?(original?<p className="my-5 rounded-lg bg-amber-50 p-4">No hay una caja abierta autorizada en esta sucursal. Puedes editar los datos impresos desde la factura. Para corregir un cobro, usa una caja de la sucursal cuando esté abierta.</p>:<CashOpeningPanel actor={actor}/> ):<><section className="session-strip"><span className="session-location"><AdminIcon name="shop"/>{session.register.branch.name}<span>/</span><strong>{session.register.name}</strong></span><span>Fondo <strong>{money(session.openingAmount)}</strong></span><span>Efectivo esperado <strong>{money(expected/100)}</strong></span></section><ItemForm products={products.map(p=>({active:p.active,id:p.id,sku:p.sku,name:p.name,retailPrice2:p.retailPrice2?.toFixed(2),hasCost:p.balances[0]?.averageCost!=null,minimumPrice:actor.permissions.includes(COST_READ)&&p.balances[0]?.averageCost!=null?minimumSalePrice(p.balances[0].averageCost,company.minimumMarkupPercent,p.minMarkupPercent).price:null,wholesalePrice:p.wholesalePrice?.toFixed(2),maxRetailDiscount:p.maxRetailDiscount?.toFixed(2),maxWholesaleDiscount:p.maxWholesaleDiscount?.toFixed(2),maxRetailDiscountAmount:p.maxRetailDiscountAmount?.toFixed(2),maxWholesaleDiscountAmount:p.maxWholesaleDiscountAmount?.toFixed(2),allowManualPrice:p.allowManualPrice,regularPrice:p.price.toFixed(2),price:(p.promotionalPrice??p.price).toFixed(2),category:p.category.name,image:p.images[0]?`/api/media/${p.images[0].assetId}`:undefined,available:p.balances.reduce((n,b)=>n+b.onHand-b.reserved,0)}))} sessionId={session.id} referenceKey={z.uuid().safeParse(q.retry).success?q.retry!:randomUUID()} initialRows={initialRows} initialCustomerId={original?.customer?.active?original.customerId??"":""} initialCustomerName={original?.customerName??""} correctionId={original?.id} correctionTotal={original?.total.toFixed(2)} originalPayment={original?.paymentMethod} initialShipping={original?.shippingAmount?.toFixed(2)} initialRepair={original?.repairAmount?.toFixed(2)} returnQuantities={returnQuantities} returnMinimumPrices={returnMinimumPrices} correctionFields={original?<><CancellationFields correction saleId={original.id} saleNumber={original.number} total={original.total.toFixed(2)} payments={original.payments.map(p=>({id:p.id,method:p.method,amount:p.amount.toFixed(2),bankName:p.bankName}))} sessionId={session.id} requestKey={q.retry!}/>{original.paymentMethod==="CREDIT"&&<CreditDisposition saleId={original.id} correction/>}</>:undefined} action={original?correctSaleAction:saleAction} customers={customers} permissions={actor.permissions} locationId={session.register.locationId}/>
 <details className="session-details"><summary><AdminIcon name="receipt"/>Últimas ventas de esta sesión<span>{recentSales.length}</span></summary><div className="my-5 space-y-2">{recentSales.map(s=><Link key={s.id} href={`/admin/pos/ventas/${s.id}`} className={s.cancellation?.kind==="CORRECTION"?"recent-sale bg-orange-50":"recent-sale"}><span>#{s.number} · {s.customerName}{(s.cancellation||s.correctionOfId)&&<small className="block font-semibold">{invoiceStatus(s)}</small>}</span><strong>{money(s.total)}</strong><span>{({CASH:"Efectivo",CARD:"Tarjeta",TRANSFER:"Transferencia",MIXED:"Pago mixto",CREDIT:"A crédito"} as Record<string,string>)[s.paymentMethod]}</span><AdminIcon name="arrow" size={16}/></Link>)}</div></details><details className="session-details"><summary><AdminIcon name="cash"/>Cierre de caja y arqueo</summary><form action={closeAction} className="mt-10 grid gap-5 rounded-xl border border-slate-200 p-6 md:grid-cols-2"><input type="hidden" name="sessionId" value={session.id}/><label>Efectivo contado al cierre<input name="countedAmount" type="number" min={0} step="0.01" required className={field}/></label><label>Fondo que queda en el cajón<input name="retained" type="number" min="0" step="0.01" required defaultValue={session.openingAmount.toFixed(2)} className={field}/></label><label>Destino del efectivo retirado<select name="destination" className={field}><option value="">Selecciona bóveda, depósito pendiente o banco</option>{closingAccounts.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}</select></label><label>Banco de destino si el depósito queda pendiente<select name="bankId" className={field}><option value="">Selecciona el banco</option>{closingAccounts.filter(account=>account.kind==="BANK").map(account=><option key={account.id} value={account.id}>{account.name}</option>)}</select></label><label>Quién lleva el depósito<input name="responsible" maxLength={120} className={field}/></label><label>Referencia del traslado o depósito<input name="reference" maxLength={120} className={field}/></label><label>Motivo si hay diferencia<input name="note" maxLength={300} className={field}/></label><button className="self-end rounded-lg border border-teal-600 p-3 text-teal-700">Cerrar caja y guardar arqueo</button><p className="text-sm text-slate-500 md:col-span-2">Incluye el fondo inicial. Tarjetas y transferencias no se suman al efectivo. Los anticipos de apartados en efectivo se suman; sus devoluciones y las de facturas se descuentan. La entrega de un apartado saldado no vuelve a cobrar esos anticipos. El cierre anterior no se altera.</p></form></details></>}
 </>;
}
