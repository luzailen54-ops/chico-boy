import {readCommercialItems,snapshotPrice} from "@/modules/commercial/domain";
import {cashExpected} from "./cash-balance";
import {assertMinimumSale,reviewedMinimum} from "./price-floor";
import type { PrismaClient, Prisma } from "@/generated/client-commercial/client";
import { randomUUID } from "node:crypto";
import { assertAccess, CASH_OPENING_PERMISSION, type Principal } from "@/modules/identity/policy";
import { PosError, units, amount, averageCost, extendedCost, saleSchema, receiptSchema, saleRevenue } from "./domain";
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

export async function prepareCashOpening(db: PrismaClient, actor: Principal, cashierId: string, registerId: string, opening: string) {
  const openingAmount = amount(units(opening));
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
    const reservation = await tx.cashOpening.findUnique({ where: { registerId } });
    if (reservation && reservation.cashierId !== cashierId) throw new PosError("Esa caja ya está preparada para otro cajero.");
    const revision = randomUUID();
    const prepared = await tx.cashOpening.upsert({
      where: { cashierId },
      create: { cashierId, registerId, openingAmount, revision },
      update: { registerId, openingAmount, revision, reportedAmount: null },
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

export async function openCash(db: PrismaClient, actor: Principal, registerId: string, opening: string) {
  const openingAmount = amount(units(opening));
  return db.$transaction(async tx => {
    await keyLock(tx, `cash-user:${actor.id}`);
    await lockAvailableRegister(tx, actor, registerId, CASH_OPENING_PERMISSION);
    if (await tx.cashOpening.findFirst({ where: { OR: [{ registerId }, { cashierId: actor.id }] } })) {
      throw new PosError("Hay una apertura preparada. Confírmala o retírala antes de abrir otra caja.");
    }
    return createCashSession(tx, actor, registerId, openingAmount);
  });
}

async function createCashSession(tx: Tx, actor: Principal, registerId: string, openingAmount: string, preparationId?: string) {
  await ensureNoOpenSession(tx, registerId, actor.id);
  const session = await tx.cashSession.create({ data: { registerId, openedById: actor.id, openingAmount } });
  await tx.auditEvent.create({
    data: {
      actorId: actor.id, action: "cash.open", entity: "CashSession", entityId: session.id,
      metadata: preparationId ? { preparationId } : undefined,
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
    await createCashSession(tx, actor, prepared.registerId, openingAmount, prepared.id);
    await tx.cashOpening.delete({ where: { id: prepared.id } });
    return true;
  });
}
export async function closeCash(db: PrismaClient, actor: Principal, sessionId: string, counted: string) {
  const countedValue = units(counted);
  const session = await db.cashSession.findUnique({ where: { id: sessionId }, include: { register: true } });
  if (!session || session.openedById !== actor.id) throw new PosError("Solo el cajero que abrió la caja puede cerrarla.");
  await allowed(db, actor, "sales.use", "sales", session.register.locationId);
  return db.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "CashSession" WHERE "id"=${sessionId} FOR UPDATE`;
    const current = await tx.cashSession.findUniqueOrThrow({ where: { id: sessionId } });
    if (current.closedAt) throw new PosError("La caja ya está cerrada.");
    const expected = await cashExpected(tx,sessionId);
    await tx.cashSession.update({ where: { id: sessionId }, data: { closedAt: new Date(), closedById: actor.id, countedAmount: amount(countedValue), expectedAmount: amount(expected), difference: amount(countedValue - expected) } });
    await tx.auditEvent.create({ data: { actorId: actor.id, action: "cash.close", entity: "CashSession", entityId: sessionId } });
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
export async function confirmSaleTransaction(tx:Tx,actor:Principal,data:ReturnType<typeof saleSchema.parse>,session:{id:string;registerId:string},correctionOfId?:string,commercial?:{documentId:string;prepaid:boolean}){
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
      const priced=committed?snapshotPrice(committed):priceLine(product,line,{wholesaleCustomer:context.customer?.wholesale??false,wholesaleOverride:!!approved||actor.permissions.includes("sales.wholesale.override"),manualAllowed:actor.permissions.includes("sales.price.manual"),discountAllowed:true,discountOverride:true});
      if(priced.discount>0)discountOverrides.push({productId:product.id,configuredLimit:amount(priced.configuredDiscountLimit),discount:amount(priced.discount),authority:approved?"SUPERVISOR_APPROVAL":"PRICE_FLOOR"});
      const label=`${product.sku} · ${product.name}`;
      const approvedCost=approved?.items.find(item=>item.productId===product.id)?.approvedCost;
      const minimum=committed
        ?assertMinimumSale(priced.total,line.quantity,balance.averageCost,context.company.minimumMarkupPercent,product.minMarkupPercent,label)
        :reviewedMinimum(priced.total,line.quantity,balance.averageCost,context.company.minimumMarkupPercent,product.minMarkupPercent,label,approvedCost);
      const price = units(priced.unitPrice), cost = units(balance.averageCost, 4);
      items.push({minimumUnitPrice:minimum.price,minimumMarkupPercent:minimum.markup,minimumExceptionApprovalId:approved&&priced.total<minimum.cents*line.quantity?data.approvalId:undefined,discountType:priced.discountType,discountUnitAmount:priced.discountUnitAmount,priceMode:priced.priceMode,discountPercent:priced.discountPercent,lineDiscount:amount(priced.discount), productId: product.id, sku: product.sku, name: product.name, quantity: line.quantity, unitPrice: amount(price), unitCost: amount(cost,4), lineTotal: amount(priced.total), costTotal: amount(extendedCost(cost,balance.onHand)-extendedCost(cost,balance.onHand-line.quantity)) });
    }
    const services={shippingAmount:data.shippingAmount??null,repairAmount:data.repairAmount??null};
    const subtotal = items.reduce((n,i) => n + units(i.unitPrice)*i.quantity,0) + units(services.shippingAmount??0) + units(services.repairAmount??0);
    const discount = items.reduce((n,i)=>n+units(i.lineDiscount),0), total = subtotal - discount;
    const costTotal = items.reduce((n,i) => n + units(i.costTotal),0);
    if (total <= 0 || discount > subtotal) throw new PosError("El descuento debe dejar un total mayor que cero.");
    const paymentInputs=data.payments??[{method:data.paymentMethod as "CASH"|"CARD"|"TRANSFER",amount:data.paymentMethod==="CASH"?data.tendered:amount(total)}];
    if(data.paymentMethod==="MIXED"&&!data.payments)throw new PosError("Agrega los pagos del cobro mixto.");
    const plan=paymentPlan(total,paymentInputs),paymentRows=[];
    if(commercial?.prepaid){const previousPayments=await tx.layawayPayment.findMany({where:{documentId:commercial.documentId},orderBy:{number:"asc"}});if(previousPayments.reduce((n,p)=>n+units(p.amount),0)!==total)throw new PosError("El apartado debe estar totalmente pagado.");const grouped=new Map<string,{method:string;bankId:string|null;bankName:string|null;reference:string;amount:string;tendered:string;fromLayaway:boolean}>();for(const payment of previousPayments){const key=payment.method+":"+(payment.bankId??"");const previous=grouped.get(key),value=units(previous?.amount??0)+units(payment.amount);grouped.set(key,{method:payment.method,bankId:payment.bankId,bankName:payment.bankName,reference:"Anticipos de apartado #"+commercialDocument!.number,amount:amount(value),tendered:amount(value),fromLayaway:true});}paymentRows.push(...grouped.values());plan.paymentMethod=paymentRows.length>1?"MIXED":paymentRows[0].method;plan.tendered=total;plan.change=0;
    }else for(const p of plan.rows){let bankName:string|null=null;if(p.method==="TRANSFER"){await tx.$queryRaw`SELECT id FROM "Bank" WHERE id=${p.bankId} FOR SHARE`;const bank=await tx.bank.findFirst({where:{id:p.bankId!,active:true}});if(!bank)throw new PosError("Banco inactivo o no disponible.");bankName=bank.name;}paymentRows.push({...p,bankName,fromLayaway:false});}
    const tendered=plan.tendered;
    const sale = await tx.posSale.create({ data: { commercialDocumentId:commercial?.documentId,correctionOfId, key: data.key, sessionId: session.id, createdById: actor.id, customerId:context.customer?.id,approvalId:approved?data.approvalId:undefined,customerName: context.customer?.name || data.customerName || "Consumidor", subtotal: amount(subtotal), discount: amount(discount), total: amount(total), costTotal: amount(costTotal), ...services, paymentMethod: plan.paymentMethod, tendered: amount(tendered), change: amount(plan.change),payments:{create:paymentRows}, items: { create: items } } });
    if(items.length)await tx.inventoryDocument.create({ data: { idempotencyKey: `sale:${sale.id}`, type: "SALE", status: "POSTED", createdById: actor.id, reason: `Venta interna #${sale.number}`, reference: sale.id, postedAt: new Date(), movements: { create: items.map(i => ({ productId: i.productId, locationId: register.locationId, quantity: -i.quantity })) } } });
    for (const i of items) await tx.stockBalance.update({ where: { productId_locationId: { productId: i.productId, locationId: register.locationId } }, data: { onHand: { decrement: i.quantity } } });
    await journal(tx,actor,`sale:${sale.id}`,`Venta interna #${sale.number}`, [
      ...(commercial?.prepaid?[{account:"2301",debit:total,credit:0}]:paymentRows.map(p=>({account:p.method==="CASH"?"1101":"1102",debit:units(p.amount),credit:0}))),
      ...saleRevenue(total,services).map(({account,cents})=>({account,debit:0,credit:cents})),
      ...(items.length?[{account:"5101",debit:costTotal,credit:0},{account:"1201",debit:0,credit:costTotal}]:[]),
    ]);
    if(approved)await tx.priceApproval.update({where:{id:data.approvalId!},data:{usedAt:new Date()}});
    await tx.priceApproval.updateMany({where:{saleKey:data.key,requestedById:actor.id,usedAt:null,status:{in:["PENDING","APPROVED","ADJUSTED"]}},data:{status:"SUPERSEDED"}});
    await tx.auditEvent.create({ data: { actorId: actor.id, action: "sale.confirm", entity: "PosSale", entityId: sale.id, metadata:{commercialDocumentId:commercial?.documentId??null,manualDiscounts:discountOverrides,customerId:context.customer?.id??null,approvalId:approved?data.approvalId:null,wholesaleException:!context.customer?.wholesale&&data.items.some(i=>i.priceMode==="WHOLESALE"),manualPrices:data.items.filter(i=>i.manualPrice).map(i=>({productId:i.productId,price:i.manualPrice}))} } });
    return sale;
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
    const receipt = await tx.goodsReceipt.create({ data: { key: data.key, supplier: data.supplier, reference: data.reference, locationId: data.locationId, createdById: actor.id, total: amount(total), items: { create: items } } });
    await tx.inventoryDocument.create({ data: { idempotencyKey: `receipt:${receipt.id}`, type: "PURCHASE", status: "POSTED", createdById: actor.id, reason: `Entrada #${receipt.number}: ${data.supplier}`, reference: receipt.id, postedAt: new Date(), movements: { create: items.map(i=>({ productId:i.productId, locationId:data.locationId, quantity:i.quantity })) } } });
    await journal(tx,actor,`receipt:${receipt.id}`,`Entrada #${receipt.number} · ${data.reference}`, [{account:"1201",debit:Math.max(0,inventoryDelta),credit:Math.max(0,-inventoryDelta)},{account:"2101",debit:0,credit:total},{account:"5102",debit:Math.max(0,total-inventoryDelta),credit:Math.max(0,inventoryDelta-total)}]);
    await tx.auditEvent.create({ data: { actorId:actor.id,action:"inventory.receipt",entity:"GoodsReceipt",entityId:receipt.id } });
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
