import {db} from "@/infrastructure/database";
import type {Prisma} from "@/generated/client-commercial/client";
import {units,amount} from './domain';
export const PAYMENT_LABELS:Record<string,string>={CASH:"Efectivo",CARD:"Tarjeta",TRANSFER:"Transferencia",MIXED:"Pago mixto",CREDIT:"A crédito"};
export async function loadPaymentSummary(where:Prisma.PosSaleWhereInput,refundWhere:Prisma.SaleCancellationWhereInput={sale:where},advanceActorId?:string,advanceSession?:Prisma.PosSaleWhereInput["session"]){
 // Internal callers supply scalar date ranges, not model-specific field references.
 const advanceOwner=advanceActorId??where.createdById;
 const session=advanceSession??where.session;
 const advanceWhere={...(advanceOwner?{createdById:advanceOwner}:{}),...(where.createdAt?{createdAt:where.createdAt}:{}),...(session?{session}:{}),...(where.sessionId?{sessionId:where.sessionId}:{}),...(where.id?{document:{sale:{id:where.id}}}:{}),...(where.paymentMethod==="MIXED"?{id:"__none__"}:typeof where.paymentMethod==="string"?{method:where.paymentMethod}:{})} as unknown as Prisma.LayawayPaymentWhereInput;
 const advanceRefundWhere={cancellation:{...(refundWhere.createdById?{createdById:refundWhere.createdById}:advanceOwner?{createdById:advanceOwner}:{}),...(refundWhere.createdAt?{createdAt:refundWhere.createdAt}:where.createdAt?{createdAt:where.createdAt}:{}),...(refundWhere.session?{session:refundWhere.session}:session?{session}:{}),...(where.id?{document:{sale:{id:where.id}}}:{}),...(refundWhere.sessionId?{sessionId:refundWhere.sessionId}:where.sessionId?{sessionId:where.sessionId}:{})},...(where.paymentMethod==="MIXED"?{id:"__none__"}:typeof where.paymentMethod==="string"?{method:where.paymentMethod}:{})} as unknown as Prisma.LayawayRefundWhereInput;
 const [sales,payments,cancellations,refunds,advances,advanceRefunds]=await Promise.all([
 db.posSale.groupBy({by:["paymentMethod"],where,_sum:{total:true},_count:true}),
 db.posPayment.groupBy({by:["method"],where:{sale:where,fromLayaway:false},_sum:{amount:true}}),
 db.saleCancellation.groupBy({by:["paymentMethod"],where:refundWhere,_sum:{total:true},_count:true}),
 db.saleRefund.groupBy({by:["method"],where:{cancellation:refundWhere},_sum:{amount:true}}),
 db.layawayPayment.groupBy({by:["method"],where:advanceWhere,_sum:{amount:true}}),
 db.layawayRefund.groupBy({by:["method"],where:advanceRefundWhere,_sum:{amount:true}})]);
 const categories=Object.entries(PAYMENT_LABELS).map(([method,label])=>{const s=sales.find(s=>s.paymentMethod===method),c=cancellations.find(s=>s.paymentMethod===method),total=s?._sum.total?.toFixed(2)??"0.00",refunded=c?._sum.total?.toFixed(2)??"0.00";return {method,label,count:s?._count??0,total,cancelledCount:c?._count??0,refunded,netTotal:amount(units(total)-units(refunded))};});
 return {advanceReceived:amount(advances.reduce((n,p)=>n+units(p._sum.amount?.toFixed(2)??0),0)),advanceRefunded:amount(advanceRefunds.reduce((n,p)=>n+units(p._sum.amount?.toFixed(2)??0),0)),sales:categories,refundCount:categories.reduce((n,s)=>n+s.cancelledCount,0),refundTotal:amount(categories.reduce((n,s)=>n+units(s.refunded),0)),netTotal:amount(categories.reduce((n,s)=>n+units(s.total)-units(s.refunded),0)),payments:Object.entries(PAYMENT_LABELS).filter(([method])=>method!=="MIXED"&&method!=="CREDIT").map(([method,label])=>{const received=amount(units(payments.find(p=>p.method===method)?._sum.amount?.toFixed(2)??0)+units(advances.find(p=>p.method===method)?._sum.amount?.toFixed(2)??0)),refunded=amount(units(refunds.find(p=>p.method===method)?._sum.amount?.toFixed(2)??0)+units(advanceRefunds.find(p=>p.method===method)?._sum.amount?.toFixed(2)??0));return {method,label,received,refunded,total:amount(units(received)-units(refunded))};})};
}
export type PaymentSummary=Awaited<ReturnType<typeof loadPaymentSummary>>;
