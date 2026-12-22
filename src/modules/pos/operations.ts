import {readCommercialItems,snapshotPrice} from "@/modules/commercial/domain";
import {COST_READ} from "@/modules/identity/module-access";
import {cashExpected} from "./cash-balance";
import {treasuryBankDestination, paymentLedgerAccount, lockTreasuryAccount, postTreasuryEntry, treasuryBalance, treasuryLedgerAccount} from "./treasury";
import {assertMinimumSale,minimumSalePrice,reviewedMinimum} from "./price-floor";
import type { PrismaClient, Prisma } from "@/generated/client-commercial/client";
import { randomUUID } from "node:crypto";
import { assertAccess, CASH_OPENING_PERMISSION, type Principal } from "@/modules/identity/policy";
import { PosError, units, amount, averageCost, extendedCost, saleSchema, receiptSchema, saleRevenue, supplierPaymentSchema, supplierBatchSchema, money } from "./domain";
import {paymentPlan} from "./payments";
import {priceLine,productPricingSchema} from "./pricing";
import {pricingContext,validateApproval} from "./approvals";
type Tx = Prisma.TransactionClient;

async function allowed(db: Pick<PrismaClient,"moduleSetting">, actor: Principal, permission: string, module: string, locationId?: string) {
  assertAccess(actor, permission, { locationId, moduleEnabled: (await db.moduleSetting.findUnique({ where: { key: module } }))?.enabled ?? false });
}
async function journal(tx: Tx, actor: Principal, sourceKey: string, description: string, lines: { account: string; debit: number; credit: number }[]) {
  if (lines.reduce((s, l) => s + l.debit - l.credit, 0) !== 0) throw new PosError("Asiento descuadrado.");
  await tx.journalEntry.create({ data: { sourceKey, description, createdById: actor.id, lines: { create: lines.map(l => ({ account: l.account, debit: amount(l.debit), credit: amount(l.credit) })) } } });
}
async function balanceLock(tx: Tx, productId: string, locationId: string) {
  await tx.stockBalance.upsert({ where: { productId_locationId: { productId, locationId } }, create: { productId, locationId }, update: {} });
  await tx.$queryRaw`SELECT "productId" FROM "StockBalance" WHERE "productId"=${productId} AND "locationId"=${locationId} FOR UPDATE`;
  return tx.stockBalance.findUniqueOrThrow({ where: { productId_locationId: { productId, locationId } } });
}
async function keyLock(tx: Tx, key: string) { await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key},0))::text`; }
async function lockAvailableRegister(tx: Tx, actor: Principal, registerId: string, permission: string) {
  await tx.$queryRaw`SELECT "id" FROM "CashRegister" WHERE "id"=${registerId} FOR UPDATE`;
  const register = await tx.cashRegister.findUnique({ where: { id: registerId } });
  if (!register?.active) throw new PosError("Caja no disponible.");
  await allowed(tx, actor, permission, "sales", register.locationId);
  const location = await tx.location.findFirst({ where: { id: register.locationId, active: true } });
  if (!location || location.branchId !== register.branchId) throw new PosError("La caja necesita una ubicación activa de su sucursal.");
  return register;
}

async function ensureNoOpenSession(tx: Tx, registerId: string, cashierId: string) {
  if (await tx.cashSession.findFirst({ where: { closedAt: null, OR: [{ registerId }, { openedById: cashierId }] } })) {
    throw new PosError("La caja o el cajero ya tiene una sesión abierta.");
  }
}

async function openingFunds(tx:Tx, registerId:string, opening:string, accountId?:string) {
  const previous=await tx.cashSession.findFirst({
    where:{registerId,closedAt:{not:null}}, orderBy:[{closedAt:"desc"},{id:"desc"}],select:{retainedAmount:true},
  });
  const retained=units(previous?.retainedAmount??0);
  const cents=opening===""?retained:units(opening);
  if(cents<retained)throw new PosError("El fondo es menor que el efectivo dejado en el cierre anterior.");
  const topUp=cents-retained;
  if(topUp>0&&!accountId)throw new PosError("Selecciona el origen del dinero adicional para el fondo.");
  return {openingAmount:amount(cents),retained,topUp};
}

export async function prepareCashOpening(db: PrismaClient, actor: Principal, cashierId: string, registerId: string, opening: string, accountId?:string) {
  return db.$transaction(async tx => {
    await keyLock(tx, `cash-user:${cashierId}`);
    const register = await lockAvailableRegister(tx, actor, registerId, CASH_OPENING_PERMISSION);
    const cashier = await tx.user.findFirst({
      where: {
        id: cashierId, active: true,
        roles: { some: { role: { key: "CASHIER" } } },
        locations: { some: { locationId: register.locationId } },
      },
    });
    if (!cashier) throw new PosError("El cajero debe estar activo y tener acceso a la ubicación de esa caja.");
    const previous = await tx.cashOpening.findUnique({ where: { cashierId }, include: { register: true } });
    if (previous) assertAccess(actor, CASH_OPENING_PERMISSION, { locationId: previous.register.locationId });
    await ensureNoOpenSession(tx, registerId, cashierId);
    const {openingAmount,topUp}=await openingFunds(tx,registerId,opening,accountId);
    const treasuryAccountId=topUp>0?accountId:null;
    if(treasuryAccountId){
      const account=await lockTreasuryAccount(tx,treasuryAccountId);
      if(!["BANK","VAULT"].includes(account.kind))throw new PosError("Selecciona una bóveda o cuenta bancaria.");
      if(await treasuryBalance(tx,account.id)<topUp)throw new PosError("La cuenta de origen no tiene saldo suficiente para el fondo.");
    }
    const reservation = await tx.cashOpening.findUnique({ where: { registerId } });
    if (reservation && reservation.cashierId !== cashierId) throw new PosError("Esa caja ya está preparada para otro cajero.");
    const revision = randomUUID();
    const prepared = await tx.cashOpening.upsert({
      where: { cashierId },
      create: { cashierId, registerId, openingAmount, revision,treasuryAccountId },
      update: { registerId, openingAmount, revision, reportedAmount: null,treasuryAccountId },
    });
    await tx.auditEvent.create({
      data: {
        actorId: actor.id, action: "cash.prepare", entity: "CashOpening", entityId: prepared.id,
        metadata: { cashierId, registerId, openingAmount, previousAmount: previous?.openingAmount.toFixed(2) ?? null },
      },
    });
    return prepared;
  });
}

export async function cancelCashOpening(db: PrismaClient, actor: Principal, cashierId: string, revision: string) {
  await db.$transaction(async tx => {
    await keyLock(tx, `cash-user:${cashierId}`);
    const prepared = await tx.cashOpening.findUnique({ where: { cashierId }, include: { register: true } });
    if (!prepared || prepared.revision !== revision) throw new PosError("La preparación cambió. Actualiza la pantalla.");
    await allowed(tx, actor, CASH_OPENING_PERMISSION, "sales", prepared.register.locationId);
    await tx.cashOpening.delete({ where: { id: prepared.id } });
    await tx.auditEvent.create({ data: { actorId: actor.id, action: "cash.prepare.cancel", entity: "CashOpening", entityId: prepared.id } });
  });
}

export async function openCash(db: PrismaClient, actor: Principal, registerId: string, opening: string, accountId?:string) {
  return db.$transaction(async tx => {
    await keyLock(tx, `cash-user:${actor.id}`);
    await lockAvailableRegister(tx, actor, registerId, CASH_OPENING_PERMISSION);
    if (await tx.cashOpening.findFirst({ where: { OR: [{ registerId }, { cashierId: actor.id }] } })) {
      throw new PosError("Hay una apertura preparada. Confírmala o retírala antes de abrir otra caja.");
    }
    return createCashSession(tx, actor, registerId, opening,undefined,accountId);
  });
}

async function createCashSession(tx: Tx, actor: Principal, registerId: string, opening:string, preparationId?: string, accountId?:string) {
  await ensureNoOpenSession(tx, registerId, actor.id);
  const {openingAmount,retained,topUp}=await openingFunds(tx,registerId,opening,accountId);
  const session = await tx.cashSession.create({ data: { registerId, openedById: actor.id, openingAmount } });
  if(topUp>0&&accountId){
    const account=await lockTreasuryAccount(tx,accountId);
    if(!["BANK","VAULT"].includes(account.kind))throw new PosError("Selecciona una bóveda o cuenta bancaria.");
    if(await treasuryBalance(tx,account.id)<topUp)throw new PosError("La cuenta de origen no tiene saldo suficiente para el fondo.");
    await postTreasuryEntry(tx,actor,{key:`cash-open:${session.id}`,description:`Fondo de apertura desde ${account.name}`,
      debit:"1101",credit:treasuryLedgerAccount(account.id),cents:topUp});
  }
  await tx.auditEvent.create({
    data: {
      actorId: actor.id, action: "cash.open", entity: "CashSession", entityId: session.id,
      metadata: {preparationId:preparationId??null,retained:amount(retained),topUp:amount(topUp),accountId:topUp>0?accountId??null:null},
    },
  });
  return session;
}

export async function confirmCashOpening(db: PrismaClient, actor: Principal, revision: string, counted: string) {
  const reportedAmount = amount(units(counted));
  return db.$transaction(async tx => {
    await keyLock(tx, `cash-user:${actor.id}`);
    const prepared = await tx.cashOpening.findUnique({ where: { cashierId: actor.id } });
    if (!prepared || prepared.revision !== revision) throw new PosError("La preparación cambió. Revisa la caja y el monto actualizados.");
    await lockAvailableRegister(tx, actor, prepared.registerId, "sales.use");
    if (prepared.reportedAmount !== null) throw new PosError("La diferencia está pendiente de revisión por un encargado.");
    const openingAmount = prepared.openingAmount.toFixed(2);
    if (openingAmount !== reportedAmount) {
      await tx.cashOpening.update({ where: { id: prepared.id }, data: { reportedAmount } });
      await tx.auditEvent.create({
        data: {
          actorId: actor.id, action: "cash.prepare.discrepancy", entity: "CashOpening", entityId: prepared.id,
          metadata: { openingAmount, reportedAmount },
        },
      });
      return false;
    }
    await createCashSession(tx, actor, prepared.registerId, openingAmount, prepared.id,prepared.treasuryAccountId??undefined);
    await tx.cashOpening.delete({ where: { id: prepared.id } });
    return true;
  });
}
export async function closeCash(db: PrismaClient, actor: Principal, sessionId: string, counted: string, disposition: {
  retained:string; destination:string; reference:string; note:string; bankId:string; responsible:string;
}) {
  const countedValue = units(counted);
  const retained=units(disposition.retained);
  const withdrawn=countedValue-retained;
  if(retained<0||withdrawn<0)throw new PosError("El fondo que dejas debe estar entre cero y el efectivo contado.");
  const session = await db.cashSession.findUnique({ where: { id: sessionId }, include: { register: true } });
  if (!session || session.openedById !== actor.id) throw new PosError("Solo el cajero que abrió la caja puede cerrarla.");
  await allowed(db, actor, "sales.use", "sales", session.register.locationId);
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "CashSession" WHERE "id"=${sessionId} FOR UPDATE`;
    const current = await tx.cashSession.findUniqueOrThrow({ where: { id: sessionId } });
    if (current.closedAt) throw new PosError("La caja ya está cerrada.");
    const expected = await cashExpected(tx,sessionId);
    const difference=countedValue-expected;
    if(difference!==0&&disposition.note.length<5)throw new PosError("Explica la diferencia entre el efectivo contado y el esperado.");
    let destinationId:string|undefined;
    if(withdrawn>0){
      if(!disposition.destination)throw new PosError("Indica a dónde se traslada el efectivo retirado.");
      const destination=await lockTreasuryAccount(tx,disposition.destination);
      if(destination.kind==="PETTY")throw new PosError("Elige bóveda, depósito pendiente o banco.");
      if(destination.kind==="BANK"&&disposition.reference.length<3)throw new PosError("Indica la referencia del depósito confirmado.");
      if(destination.kind==="IN_TRANSIT"){
        const bank=await tx.treasuryAccount.findFirst({where:{id:disposition.bankId,active:true,kind:"BANK"}});
        if(!bank||!disposition.responsible)throw new PosError("Indica el banco de destino y el responsable del depósito.");
        await tx.cashBankDeposit.create({data:{sessionId,transitId:destination.id,bankId:bank.id,amount:amount(withdrawn),responsible:disposition.responsible}});
      }else if(destination.kind==="BANK"){
        if(await tx.cashBankDeposit.findUnique({where:{bankId_reference:{bankId:destination.id,reference:disposition.reference}}})){
          throw new PosError("Esa referencia bancaria ya está registrada.");
        }
        await tx.cashBankDeposit.create({data:{sessionId,bankId:destination.id,amount:amount(withdrawn),
          responsible:disposition.responsible||actor.id,reference:disposition.reference,confirmedAt:new Date(),confirmedById:actor.id}});
      }
      destinationId=destination.id;
      await postTreasuryEntry(tx,actor,{
        key:`cash-close:${sessionId}`,description:`Retiro de cierre · ${session.register.name} · ${destination.name}${disposition.reference?` · ${disposition.reference}`:""}`,
        debit:treasuryLedgerAccount(destination.id),credit:"1101",cents:withdrawn,
      });
    }
    if(difference!==0)await postTreasuryEntry(tx,actor,{
      key:`cash-count:${sessionId}`,description:`Diferencia de arqueo · ${session.register.name} · ${disposition.note}`,
      debit:difference>0?"1101":"5190",credit:difference>0?"5190":"1101",cents:Math.abs(difference),
    });
    await tx.cashSession.update({ where: { id: sessionId }, data: { closedAt: new Date(), closedById: actor.id, countedAmount: amount(countedValue), expectedAmount: amount(expected), difference: amount(difference),retainedAmount:amount(retained),closingTreasuryAccountId:destinationId } });
    await tx.auditEvent.create({ data: { actorId: actor.id, action: "cash.close", entity: "CashSession", entityId: sessionId,metadata:{retained:amount(retained),withdrawn:amount(withdrawn),destinationId:destinationId??null,reference:disposition.reference,note:disposition.note} } });
  });
}
export async function confirmSale(db: PrismaClient, actor: Principal, input: unknown) {
  const data = saleSchema.parse(input);
  if(data.correctionOfId)throw new PosError("Utiliza la opción Corregir de la factura original.");
  const session = await db.cashSession.findUnique({ where: { id: data.sessionId }, include: { register: true } });
  if (!session || session.openedById !== actor.id) throw new PosError("Abre tu caja antes de vender.");
  await allowed(db, actor, "sales.use", "sales", session.register.locationId);
  return db.$transaction(tx=>confirmSaleTransaction(tx,actor,data,session),{timeout:30000});
}
export async function confirmSaleTransaction(tx:Tx,actor:Principal,data:ReturnType<typeof saleSchema.parse>,session:{id:string;registerId:string},correctionOfId?:string,commercial?:{documentId:string;prepaid:boolean;creditDueDate?:Date},creditCorrection?:{dueDate:Date;carried:number}){
    await tx.$queryRaw`SELECT "id" FROM "CashSession" WHERE "id"=${session.id} FOR UPDATE`;
    await keyLock(tx, `sale:${data.key}`);
    const previous = await tx.posSale.findUnique({ where: { key: data.key } });
    if (previous) { if (previous.createdById !== actor.id || previous.sessionId !== data.sessionId || (previous.correctionOfId??null)!==(correctionOfId??null)) throw new PosError("Referencia de venta no válida."); return previous; }

    const current = await tx.cashSession.findUniqueOrThrow({ where: { id: session.id } });
    if (current.closedAt) throw new PosError("La caja está cerrada. Abre una sesión nueva.");
    const register = await tx.cashRegister.findUniqueOrThrow({ where: { id: session.registerId } });
    const location = await tx.location.findFirst({ where: { id: register.locationId, active: true } });
    await allowed(tx,actor,"sales.use","sales",register.locationId);
    if (!register.active || !location || location.branchId !== register.branchId) throw new PosError("Caja o ubicación no disponible.");
    if(units(data.discount)!==0)throw new PosError("Aplica el descuento por producto dentro de su máximo aprobado; el descuento global ya no está habilitado.");
    const context=await pricingContext(tx,data);
    const approved=await validateApproval(tx,actor,data.approvalId,context.fingerprint,register.locationId);
    const commercialDocument=commercial?await tx.commercialDocument.findUniqueOrThrow({where:{id:commercial.documentId}}):null;
    if(commercial&&(data.shippingAmount!==undefined||data.repairAmount!==undefined))throw new PosError("Registra los servicios en una venta directa.");
    const commercialItems=commercialDocument?readCommercialItems(commercialDocument.items):[];
    if(commercialDocument&&(commercialDocument.status!=="OPEN"||commercialDocument.locationId!==register.locationId||commercialItems.length!==data.items.length||(commercialDocument.kind==="LAYAWAY")!==commercial!.prepaid))throw new PosError("Documento comercial no válido para esta venta.");
    const items = [],discountOverrides:{productId:string;configuredLimit:string;discount:string;authority:string}[]=[];
    // Stable lock order prevents deadlocks across registers selling the same products.
    for (const line of [...data.items].sort((a,b) => a.productId.localeCompare(b.productId))) {
      await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id"=${line.productId} FOR SHARE`;
      const product = await tx.product.findUnique({ where: { id: line.productId } });
      if (!product?.active || product.currency !== "DOP") throw new PosError("Producto inactivo o moneda no compatible.");
      const balance = await balanceLock(tx, product.id, register.locationId);
      if (balance.onHand - balance.reserved < line.quantity) throw new PosError(`Existencias insuficientes: ${product.sku}.`);
      if (balance.averageCost === null) throw new PosError(`Define el costo inicial de ${product.sku} antes de vender.`);
      const committed=commercialItems.find(i=>i.productId===product.id);if(commercialDocument&&(!committed||committed.quantity!==line.quantity))throw new PosError("La venta debe coincidir con el documento comercial.");
      if(commercialDocument&&line.complimentary)throw new PosError("Registra la bonificación en una venta directa.");
      const priced=committed?snapshotPrice(committed):priceLine(product,line,{wholesaleCustomer:context.customer?.wholesale??false,wholesaleOverride:!!approved||actor.permissions.includes("sales.wholesale.override"),manualAllowed:actor.permissions.includes("sales.price.manual"),discountAllowed:true,discountOverride:true,allowComplimentary:true});
      if(priced.discount>0)discountOverrides.push({productId:product.id,configuredLimit:amount(priced.configuredDiscountLimit),discount:amount(priced.discount),authority:approved?"SUPERVISOR_APPROVAL":"PRICE_FLOOR"});
      const label=`${product.sku} · ${product.name}`;
      const approvedCost=approved?.items.find(item=>item.productId===product.id)?.approvedCost;
      if(line.complimentary&&(!approved?.items.some(item=>item.productId===product.id&&item.complimentary)||approvedCost!==balance.averageCost.toFixed(4))){
        throw new PosError("Se requiere una autorización de administración para regalar este producto.");
      }
      const minimum=committed
        ?assertMinimumSale(priced.total,line.quantity,balance.averageCost,context.company.minimumMarkupPercent,product.minMarkupPercent,label,actor.permissions.includes(COST_READ))
        :line.complimentary?minimumSalePrice(balance.averageCost,context.company.minimumMarkupPercent,product.minMarkupPercent)
        :reviewedMinimum(priced.total,line.quantity,balance.averageCost,context.company.minimumMarkupPercent,product.minMarkupPercent,label,approvedCost,actor.permissions.includes(COST_READ));
      const price = units(priced.unitPrice), cost = units(balance.averageCost, 4);
      items.push({minimumUnitPrice:minimum.price,minimumMarkupPercent:minimum.markup,minimumExceptionApprovalId:approved&&(line.complimentary||priced.total<minimum.cents*line.quantity)?data.approvalId:undefined,discountType:priced.discountType,discountUnitAmount:priced.discountUnitAmount,priceMode:priced.priceMode,discountPercent:priced.discountPercent,lineDiscount:amount(priced.discount), productId: product.id, sku: product.sku, name: product.name, quantity: line.quantity, unitPrice: amount(price), unitCost: amount(cost,4), lineTotal: amount(priced.total), costTotal: amount(extendedCost(cost,balance.onHand)-extendedCost(cost,balance.onHand-line.quantity)) });
    }
    const services={shippingAmount:data.shippingAmount??null,repairAmount:data.repairAmount??null};
    const subtotal = items.reduce((n,i) => n + units(i.unitPrice)*i.quantity,0) + units(services.shippingAmount??0) + units(services.repairAmount??0);
    const discount = items.reduce((n,i)=>n+units(i.lineDiscount),0), total = subtotal - discount;
    const costTotal = items.reduce((n,i) => n + units(i.costTotal),0);
    if (total <= 0 || discount > subtotal) throw new PosError("El descuento debe dejar un total mayor que cero.");
    const paymentInputs=data.payments??[{method:data.paymentMethod as "CASH"|"CARD"|"TRANSFER",amount:data.paymentMethod==="CASH"?data.tendered:amount(total)}];
    if(data.paymentMethod==="MIXED"&&!data.payments)throw new PosError("Agrega los pagos del cobro mixto.");
    const creditDueDate=creditCorrection?.dueDate??commercial?.creditDueDate;
    const creditCarriedAmount=Math.min(creditCorrection?.carried??0,total);
    if(creditDueDate&&(!context.customer||commercial?.prepaid))throw new PosError("La factura a crédito requiere un cliente registrado.");
    const plan:ReturnType<typeof paymentPlan>=creditDueDate?{paymentMethod:"CREDIT",tendered:0,change:0,rows:[]}:paymentPlan(total,paymentInputs),paymentRows=[];
    if(commercial?.prepaid){const previousPayments=await tx.layawayPayment.findMany({where:{documentId:commercial.documentId},orderBy:{number:"asc"}});if(previousPayments.reduce((n,p)=>n+units(p.amount),0)!==total)throw new PosError("El apartado debe estar totalmente pagado.");const grouped=new Map<string,{method:string;bankId:string|null;bankName:string|null;reference:string;amount:string;tendered:string;fromLayaway:boolean;treasuryAccountId:string|null}>();for(const payment of previousPayments){const key=payment.method+":"+(payment.bankId??"")+":"+(payment.treasuryAccountId??"");const previous=grouped.get(key),value=units(previous?.amount??0)+units(payment.amount);grouped.set(key,{method:payment.method,bankId:payment.bankId,bankName:payment.bankName,reference:"Anticipos de apartado #"+commercialDocument!.number,amount:amount(value),tendered:amount(value),fromLayaway:true,treasuryAccountId:payment.treasuryAccountId});}paymentRows.push(...grouped.values());plan.paymentMethod=paymentRows.length>1?"MIXED":paymentRows[0].method;plan.tendered=total;plan.change=0;
    }else for(const p of plan.rows){
      const destination=p.method==="TRANSFER"?await treasuryBankDestination(tx,p.bankId!):{bankName:null,treasuryAccountId:null};
      paymentRows.push({...p,bankId:null,...destination,fromLayaway:false});
    }
    const tendered=plan.tendered;
    const sale = await tx.posSale.create({ data: { commercialDocumentId:commercial?.documentId,correctionOfId, key: data.key, sessionId: session.id, createdById: actor.id, customerId:context.customer?.id,approvalId:approved?data.approvalId:undefined,customerName: context.customer?.name || data.customerName || "Consumidor", subtotal: amount(subtotal), discount: amount(discount), total: amount(total), costTotal: amount(costTotal), ...services, creditDueDate,creditCarriedAmount:amount(creditCarriedAmount),paymentMethod:plan.paymentMethod, tendered: amount(tendered), change: amount(plan.change),payments:{create:paymentRows}, items: { create: items } } });
    if(items.length)await tx.inventoryDocument.create({ data: { idempotencyKey: `sale:${sale.id}`, type: "SALE", status: "POSTED", createdById: actor.id, reason: `Venta interna #${sale.number}`, reference: sale.id, postedAt: new Date(), movements: { create: items.map(i => ({ productId: i.productId, locationId: register.locationId, quantity: -i.quantity })) } } });
    for (const i of items) await tx.stockBalance.update({ where: { productId_locationId: { productId: i.productId, locationId: register.locationId } }, data: { onHand: { decrement: i.quantity } } });
    await journal(tx,actor,`sale:${sale.id}`,`Venta interna #${sale.number}`, [
      ...(creditDueDate?[{account:"1130",debit:total,credit:0}]:commercial?.prepaid?[{account:"2301",debit:total,credit:0}]:paymentRows.map(p=>({account:paymentLedgerAccount(p),debit:units(p.amount),credit:0}))),
      ...saleRevenue(total,services).map(({account,cents})=>({account,debit:0,credit:cents})),
      ...(items.length?[{account:"5101",debit:costTotal,credit:0},{account:"1201",debit:0,credit:costTotal}]:[]),
    ]);
    if(approved)await tx.priceApproval.update({where:{id:data.approvalId!},data:{usedAt:new Date()}});
    await tx.priceApproval.updateMany({where:{saleKey:data.key,requestedById:actor.id,usedAt:null,status:{in:["PENDING","APPROVED","ADJUSTED"]}},data:{status:"SUPERSEDED"}});
    await tx.auditEvent.create({ data: { actorId: actor.id, action: "sale.confirm", entity: "PosSale", entityId: sale.id, metadata:{commercialDocumentId:commercial?.documentId??null,manualDiscounts:discountOverrides,customerId:context.customer?.id??null,approvalId:approved?data.approvalId:null,wholesaleException:!context.customer?.wholesale&&data.items.some(i=>i.priceMode==="WHOLESALE"),manualPrices:data.items.filter(i=>i.manualPrice).map(i=>({productId:i.productId,price:i.manualPrice}))} } });
    return sale;
}
async function supplierPaymentSource(tx: Tx, actor: Principal, locationId: string, method: string, accountId?:string) {
  if (accountId) {
    const account=await lockTreasuryAccount(tx,accountId);
    const eligible=method==="CASH"?["VAULT","PETTY"]:["BANK"];
    if(!eligible.includes(account.kind)) throw new PosError("Elige una cuenta compatible con el medio de pago.");
    return {sessionId:null,treasuryAccountId:account.id};
  }
  if (method !== "CASH") throw new PosError("Selecciona la cuenta bancaria de origen.");
  const [session] = await tx.$queryRaw<{id:string}[]>`
    SELECT s.id FROM "CashSession" s JOIN "CashRegister" r ON r.id = s."registerId"
    WHERE s."openedById" = ${actor.id} AND s."closedAt" IS NULL
      AND r.active AND r."locationId" = ${locationId}
    FOR UPDATE OF s
  `;
  if (!session) throw new PosError("Abre tu caja en el almacén de la entrada para pagar en efectivo.");
  return {sessionId:session.id,treasuryAccountId:null};
}

