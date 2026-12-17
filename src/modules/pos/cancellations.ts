import type {Prisma,PrismaClient} from "@/generated/client-commercial/client";
import {assertAccess,INVOICE_MANAGER_ROLES,type Principal} from "@/modules/identity/policy";
import {amount,units,PosError,saleSchema,saleRevenue} from "./domain";
import {cancellationRequestSchema,returnPlan} from "./cancellation-plan";
import {cashExpected} from "./cash-balance";
import {confirmSaleTransaction} from "./operations";
import {paymentLedgerAccount, lockTreasuryAccount,postTreasuryEntry,treasuryBalance,treasuryLedgerAccount} from "./treasury";
type Tx=Prisma.TransactionClient;
type Input=ReturnType<typeof cancellationRequestSchema.parse>;
async function lockContext(tx:Tx,actor:Principal,data:Input,correction=false){
 if(!await tx.userRole.count({where:{userId:actor.id,user:{active:true},role:{key:{in:INVOICE_MANAGER_ROLES}}}}))throw new PosError("No tienes permiso. Solo administradores y supervisores pueden anular o corregir facturas.");
 assertAccess(actor,"sales.cancel",{moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"sales"}}))?.enabled??false});
 await tx.$queryRaw`SELECT id FROM "CashSession" WHERE id=${data.sessionId} FOR UPDATE`;
 const session=await tx.cashSession.findUnique({where:{id:data.sessionId},include:{register:true}});
 if(!session)throw new PosError("Selecciona una caja para registrar la operación.");
 assertAccess(actor,"sales.cancel",{locationId:session.register.locationId});
 if(data.creditDisposition==="REFUND"&&data.creditTreasuryAccountId)await lockTreasuryAccount(tx,data.creditTreasuryAccountId);
 await tx.$queryRaw`SELECT id FROM "PosSale" WHERE id=${data.saleId} FOR UPDATE`;
 const sale=await tx.posSale.findUnique({where:{id:data.saleId},include:{items:true,payments:true,cancellation:{include:{refunds:true}},session:{include:{register:true}}}});
 if(!sale)throw new PosError("Factura no encontrada.");
 const credit=sale.paymentMethod==="CREDIT";
 if(!correction&&session.id!==sale.sessionId)throw new PosError("La anulación debe vincularse a la sesión de la factura original.");
 assertAccess(actor,"sales.cancel",{locationId:sale.session.register.locationId});
 if(sale.session.register.branchId!==session.register.branchId)throw new PosError("La devolución debe registrarse en una caja de la misma sucursal de la factura.");
 if(correction&&session.openedById!==actor.id&&sale.session.register.locationId!==session.register.locationId){
  throw new PosError("Para corregir en la caja de otro usuario, elige una del mismo almacén de la factura.");
 }
 const collected=credit?units(sale.creditCarriedAmount)+units((await tx.creditCollection.aggregate({where:{saleId:sale.id},_sum:{amount:true}}))._sum.amount??0):0;
 if(sale.cancellation){const c=sale.cancellation;if(c.key===data.key&&c.createdById===actor.id&&c.reason===data.reason&&c.sessionId===data.sessionId&&c.restock===data.restock&&c.refunds.length===data.refunds.length&&c.refunds.every(r=>data.refunds.some(v=>v.paymentId===r.paymentId&&v.reference===r.reference)))return {sale,session,previous:c,collected};throw new PosError("Esta factura ya está anulada o corregida. Consulta su comprobante.");}
 if(correction&&(session.closedAt||!session.register.active||!await tx.location.findFirst({where:{id:session.register.locationId,active:true}})))throw new PosError("Selecciona una caja activa para registrar el movimiento.");
 if(data.refunds.length!==sale.payments.length||new Set(data.refunds.map(r=>r.paymentId)).size!==data.refunds.length||sale.payments.some(p=>!data.refunds.some(r=>r.paymentId===p.id)))throw new PosError("La devolución debe incluir todos los pagos originales.");
 for(const p of sale.payments)if(p.method!=="CASH"&&!data.refunds.find(r=>r.paymentId===p.id)?.reference)throw new PosError("Indica la referencia del reverso de cada tarjeta o transferencia. El sistema registra la devolución; no ejecuta operaciones bancarias.");
 return {sale,session,previous:null,collected};
}
async function cancelInTransaction(tx:Tx,actor:Principal,data:Input,context:Awaited<ReturnType<typeof lockContext>>,kind:"VOID"|"CORRECTION",cashRefundAccountId?:string){
 if(context.previous)return context.previous;
 const {sale}=context,items=[];let delta=0;
 for(const item of [...sale.items].sort((a,b)=>a.productId.localeCompare(b.productId))){
  const locationId=sale.session.register.locationId,where={productId_locationId:{productId:item.productId,locationId}};
  await tx.stockBalance.upsert({where,create:{productId:item.productId,locationId},update:{}});
  await tx.$queryRaw`SELECT "productId" FROM "StockBalance" WHERE "productId"=${item.productId} AND "locationId"=${locationId} FOR UPDATE`;
  const balance=await tx.stockBalance.findUniqueOrThrow({where}),plan=returnPlan({quantity:balance.onHand,cost:balance.averageCost?.toFixed(4)??null},{quantity:item.quantity,unitCost:item.unitCost.toFixed(4)},data.restock);
  if(data.restock)await tx.stockBalance.update({where,data:{onHand:plan.quantity,averageCost:plan.cost}});
  delta+=plan.delta;amount(delta);
  items.push({productId:item.productId,sku:item.sku,name:item.name,quantity:item.quantity,unitCost:item.unitCost,originalCost:item.costTotal,inventoryDelta:amount(plan.delta),previousQuantity:balance.onHand,finalQuantity:plan.quantity,previousCost:balance.averageCost,finalCost:plan.cost});
 }
 const cancellation=await tx.saleCancellation.create({data:{key:data.key,saleId:sale.id,sessionId:data.sessionId,createdById:actor.id,kind,paymentMethod:sale.paymentMethod,reason:data.reason,restock:data.restock,total:sale.total,costTotal:sale.costTotal,inventoryDelta:amount(delta),items:{create:items},refunds:{create:sale.payments.map(p=>({paymentId:p.id,method:p.method,bankId:p.bankId,bankName:p.bankName,amount:p.amount,reference:data.refunds.find(r=>r.paymentId===p.id)!.reference}))}}});
 if(data.restock&&sale.items.length){const original=await tx.inventoryDocument.findUniqueOrThrow({where:{idempotencyKey:"sale:"+sale.id}});await tx.inventoryDocument.create({data:{idempotencyKey:"cancel:"+cancellation.id,type:"REVERSAL",status:"POSTED",reason:`Anulación #${cancellation.number} de factura #${sale.number}`,reference:sale.id,reversalOfId:original.id,createdById:actor.id,postedAt:new Date(),movements:{create:sale.items.map(i=>({productId:i.productId,locationId:sale.session.register.locationId,quantity:i.quantity}))}}});}
 const cost=units(sale.costTotal),difference=cost-delta,lines=[
  ...saleRevenue(units(sale.total),sale).map(({account,cents})=>({account,debit:amount(cents),credit:"0.00"})),
  ...sale.payments.map(p=>({account:p.method==="CASH"&&cashRefundAccountId?treasuryLedgerAccount(cashRefundAccountId):paymentLedgerAccount(p),debit:"0.00",credit:p.amount.toFixed(2)})),
  ...(sale.paymentMethod==="CREDIT"?[{account:"1130",debit:"0.00",credit:sale.total.toFixed(2)}]:[]),
  ...(sale.items.length?[{account:"5101",debit:"0.00",credit:sale.costTotal.toFixed(2)},...(data.restock?
   [{account:"1201",debit:amount(Math.max(0,delta)),credit:amount(Math.max(0,-delta))},{account:"5102",debit:amount(Math.max(0,difference)),credit:amount(Math.max(0,-difference))}]
   :[{account:"5103",debit:sale.costTotal.toFixed(2),credit:"0.00"}])]:[]),
 ];
 await tx.journalEntry.create({data:{sourceKey:"cancel:"+cancellation.id,description:`${kind==="CORRECTION"?"Corrección":"Anulación"} de factura #${sale.number}: ${data.reason}`,createdById:actor.id,lines:{create:lines}}});
 await tx.auditEvent.create({data:{actorId:actor.id,action:"sale.cancel",entity:"SaleCancellation",entityId:cancellation.id,metadata:{saleId:sale.id,number:sale.number,kind,reason:data.reason,restock:data.restock,total:sale.total.toFixed(2),sessionId:data.sessionId,cashRefundAccountId:cashRefundAccountId??null}}});
 return cancellation;
}
async function ensureCash(tx:Tx,sessionId:string){if(await cashExpected(tx,sessionId)<0)throw new PosError("No hay efectivo suficiente en esta caja para la devolución. Revisa el dinero disponible o utiliza una caja propia con fondo suficiente.");}

