import "server-only";
import {productMovement,signedCents} from "./product-movement";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { dateRange,units,amount,extendedCost,PosError } from "./domain";

import { loadPaymentSummary, PAYMENT_LABELS, type PaymentSummary } from "./payment-summary";
export const REPORTS:Record<string,string>={soldProducts:"Productos vendidos y reposición",movement:"Movimiento de productos",unsold:"Productos sin ventas en el período",sales:"Ventas por período",receipts:"Entradas de mercancía",valuation:"Valor del inventario",products:"Listado de productos",count:"Hoja de conteo físico",negative:"Existencias en cero o negativas",cash:"Arqueos de caja",payments:"Cobros y devoluciones por forma de pago y banco",cancellations:"Anulaciones y correcciones"};
export type ReportQuery={type?:string;from?:string;to?:string;branch?:string;register?:string;location?:string;payment?:string;movement?:string;slowUnits?:string;stock?:string};
export async function loadReport(query:ReportQuery){
 const actor=await requirePermission("reports.read","sales");
 const type=query.type||"sales"; if(!REPORTS[type]) throw new PosError("Reporte no disponible.");
 const range=dateRange(query.from,query.to);
 const all=actor.permissions.includes("inventory.all");
 const [branches,registers,locations]=await Promise.all([db.branch.findMany({where:all?{}:{locations:{some:{id:{in:actor.locationIds}}}}}),db.cashRegister.findMany({where:all?{}:{locationId:{in:actor.locationIds}}}),db.location.findMany({where:all?{}:{id:{in:actor.locationIds}}})]);
 const locationWhere={...(all?{}:{id:{in:actor.locationIds}}),...(query.location?{id:query.location}:{}),...(query.branch?{branchId:query.branch}:{})};
 if(query.location&&!all&&!actor.locationIds.includes(query.location)) throw new PosError("Ubicación no autorizada.");
 const allowedLocations=locations.filter(l=>(!query.location||l.id===query.location)&&(!query.branch||l.branchId===query.branch)).map(l=>l.id);
 const registerWhere={locationId:{in:allowedLocations},...(query.branch?{branchId:query.branch}:{}),...(query.register?{id:query.register}:{})};
 const createdAt={gte:range.gte,lt:range.lt};
 let headers:string[]=[],rows:string[][]=[],summary:{label:string;value:string}[]=[],truncated=false;
 let note:string|undefined;
 let paymentSummary:PaymentSummary|undefined;
 const limit=5000;
 if(query.payment&&!["CASH","CARD","TRANSFER","MIXED","CREDIT"].includes(query.payment)) throw new PosError("Forma de pago no válida.");
 if(type==="soldProducts"||type==="movement"||type==="unsold"){
  const slow=Number(query.slowUnits??5);if(query.movement&&!['ALL','HIGH','LOW','NONE','ZERO'].includes(query.movement))throw new PosError("Filtro de movimiento inválido.");
  const stockLocations=query.register?registers.filter(r=>r.id===query.register&&allowedLocations.includes(r.locationId)).map(r=>r.locationId):allowedLocations;
  const products=await productMovement(db,{from:range.gte,to:range.lt,locationIds:[...new Set(stockLocations)],register:query.register,payment:query.payment,slowUnits:slow,movement:type==="unsold"?"NONE":type==="movement"&&query.movement!=="NONE"?query.movement:undefined,onlySold:type!=="unsold"});
  truncated=products.length>limit;
  headers=type==="soldProducts"?["Código del producto","Producto","Marca","Categoría","Unidades vendidas","Unidades anuladas","Unidades devueltas al inventario","Unidades netas vendidas","Unidades para reponer lo vendido","Existencia actual","Venta neta DOP"]:["Código del producto","Producto","Movimiento","Unidades netas vendidas","Existencia actual","Última venta del período RD","Venta neta DOP"];
  rows=products.slice(0,limit).map(p=>type==="soldProducts"?[p.sku,p.name,p.brand,p.category,String(p.gross),String(p.cancelled),String(p.returned),String(p.net),String(Math.max(0,p.out)),String(p.stock),p.revenue]:[p.sku,p.name,p.movement,String(p.net),String(p.stock),p.last?stamp(p.last):"",p.revenue]);
  if(type==="unsold"){
   headers=["Código del producto","Producto","Existencia actual"];
   rows=products.slice(0,limit).map(p=>[p.sku,p.name,String(p.stock)]);
  }
  summary=type==="unsold"?[{label:"Productos sin ventas",value:String(products.length)}]:[{label:"Productos encontrados",value:String(products.length)},{label:"Unidades netas vendidas",value:String(products.reduce((n,p)=>n+p.net,0))},{label:"Venta neta DOP",value:amount(products.reduce((n,p)=>n+signedCents(p.revenue),0))},...(type==="soldProducts"?[{label:"Unidades para reponer lo vendido",value:String(products.reduce((n,p)=>n+Math.max(0,p.out),0))}]:[{label:"Productos de bajo movimiento",value:String(products.filter(p=>p.movement==="Bajo movimiento").length)}])];
  note=type==="soldProducts"?"Reposición equivalente a las unidades vendidas menos las reintegradas por anulación en el período, nunca menor que cero. No descuenta la existencia actual ni incluye bajas, compras o transferencias; es una guía para reponer lo vendido, no una orden de compra ni sustituto de un conteo físico. Una anulación sin reintegro reduce la venta neta, pero la mercancía continúa fuera del almacén.":`Orden inicial por unidades netas vendidas, de mayor a menor. Bajo movimiento: de 1 a ${slow} unidades netas en el período; mayor movimiento: más de ${slow}.`;
  if(type==="unsold")note="Productos sin ventas ni anulaciones en el período seleccionado.";
  note+=" Las anulaciones se descuentan en su propia fecha y se atribuyen al almacén/caja de la venta original. Los productos y existencias se muestran al estado actual; no se incluyen productos creados después del período. Los filtros de caja y pago afectan las ventas, no representan un inventario histórico.";
 }else if(type==="sales"){
  const base={session:{register:registerWhere},...(query.payment?{paymentMethod:query.payment}:{})},where={createdAt,...base},cancelWhere={createdAt,...base};
  const [sales,totals,cancellations,cancelTotals]=await Promise.all([db.posSale.findMany({where,include:{payments:{where:{method:"TRANSFER"},select:{bankName:true,reference:true}},cancellation:true,session:{include:{register:{include:{branch:true}}}}},orderBy:{createdAt:"desc"},take:limit+1}),db.posSale.aggregate({where,_sum:{total:true,costTotal:true},_count:true}),db.saleCancellation.findMany({where:cancelWhere,include:{refunds:{where:{method:"TRANSFER"},select:{bankName:true,reference:true}},sale:true,session:{include:{register:{include:{branch:true}}}}},orderBy:{createdAt:"desc"},take:limit+1}),db.saleCancellation.aggregate({where:cancelWhere,_sum:{total:true,costTotal:true},_count:true})]);
  const breakdown=await loadPaymentSummary({createdAt,session:{register:registerWhere}},{createdAt,session:{register:registerWhere}});
  paymentSummary=query.payment?{...breakdown,payments:(await loadPaymentSummary(where,cancelWhere)).payments}:breakdown;
  headers=["Número interno","Fecha RD","Movimiento","Estado actual de factura","Sucursal","Caja","Cliente","Forma de pago","Subtotal DOP","Descuento DOP","Total DOP","Costo DOP","Margen bruto DOP"];
  const events=[...sales.map(v=>({at:v.createdAt,transfers:v.payments,row:[String(v.number),stamp(v.createdAt),v.correctionOfId?"Factura de corrección":"Venta",v.cancellation?v.cancellation.kind==="CORRECTION"?"CORREGIDA":"ANULADA":"VIGENTE",v.session.register.branch.name,v.session.register.name,v.customerName,PAYMENT_LABELS[v.paymentMethod]??v.paymentMethod,v.subtotal.toFixed(2),v.discount.toFixed(2),v.total.toFixed(2),v.costTotal.toFixed(2),amount(units(v.total)-units(v.costTotal))]})),...cancellations.map(c=>({at:c.createdAt,transfers:c.refunds,row:[String(c.sale.number),stamp(c.createdAt),"Anulación #"+c.number+(c.kind==="CORRECTION"?" · corrección":""),c.kind==="CORRECTION"?"CORREGIDA":"ANULADA",c.session.register.branch.name,c.session.register.name,c.sale.customerName,PAYMENT_LABELS[c.paymentMethod]??c.paymentMethod,amount(-units(c.sale.subtotal)),amount(-units(c.sale.discount)),amount(-units(c.total)),amount(-units(c.costTotal)),amount(-units(c.total)+units(c.costTotal))]}))].sort((a,b)=>b.at.getTime()-a.at.getTime());
  truncated=events.length>limit;
  if(query.payment==="TRANSFER"){
   const visibleColumns=[0,1,4,6,7,8,9,10];
   headers=[...visibleColumns.map(index=>headers[index]),"Banco","Referencia"];
   rows=events.slice(0,limit).map(({row,transfers})=>[
    ...visibleColumns.map(index=>row[index]),
    [...new Set(transfers.map(transfer=>transfer.bankName).filter(Boolean))].join(" · "),
    transfers.map(transfer=>transfer.reference).filter(Boolean).join(" · "),
   ]);
   note="Los importes negativos corresponden a devoluciones. Abre el número de factura para consultar el detalle.";
  }else rows=events.slice(0,limit).map(e=>e.row);
  const net=units(totals._sum.total??0)-units(cancelTotals._sum.total??0),cost=units(totals._sum.costTotal??0)-units(cancelTotals._sum.costTotal??0);
  summary=[{label:"Ventas emitidas",value:String(totals._count)},{label:"Importe emitido DOP",value:totals._sum.total?.toFixed(2)??"0.00"},{label:"Anulaciones del período",value:String(cancelTotals._count)},{label:"Devoluciones DOP",value:cancelTotals._sum.total?.toFixed(2)??"0.00"},{label:"Venta neta DOP",value:amount(net)},...(query.payment==="TRANSFER"?[]:[{label:"Costo neto DOP",value:amount(cost)},{label:"Margen bruto neto DOP",value:amount(net-cost)}])];
 }else if(type==="payments"){
  const saleWhere={createdAt,session:{register:registerWhere},...(query.payment==="MIXED"?{paymentMethod:"MIXED"}:{})},cancelWhere={createdAt,session:{register:registerWhere},...(query.payment==="MIXED"?{paymentMethod:"MIXED"}:{})},methodWhere=query.payment&&query.payment!=="MIXED"?{method:query.payment}:{},where={sale:saleWhere,fromLayaway:false,...methodWhere},refundWhere={cancellation:cancelWhere,...methodWhere};
  const [payments,totals,refunds,refundTotals,advances,advanceRefunds,advanceTotals,advanceRefundTotals]=await Promise.all([db.posPayment.findMany({where,include:{sale:{include:{session:{include:{register:{include:{branch:true}}}}}}},orderBy:{sale:{createdAt:"desc"}},take:limit+1}),db.posPayment.aggregate({where,_sum:{amount:true},_count:true}),db.saleRefund.findMany({where:refundWhere,include:{cancellation:{include:{sale:true,session:{include:{register:{include:{branch:true}}}}}}},orderBy:{cancellation:{createdAt:"desc"}},take:limit+1}),db.saleRefund.aggregate({where:refundWhere,_sum:{amount:true},_count:true}),db.layawayPayment.findMany({where:{createdAt,session:{register:registerWhere},...(query.payment==="MIXED"?{id:"__none__"}:{}),...methodWhere},include:{document:true,session:{include:{register:{include:{branch:true}}}}},orderBy:{createdAt:"desc"},take:limit+1}),db.layawayRefund.findMany({where:{cancellation:{createdAt,session:{register:registerWhere}},...(query.payment==="MIXED"?{id:"__none__"}:{}),...methodWhere},include:{payment:true,cancellation:{include:{document:true,session:{include:{register:{include:{branch:true}}}}}}},take:limit+1}),db.layawayPayment.aggregate({where:{createdAt,session:{register:registerWhere},...(query.payment==="MIXED"?{id:"__none__"}:{}),...methodWhere},_sum:{amount:true}}),db.layawayRefund.aggregate({where:{cancellation:{createdAt,session:{register:registerWhere}},...(query.payment==="MIXED"?{id:"__none__"}:{}),...methodWhere},_sum:{amount:true}})]);
  headers=["Venta","Fecha RD","Movimiento","Sucursal","Caja","Cliente","Tipo de pago de la factura","Medio","Banco","Referencia","Importe aplicado o devuelto DOP","Recibido o devuelto DOP"];
  const events=[...payments.map(p=>({at:p.sale.createdAt,row:[String(p.sale.number),stamp(p.sale.createdAt),"Cobro",p.sale.session.register.branch.name,p.sale.session.register.name,p.sale.customerName,PAYMENT_LABELS[p.sale.paymentMethod]??p.sale.paymentMethod,PAYMENT_LABELS[p.method]??p.method,p.bankName??"Sin banco registrado",p.reference,p.amount.toFixed(2),p.tendered.toFixed(2)]})),...refunds.map(r=>({at:r.cancellation.createdAt,row:[String(r.cancellation.sale.number),stamp(r.cancellation.createdAt),"Devolución · anulación #"+r.cancellation.number,r.cancellation.session.register.branch.name,r.cancellation.session.register.name,r.cancellation.sale.customerName,PAYMENT_LABELS[r.cancellation.sale.paymentMethod]??r.cancellation.sale.paymentMethod,PAYMENT_LABELS[r.method]??r.method,r.bankName??"Sin banco registrado",r.reference,amount(-units(r.amount)),amount(-units(r.amount))]}))].sort((a,b)=>b.at.getTime()-a.at.getTime());events.push(...advances.map(p=>({at:p.createdAt,row:["A-"+p.document.number,stamp(p.createdAt),"Abono #"+p.number,p.session.register.branch.name,p.session.register.name,p.document.customerName,"—",PAYMENT_LABELS[p.method]??p.method,p.bankName??"Sin banco registrado",p.reference,p.amount.toFixed(2),p.tendered.toFixed(2)]})),...advanceRefunds.map(r=>({at:r.cancellation.createdAt,row:["A-"+r.cancellation.document.number,stamp(r.cancellation.createdAt),"Devolución de anticipo #"+r.payment.number,r.cancellation.session!.register.branch.name,r.cancellation.session!.register.name,r.cancellation.document.customerName,"—",PAYMENT_LABELS[r.method]??r.method,r.bankName??"Sin banco registrado",r.reference,amount(-units(r.amount)),amount(-units(r.amount))]})));events.sort((a,b)=>b.at.getTime()-a.at.getTime());truncated=events.length>limit;rows=events.slice(0,limit).map(e=>e.row);
  if(query.payment==="TRANSFER"){
   const visibleColumns=[0,1,3,5,6,7,8,9,10,11];
   headers=visibleColumns.map(index=>headers[index]);
   rows=rows.map(row=>visibleColumns.map(index=>row[index]));
  }
  summary=[{label:"Anticipos cobrados DOP",value:advanceTotals._sum.amount?.toFixed(2)??"0.00"},{label:"Anticipos devueltos DOP",value:advanceRefundTotals._sum.amount?.toFixed(2)??"0.00"},{label:"Cobros de facturas",value:String(totals._count)},{label:"Cobrado DOP",value:totals._sum.amount?.toFixed(2)??"0.00"},{label:"Devoluciones",value:String(refundTotals._count)},{label:"Devuelto DOP",value:refundTotals._sum.amount?.toFixed(2)??"0.00"},{label:"Importe neto cobrado DOP",value:amount(units(totals._sum.amount??0)+units(advanceTotals._sum.amount??0)-units(refundTotals._sum.amount??0)-units(advanceRefundTotals._sum.amount??0))}];
 }else if(type==="cancellations"){
  const where={createdAt,session:{register:registerWhere},...(query.payment?{paymentMethod:query.payment}:{})},[documents,totals]=await Promise.all([db.saleCancellation.findMany({where,include:{sale:{include:{correctedBy:true,_count:{select:{items:true}}}},createdBy:{select:{name:true}},session:{include:{register:{include:{branch:true}}}}},orderBy:{createdAt:"desc"},take:limit+1}),db.saleCancellation.aggregate({where,_sum:{total:true,costTotal:true},_count:true})]);truncated=documents.length>limit;
  headers=["Factura original","Anulación","Fecha RD","Tipo","Nueva factura","Sucursal","Caja de devolución","Usuario","Motivo","Mercancía","Total devuelto DOP","Costo original DOP"];
  rows=documents.slice(0,limit).map(c=>[String(c.sale.number),String(c.number),stamp(c.createdAt),c.kind==="CORRECTION"?"Corrección":"Anulación",c.sale.correctedBy?String(c.sale.correctedBy.number):"",c.session.register.branch.name,c.session.register.name,c.createdBy.name,c.reason,!c.sale._count.items?"Solo servicios":c.restock?"Reintegrada al almacén original":"No reintegrada · pérdida al costo",c.total.toFixed(2),c.costTotal.toFixed(2)]);
  summary=[{label:"Anulaciones y correcciones",value:String(totals._count)},{label:"Importe devuelto DOP",value:totals._sum.total?.toFixed(2)??"0.00"}];
 }else if(type==="receipts"){
  const where={createdAt,locationId:{in:allowedLocations}};
  const [receipts,totals]=await Promise.all([db.goodsReceipt.findMany({where,include:{items:true},orderBy:{createdAt:"desc"},take:limit+1}),db.goodsReceipt.aggregate({where,_sum:{total:true},_count:true})]);
  headers=["Entrada","Fecha RD","Ubicación","Proveedor","Referencia","Código del producto","Producto","Cantidad","Costo unitario DOP","Importe DOP"];
  const expanded=receipts.flatMap(r=>r.items.map(i=>[String(r.number),stamp(r.createdAt),locations.find(l=>l.id===r.locationId)?.name??r.locationId,r.supplier,r.reference,i.sku,i.name,String(i.quantity),i.unitCost.toFixed(4),i.total.toFixed(2)]));truncated=receipts.length>limit||expanded.length>limit;rows=expanded.slice(0,limit);
  summary=[{label:"Entradas",value:String(totals._count)},{label:"Mercancía recibida DOP",value:totals._sum.total?.toFixed(2)??"0.00"}];
 }else if(type==="cash"){
  const sessions=await db.cashSession.findMany({where:{openedAt:createdAt,register:registerWhere},include:{register:{include:{branch:true}}},orderBy:{openedAt:"desc"},take:limit+1});truncated=sessions.length>limit;
  headers=["Sucursal","Caja","Abierta RD","Cerrada RD","Fondo inicial DOP","Esperado DOP","Contado DOP","Diferencia DOP","Estado"];
  rows=sessions.slice(0,limit).map(s=>[s.register.branch.name,s.register.name,stamp(s.openedAt),s.closedAt?stamp(s.closedAt):"",s.openingAmount.toFixed(2),s.expectedAmount?.toFixed(2)??"",s.countedAmount?.toFixed(2)??"",s.difference?.toFixed(2)??"",s.closedAt?"CERRADA":"ABIERTA"]);
 }else if(type==="products"){
  const products=await db.product.findMany({include:{brand:true,category:true},orderBy:{sku:"asc"},take:limit+1});truncated=products.length>limit;headers=["Código del producto","Producto","Marca","Categoría","Activo","Precio establecido DOP","Precio promocional DOP"];
  rows=products.slice(0,limit).map(p=>[p.sku,p.name,p.brand.name,p.category.name,p.active?"Sí":"No",p.price.toFixed(2),p.promotionalPrice?.toFixed(2)??""]);
 }else{
  if(type==="negative"&&query.stock&&!["zero","negative","both"].includes(query.stock))throw new PosError("Filtro de existencias no válido.");
  const stockFilter=query.stock==="zero"?{equals:0}:query.stock==="negative"?{lt:0}:{lte:0};
  if(type==="negative")note="Existencias actuales por ubicación. El reporte incluye saldos registrados de inventario.";
  const balances=await db.stockBalance.findMany({where:{location:locationWhere,...(type==="negative"?{onHand:stockFilter}:{})},include:{product:true,location:true},orderBy:[{locationId:"asc"},{productId:"asc"}],take:limit+1});truncated=balances.length>limit;
  headers=type==="count"?["Ubicación","Código del producto","Producto","Conteo físico","Observaciones"]:["Ubicación","Código del producto","Producto","Existencia","Costo promedio DOP","Valor al costo DOP","Precio establecido DOP","Valor a la venta DOP","Estado costo"];
  let costSum=0,saleSum=0,unknown=0;
  rows=balances.slice(0,limit).map(b=>{
   if(type==="count")return [b.location.name,b.product.sku,b.product.name,"",""];
   const negative=b.onHand<0,quantity=Math.abs(b.onHand),sign=negative?-1:1;
   const cost=b.averageCost===null?null:sign*extendedCost(units(b.averageCost,4),quantity),value=units(b.product.price)*b.onHand;
   costSum+=cost??0;saleSum+=value;if(cost===null&&b.onHand!==0)unknown++;
   return [b.location.name,b.product.sku,b.product.name,String(b.onHand),b.averageCost?.toFixed(4)??"",cost===null?"":amount(cost),b.product.price.toFixed(2),amount(value),cost===null?"SIN COSTO":"VALORADO"];
  });
  if(type!=="count")summary=[{label:"Valor al costo conocido DOP (filas mostradas)",value:amount(costSum)},{label:"Valor a la venta DOP (filas mostradas)",value:amount(saleSum)},{label:"Filas con existencias sin costo",value:String(unknown)}];
 }
 return {note,paymentSummary,type,title:REPORTS[type],range,headers,rows,summary,truncated,branches,registers,locations};
}
export function stamp(date:Date){return date.toLocaleString("es-DO",{timeZone:"America/Santo_Domingo",hour12:false});}
export function csv(headers:string[],rows:string[][]){return '\uFEFF'+[headers,...rows].map(row=>row.map(value=>'"'+(/^[\s]*[=+\-@]/.test(value)&&!/^-[0-9]+(?:\.[0-9]+)?$/.test(value)?"'"+value:value).replaceAll('"','""')+'"').join(",")).join("\r\n");}