async function postSupplierPayment(tx: Tx, actor: Principal, receipt: {id:string;number:number}, payment: {
  key:string; method:string; reference:string; cents:number; sessionId:string|null; treasuryAccountId:string|null;
}) {
  if (payment.cents <= 0) throw new PosError("El pago debe ser mayor que cero.");
  if (payment.method !== "CASH" && !payment.reference) throw new PosError("Indica la referencia del pago.");
  if (payment.sessionId && await cashExpected(tx,payment.sessionId) < payment.cents) {
    throw new PosError("El efectivo disponible en caja es insuficiente para este pago.");
  }
  if(payment.treasuryAccountId){
    const account=await tx.treasuryAccount.findUniqueOrThrow({where:{id:payment.treasuryAccountId},select:{pettyLimit:true,name:true}});
    const available=await treasuryBalance(tx,payment.treasuryAccountId);
    if(available<payment.cents)throw new PosError(`${account.name} tiene ${money(amount(available))} disponibles y el pago requiere ${money(amount(payment.cents))}.`);
    const {pettyLimit}=account;
    if(pettyLimit!==null&&payment.cents>units(pettyLimit))throw new PosError("El pago supera el límite por operación de esta caja chica.");
  }
  const row = await tx.supplierPayment.create({data:{
    key:payment.key, receiptId:receipt.id, method:payment.method, amount:amount(payment.cents),
    reference:payment.reference, sessionId:payment.sessionId, treasuryAccountId:payment.treasuryAccountId, createdById:actor.id,
  }});
  await journal(tx,actor,`supplier-payment:${row.id}`,`Pago de entrada #${receipt.number}`,[
    {account:"2101",debit:payment.cents,credit:0},
    {account:payment.treasuryAccountId?treasuryLedgerAccount(payment.treasuryAccountId):"1101",debit:0,credit:payment.cents},
  ]);
  await tx.auditEvent.create({data:{actorId:actor.id,action:"inventory.receipt.pay",entity:"SupplierPayment",entityId:row.id}});
}