async function settleCreditAdjustment(tx:Tx,actor:Principal,cancellationId:string,customerId:string|null,cents:number,data:Input) {
 if(cents===0)return;
 const kind=data.creditDisposition;
 if(!kind||!customerId)throw new PosError("Elige si devuelves el importe abonado o lo dejas como saldo a favor.");
 let accountId:string|null=null;
 if(kind==="REFUND"){
  if(!data.creditTreasuryAccountId||data.creditReference.length<3)throw new PosError("Selecciona la cuenta e indica la referencia de la devolución.");
  const account=await lockTreasuryAccount(tx,data.creditTreasuryAccountId);
  if(!["BANK","VAULT","PETTY"].includes(account.kind))throw new PosError("Selecciona un banco, bóveda o caja chica.");
  if(account.pettyLimit!==null&&cents>units(account.pettyLimit))throw new PosError("La devolución supera el límite de caja chica.");
  if(await treasuryBalance(tx,account.id)<cents)throw new PosError("La cuenta de devolución no tiene saldo suficiente.");
  accountId=account.id;
 }
 await tx.creditAdjustmentSettlement.create({data:{cancellationId,customerId,kind,amount:amount(cents),treasuryAccountId:accountId,reference:data.creditReference}});
 await postTreasuryEntry(tx,actor,{
  key:`credit-settlement:${cancellationId}`,description:kind==="REFUND"?"Devolución de abonos":"Saldo a favor del cliente",
  debit:"1130",credit:accountId?treasuryLedgerAccount(accountId):"2130",cents,
 });
}

