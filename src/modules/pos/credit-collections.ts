import type {PrismaClient} from "@/generated/client-commercial/client";
import {assertAccess,type Principal} from "@/modules/identity/policy";
import {z} from "zod";
import {amount,PosError,units} from "./domain";
import {lockTreasuryAccount,postTreasuryEntry,treasuryLedgerAccount} from "./treasury";

export async function collectCredit(db:PrismaClient,actor:Principal,input:unknown) {
  const data=z.object({
    key:z.uuid(),saleId:z.uuid(),amount:z.string(),source:z.union([z.uuid(),z.literal("drawer"),z.string().startsWith("credit:")]),
    reference:z.string().trim().max(120),
  }).parse(input);
  const cents=units(data.amount);
  if(cents<=0)throw new PosError("El abono debe ser mayor que cero.");
  await db.$transaction(async tx=>{
    const sale=await tx.posSale.findUnique({where:{id:data.saleId},include:{session:{include:{register:true}}}});
    if(!sale||sale.paymentMethod!=="CREDIT")throw new PosError("Factura a crédito no encontrada.");
    const locationId=sale.session.register.locationId;
    assertAccess(actor,"sales.use",{locationId});
    assertAccess(actor,"sales.cancel",{locationId});
    let sessionId:string|null=null;
    let treasuryAccountId:string|null=null;
    let customerCreditId:string|null=null;
    if(data.source==="drawer"){
      const [session]=await tx.$queryRaw<{id:string}[]>`
        SELECT s.id FROM "CashSession" s JOIN "CashRegister" r ON r.id=s."registerId"
        WHERE s."openedById"=${actor.id} AND s."closedAt" IS NULL AND r.active AND r."locationId"=${locationId}
        FOR UPDATE OF s
      `;
      if(!session)throw new PosError("Abre tu caja en el almacén de la factura para cobrar en efectivo.");
      sessionId=session.id;
    }else if(data.source.startsWith("credit:")){
      customerCreditId=z.uuid().parse(data.source.slice(7));
      await tx.$queryRaw`SELECT "cancellationId" FROM "CreditAdjustmentSettlement" WHERE "cancellationId"=${customerCreditId} FOR UPDATE`;
      const credit=await tx.creditAdjustmentSettlement.findUnique({where:{cancellationId:customerCreditId}});
      if(!credit||credit.kind!=="CUSTOMER_CREDIT"||credit.customerId!==sale.customerId)throw new PosError("El saldo a favor no corresponde a este cliente.");
    }else{
      if(data.reference.length<3)throw new PosError("Indica la referencia bancaria del abono.");
      const bank=await lockTreasuryAccount(tx,data.source);
      if(bank.kind!=="BANK")throw new PosError("Selecciona una cuenta bancaria.");
      treasuryAccountId=bank.id;
    }
    await tx.$queryRaw`SELECT id FROM "PosSale" WHERE id=${sale.id} FOR UPDATE`;
    if(await tx.saleCancellation.findUnique({where:{saleId:sale.id},select:{id:true}}))throw new PosError("La factura fue anulada o corregida.");
    const previous=await tx.creditCollection.findUnique({where:{key:data.key}});
    if(previous){
      if(previous.saleId===sale.id&&previous.createdById===actor.id&&previous.reference===data.reference&&
        previous.treasuryAccountId===treasuryAccountId&&previous.customerCreditId===customerCreditId&&units(previous.amount)===cents)return;
      throw new PosError("Referencia de abono no válida.");
    }
    const paid=await tx.creditCollection.aggregate({where:{saleId:sale.id},_sum:{amount:true}});
    if(cents>units(sale.total)-units(sale.creditCarriedAmount)-units(paid._sum.amount??0))throw new PosError("El abono supera el saldo pendiente.");
    if(customerCreditId){
      const credit=await tx.creditAdjustmentSettlement.findUniqueOrThrow({where:{cancellationId:customerCreditId}});
      const used=await tx.creditCollection.aggregate({where:{customerCreditId},_sum:{amount:true}});
      if(cents>units(credit.amount)-units(used._sum.amount??0))throw new PosError("El importe supera el saldo a favor disponible.");
    }
    const row=await tx.creditCollection.create({data:{
      key:data.key,saleId:sale.id,sessionId,treasuryAccountId,customerCreditId,amount:amount(cents),reference:data.reference,createdById:actor.id,
    }});
    await postTreasuryEntry(tx,actor,{key:`credit-collection:${row.id}`,description:`Abono de factura #${sale.number}`,
      debit:customerCreditId?"2130":treasuryAccountId?treasuryLedgerAccount(treasuryAccountId):"1101",credit:"1130",cents});
  });
}