type SupplierPart=ReturnType<typeof supplierBatchSchema.parse>["paymentParts"][number];

async function prepareSupplierParts(tx:Tx,actor:Principal,locationId:string,key:string,input:SupplierPart[]){
  const rows=input.map((part,index)=>({...part,cents:units(part.amount),key:`${key}:part:${index+1}`}));
  rows.sort((a,b)=>(a.treasuryAccountId??"").localeCompare(b.treasuryAccountId??""));
  const prepared=[];
  for(const row of rows){
    const source=await supplierPaymentSource(tx,actor,locationId,row.method,row.treasuryAccountId);
    if(source.sessionId&&row.reference.length<5)throw new PosError("Indica el motivo para pagar desde la caja de venta.");
    if(row.cents<=0)throw new PosError("Cada importe debe ser mayor que cero.");
    prepared.push({...row,...source});
  }
  return prepared;
}

export async function payGoodsReceiptBatch(db:PrismaClient,actor:Principal,input:unknown){
  const data=supplierBatchSchema.parse(input);
  await db.$transaction(async tx=>{
    await keyLock(tx,`supplier-payment:${data.key}`);
    await tx.$queryRaw`SELECT id FROM "GoodsReceipt" WHERE id=${data.receiptId} FOR UPDATE`;
    const receipt=await tx.goodsReceipt.findUnique({where:{id:data.receiptId}});
    if(!receipt)throw new PosError("Entrada no encontrada.");
    await allowed(tx,actor,"inventory.manage","inventory",receipt.locationId);
    await allowed(tx,actor,"accounting.read","accounting",receipt.locationId);
    const existing=await tx.supplierPayment.findMany({where:{key:{startsWith:`${data.key}:part:`}}});
    if(existing.length){
      if(existing.length!==data.paymentParts.length||data.paymentParts.some((part,index)=>!existing.some(row=>
        row.key===`${data.key}:part:${index+1}`&&row.receiptId===receipt.id&&row.createdById===actor.id&&
        row.method===part.method&&row.treasuryAccountId===(part.treasuryAccountId??null)&&row.reference===part.reference&&units(row.amount)===units(part.amount)
      )))throw new PosError("Referencia de pago no válida.");
      return;
    }
    const paid=await tx.supplierPayment.aggregate({where:{receiptId:receipt.id},_sum:{amount:true}});
    if(data.paymentParts.reduce((sum,part)=>sum+units(part.amount),0)>units(receipt.total)-units(paid._sum.amount??0)){
      throw new PosError("Los pagos superan el saldo pendiente de la entrada.");
    }
    const parts=await prepareSupplierParts(tx,actor,receipt.locationId,data.key,data.paymentParts);
    for(const part of parts)await postSupplierPayment(tx,actor,receipt,part);
  });
}