export async function cancelSale(db:PrismaClient,actor:Principal,input:unknown) {
 const data=cancellationRequestSchema.parse(input);
 return db.$transaction(async tx=>{
  const context=await lockContext(tx,actor,data);
  if(context.previous){
   if(context.previous.kind!=="VOID")throw new PosError("La factura fue corregida.");
   return context.previous;
  }
  const cash=context.sale.payments.filter(payment=>payment.method==="CASH").reduce((sum,payment)=>sum+units(payment.amount),0);
  let cashRefundAccountId:string|undefined;
  if(context.session.closedAt&&cash>0){
   if(!data.cashRefundAccountId)throw new PosError("La caja original está cerrada. Selecciona el origen del efectivo en Tesorería.");
   const account=await lockTreasuryAccount(tx,data.cashRefundAccountId);
   if(account.kind!=="VAULT"&&account.kind!=="PETTY")throw new PosError("Selecciona una bóveda o caja chica.");
   if(account.pettyLimit!==null&&cash>units(account.pettyLimit))throw new PosError("La devolución supera el límite de caja chica.");
   if(await treasuryBalance(tx,account.id)<cash)throw new PosError("La cuenta de Tesorería no tiene efectivo suficiente para la devolución.");
   cashRefundAccountId=account.id;
  }
  const result=await cancelInTransaction(tx,actor,data,context,"VOID",cashRefundAccountId);
  await settleCreditAdjustment(tx,actor,result.id,context.sale.customerId,context.collected,data);
  if(!context.session.closedAt&&cash>0)await ensureCash(tx,data.sessionId);
  return result;
 },{timeout:30000});
}
export async function correctSale(db:PrismaClient,actor:Principal,original:unknown,replacement:unknown){const data=cancellationRequestSchema.parse(original),saleData=saleSchema.parse(replacement);if(saleData.correctionOfId&&saleData.correctionOfId!==data.saleId)throw new PosError("La referencia de corrección no coincide.");saleData.correctionOfId=data.saleId;if(!data.restock||saleData.sessionId!==data.sessionId)throw new PosError("La corrección debe revertir el movimiento original y utilizar la misma caja para la nueva factura.");return db.$transaction(async tx=>{
 const context=await lockContext(tx,actor,data,true);if(context.previous){const previous=await tx.posSale.findUnique({where:{correctionOfId:data.saleId}});if(context.previous.kind==="CORRECTION"&&previous?.key===saleData.key&&previous.createdById===actor.id)return previous;throw new PosError("La factura ya fue anulada o corregida.");}
 // Same order as ordinary sales: company, products, then stock, all sorted.
 await tx.$queryRaw`SELECT id FROM "Company" WHERE id='main' FOR SHARE`;
 const productIds=[...new Set([...context.sale.items,...saleData.items].map(i=>i.productId))].sort();
 for(const id of productIds)await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${id} FOR SHARE`;
 const pairs=productIds.flatMap(productId=>[...new Set([context.sale.session.register.locationId,context.session.register.locationId])].map(locationId=>({productId,locationId}))).sort((a,b)=>a.productId.localeCompare(b.productId)||a.locationId.localeCompare(b.locationId));
 for(const p of pairs){await tx.stockBalance.upsert({where:{productId_locationId:p},create:p,update:{}});await tx.$queryRaw`SELECT "productId" FROM "StockBalance" WHERE "productId"=${p.productId} AND "locationId"=${p.locationId} FOR UPDATE`;}
 const cancellation=await cancelInTransaction(tx,actor,data,context,"CORRECTION");
 const creditDueDate=context.sale.creditDueDate??undefined;
 if(context.collected>0&&saleData.customerId!==context.sale.customerId)throw new PosError("Para conservar los abonos, mantén el mismo cliente.");
 const result=await confirmSaleTransaction(tx,actor,saleData,context.session,data.saleId,undefined,creditDueDate?{dueDate:creditDueDate,carried:context.collected}:undefined);
 await settleCreditAdjustment(tx,actor,cancellation.id,context.sale.customerId,context.collected-units(result.creditCarriedAmount),data);
 if(!creditDueDate)await ensureCash(tx,data.sessionId);
 return result;
},{timeout:30000});}