export async function payGoodsReceipt(db: PrismaClient, actor: Principal, input: unknown) {
  const payment=supplierPaymentSchema.parse(input);
  return db.$transaction(async tx=>{
    await keyLock(tx,`supplier-payment:${payment.key}`);
    await tx.$queryRaw`SELECT id FROM "GoodsReceipt" WHERE id=${payment.receiptId} FOR UPDATE`;
    const receipt=await tx.goodsReceipt.findUnique({where:{id:payment.receiptId}});
    if (!receipt) throw new PosError("Entrada no encontrada.");
    await allowed(tx,actor,"inventory.manage","inventory",receipt.locationId);
    await allowed(tx,actor,"accounting.read","accounting",receipt.locationId);
    const cents=units(payment.amount);
    const existing=await tx.supplierPayment.findUnique({where:{key:payment.key}});
    if (existing) {
      if(existing.receiptId!==receipt.id || existing.createdById!==actor.id || existing.method!==payment.method ||
        existing.reference!==(payment.treasuryAccountId?payment.reference:payment.cashExceptionReason) ||
        existing.treasuryAccountId!==(payment.treasuryAccountId??null) || units(existing.amount)!==cents) throw new PosError("Referencia de pago no válida.");
      return;
    }
    const paid=await tx.supplierPayment.aggregate({where:{receiptId:receipt.id},_sum:{amount:true}});
    if(cents>units(receipt.total)-units(paid._sum.amount??0))throw new PosError("El pago supera el saldo pendiente de la entrada.");
    const source=await supplierPaymentSource(tx,actor,receipt.locationId,payment.method,payment.treasuryAccountId);
    if(source.sessionId&&payment.cashExceptionReason.length<5)throw new PosError("Indica el motivo para pagar desde la caja de venta.");
    await postSupplierPayment(tx,actor,receipt,{...payment,...source,cents,reference:source.sessionId?payment.cashExceptionReason:payment.reference});
  });
}

export async function receiveGoods(db: PrismaClient, actor: Principal, input: unknown) {
  const data = receiptSchema.parse(input);
  await allowed(db,actor,"inventory.manage","inventory",data.locationId);
  return db.$transaction(async tx => {
    await keyLock(tx,`receipt:${data.key}`);
    const previous = await tx.goodsReceipt.findUnique({ where: { key: data.key } });
    if (previous) { if(previous.createdById !== actor.id || previous.locationId !== data.locationId) throw new PosError("Referencia de entrada no válida."); return previous; }
    await tx.location.findFirstOrThrow({ where: { id: data.locationId, active: true } });
    const duplicate = await tx.goodsReceipt.findFirst({ where: { locationId: data.locationId, supplier: { equals: data.supplier, mode: "insensitive" }, reference: { equals: data.reference, mode: "insensitive" } } });
    if (duplicate) throw new PosError("Ya existe una entrada de ese proveedor con la misma referencia en esta ubicación.");
    const method=data.paymentTerms==="IMMEDIATE"?data.supplierMethod:undefined;
    const mixed=data.paymentParts;
    if(data.paymentTerms==="IMMEDIATE"||mixed){
      await allowed(tx,actor,"accounting.read","accounting",data.locationId);
      if(data.paymentTerms==="IMMEDIATE"&&!method&&!mixed)throw new PosError("Selecciona el medio de pago de la compra de contado.");
    }
    const source=method?await supplierPaymentSource(tx,actor,data.locationId,method,data.treasuryAccountId):null;
    if(source?.sessionId&&data.supplierReference.length<5)throw new PosError("Indica el motivo para pagar desde la caja de venta.");
    const parts=mixed?await prepareSupplierParts(tx,actor,data.locationId,data.key,mixed):[];
    const items = [];
    let inventoryDelta = 0;
    for (const line of [...data.items].sort((a,b)=>a.productId.localeCompare(b.productId))) {
      if(line.pricing){assertAccess(actor,actor.permissions.includes("catalog.manage")?"catalog.manage":"pricing.manage",{moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"catalog"}}))?.enabled??false});const pricing=productPricingSchema.parse(line.pricing);await tx.product.update({where:{id:line.productId},data:pricing});await tx.auditEvent.create({data:{actorId:actor.id,action:"pricing.receipt.update",entity:"Product",entityId:line.productId,metadata:pricing}});}
      const product = await tx.product.findFirst({ where: { id: line.productId, active: true } });
      if (!product || product.currency !== "DOP") throw new PosError("Producto no disponible o moneda incompatible.");
      if (line.cost === undefined || line.cost === "") throw new PosError("Indica el costo de cada producto.");
      const cost = units(line.cost,4), balance = await balanceLock(tx,product.id,data.locationId);
      if (balance.onHand > 0 && balance.averageCost === null) throw new PosError(`Define primero el costo inicial de ${product.sku}.`);
      const oldCost = units(balance.averageCost ?? "0",4);
      const average = averageCost(balance.onHand,oldCost,line.quantity,cost);
      inventoryDelta += extendedCost(average,balance.onHand+line.quantity)-extendedCost(oldCost,balance.onHand);
      await tx.stockBalance.update({ where: { productId_locationId: { productId: product.id, locationId: data.locationId } }, data: { onHand: { increment: line.quantity }, averageCost: amount(average,4) } });
      items.push({ productId: product.id, sku: product.sku, name: product.name, quantity: line.quantity, unitCost: amount(cost,4), total: amount(extendedCost(cost,line.quantity)) });
    }
    const total = items.reduce((n,i)=>n+units(i.total),0);
    const paidNow=parts.reduce((sum,part)=>sum+part.cents,0);
    if(paidNow>total)throw new PosError("Los pagos superan el total de la entrada.");
    if(parts.length&&data.paymentTerms==="IMMEDIATE"&&paidNow!==total)throw new PosError("El pago de contado debe cubrir el total. Ajusta los importes o guarda la entrada pendiente de pago.");
    const receipt = await tx.goodsReceipt.create({ data: { key: data.key, supplier: data.supplier, supplierId:data.supplierId, reference: data.reference, locationId: data.locationId, createdById: actor.id, total: amount(total), paymentTerms:data.paymentTerms, dueDate:!method&&data.dueDate?new Date(data.dueDate):null, items: { create: items } } });
    await tx.inventoryDocument.create({ data: { idempotencyKey: `receipt:${receipt.id}`, type: "PURCHASE", status: "POSTED", createdById: actor.id, reason: `Entrada #${receipt.number}: ${data.supplier}`, reference: receipt.id, postedAt: new Date(), movements: { create: items.map(i=>({ productId:i.productId, locationId:data.locationId, quantity:i.quantity })) } } });
    await journal(tx,actor,`receipt:${receipt.id}`,`Entrada #${receipt.number} · ${data.reference}`, [{account:"1201",debit:Math.max(0,inventoryDelta),credit:Math.max(0,-inventoryDelta)},{account:"2101",debit:0,credit:total},{account:"5102",debit:Math.max(0,total-inventoryDelta),credit:Math.max(0,inventoryDelta-total)}]);
    await tx.auditEvent.create({ data: { actorId:actor.id,action:"inventory.receipt",entity:"GoodsReceipt",entityId:receipt.id } });
    if(method&&source)await postSupplierPayment(tx,actor,receipt,{key:data.key,method,reference:data.supplierReference,cents:total,...source});
    for(const part of parts)await postSupplierPayment(tx,actor,receipt,part);
    return receipt;
  }, {timeout:30000});
}
export async function initializeCost(db: PrismaClient,actor: Principal,productId: string,locationId: string,costValue: string) {
  await allowed(db,actor,"inventory.manage","inventory",locationId);
  const cost=units(costValue,4);
  return db.$transaction(async tx=>{
    const balance=await balanceLock(tx,productId,locationId);
    if(balance.averageCost !== null || balance.onHand <= 0) throw new PosError("Solo se permite definir una vez el costo de existencias anteriores sin valorar.");
    await tx.stockBalance.update({where:{productId_locationId:{productId,locationId}},data:{averageCost:amount(cost,4)}});
    const total=extendedCost(cost,balance.onHand);
    await journal(tx,actor,`opening:${productId}:${locationId}`,"Valoración inicial de existencias anteriores",[{account:"1201",debit:total,credit:0},{account:"3101",debit:0,credit:total}]);
    await tx.auditEvent.create({data:{actorId:actor.id,action:"inventory.cost.initialize",entity:"StockBalance",entityId:`${productId}:${locationId}`}});
  });
}
