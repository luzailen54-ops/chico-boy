import type { Prisma, PrismaClient } from "@/generated/client-commercial/client";
import { assertAccess, type Principal } from "@/modules/identity/policy";
import { amount, PosError, units } from "./domain";
import { z } from "zod";

type Tx = Prisma.TransactionClient;
export const treasuryKinds = {
  VAULT: "Bóveda",
  BANK: "Banco",
  PETTY: "Caja chica",
  IN_TRANSIT: "Depósitos pendientes",
} as const;

export function treasuryLedgerAccount(id: string) {
  return `tesoreria:${id}`;
}

export function paymentLedgerAccount(payment:{method:string;treasuryAccountId?:string|null}){
  if(payment.method==="CASH")return "1101";
  return payment.treasuryAccountId?treasuryLedgerAccount(payment.treasuryAccountId):"1102";
}

export async function treasuryBankDestination(tx:Tx,accountId:string) {
  const account=await tx.treasuryAccount.findFirst({where:{id:accountId,active:true,kind:"BANK"}});
  if(!account)throw new PosError("Selecciona una cuenta bancaria activa de Tesorería.");
  return {bankName:account.name,treasuryAccountId:account.id};
}

export async function treasuryBalance(db: Pick<Tx, "journalLine">, id: string) {
  const lines = await db.journalLine.aggregate({
    where: { account: treasuryLedgerAccount(id) },
    _sum: { debit: true, credit: true },
  });
  return units(lines._sum.debit ?? 0) - units(lines._sum.credit ?? 0);
}

export async function lockTreasuryAccount(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "TreasuryAccount" WHERE id = ${id} FOR UPDATE`;
  const account = await tx.treasuryAccount.findUnique({ where: { id } });
  if (!account?.active) throw new PosError("Selecciona una cuenta de tesorería activa.");
  return account;
}

export async function postTreasuryEntry(tx: Tx, actor: Principal, entry: {
  key: string; description: string; debit: string; credit: string; cents: number;
}) {
  await tx.journalEntry.create({
    data: {
      sourceKey: entry.key, description: entry.description, createdById: actor.id,
      lines: { create: [
        { account: entry.debit, debit: amount(entry.cents), credit: "0.00" },
        { account: entry.credit, debit: "0.00", credit: amount(entry.cents) },
      ] },
    },
  });
}

export async function createTreasuryAccount(db: PrismaClient, actor: Principal, input: unknown) {
  assertAccess(actor, "accounting.read");
  const data = z.object({
    name: z.string().trim().min(2).max(80),
    kind: z.enum(["VAULT", "BANK", "PETTY", "IN_TRANSIT"]),
    opening: z.string(),
    pettyLimit: z.string().optional(),
  }).parse(input);
  const cents = units(data.opening);
  const pettyLimit=data.kind==="PETTY"&&data.pettyLimit?units(data.pettyLimit):null;
  if(pettyLimit!==null&&pettyLimit<=0)throw new PosError("El límite de caja chica debe ser mayor que cero.");
  if (cents < 0) throw new PosError("El saldo inicial debe ser cero o mayor.");
  return db.$transaction(async tx => {
    const account = await tx.treasuryAccount.create({ data: { name: data.name, kind: data.kind,pettyLimit:pettyLimit===null?null:amount(pettyLimit) } });
    if (cents > 0) await postTreasuryEntry(tx, actor, {
      key: `treasury-opening:${account.id}`, description: `Saldo inicial de ${account.name}`,
      debit: treasuryLedgerAccount(account.id), credit: "3103", cents,
    });
    return account;
  });
}

export async function transferTreasury(db: PrismaClient, actor: Principal, input: unknown) {
  assertAccess(actor, "accounting.read");
  const data = z.object({
    key: z.uuid(), from: z.uuid(), to: z.uuid(), amount: z.string(), reference: z.string().trim().min(3).max(120),
  }).parse(input);
  const cents = units(data.amount);
  if (cents <= 0 || data.from === data.to) throw new PosError("Selecciona dos cuentas distintas e indica un monto mayor que cero.");
  await db.$transaction(async tx => {
    const accounts = new Map();
    for (const id of [data.from, data.to].sort()) accounts.set(id, await lockTreasuryAccount(tx, id));
    const from = accounts.get(data.from), to = accounts.get(data.to);
    if(from.kind==="IN_TRANSIT"||to.kind==="IN_TRANSIT")throw new PosError("Registra y confirma los depósitos desde su cierre de caja.");
    const key = `treasury-transfer:${data.key}`;
    const description = `Traslado de ${from.name} a ${to.name} · ${data.reference}`;
    const debit = treasuryLedgerAccount(data.to), credit = treasuryLedgerAccount(data.from);
    const previous = await tx.journalEntry.findUnique({ where: { sourceKey: key }, include: { lines: true } });
    if (previous) {
      if (previous.createdById !== actor.id || previous.description !== description ||
          !previous.lines.some(line => line.account === debit && units(line.debit) === cents) ||
          !previous.lines.some(line => line.account === credit && units(line.credit) === cents)) {
        throw new PosError("Referencia de traslado no válida.");
      }
      return;
    }
    if (await treasuryBalance(tx, data.from) < cents) throw new PosError("La cuenta de origen no tiene saldo suficiente.");
    await postTreasuryEntry(tx, actor, { key, description, debit, credit, cents });
  });
}

export async function confirmBankDeposit(db:PrismaClient,actor:Principal,input:unknown) {
  assertAccess(actor,"accounting.read");
  const data=z.object({sessionId:z.uuid(),reference:z.string().trim().min(3).max(120)}).parse(input);
  await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT "sessionId" FROM "CashBankDeposit" WHERE "sessionId"=${data.sessionId} FOR UPDATE`;
    const deposit=await tx.cashBankDeposit.findUnique({where:{sessionId:data.sessionId}});
    if(!deposit)throw new PosError("Depósito no encontrado.");
    if(deposit.confirmedAt){
      if(deposit.reference===data.reference)return;
      throw new PosError("El depósito ya fue confirmado.");
    }
    if(!deposit.transitId)throw new PosError("El depósito no tiene cuenta de tránsito.");
    for(const id of [deposit.transitId,deposit.bankId].sort())await lockTreasuryAccount(tx,id);
    const cents=units(deposit.amount);
    if(await treasuryBalance(tx,deposit.transitId)<cents)throw new PosError("La cuenta de depósitos pendientes no tiene saldo suficiente.");
    if(await tx.cashBankDeposit.findUnique({where:{bankId_reference:{bankId:deposit.bankId,reference:data.reference}}})){
      throw new PosError("Esa referencia bancaria ya está registrada.");
    }
    await postTreasuryEntry(tx,actor,{
      key:`cash-deposit:${data.sessionId}`,description:`Confirmación de depósito · ${data.reference}`,
      debit:treasuryLedgerAccount(deposit.bankId),credit:treasuryLedgerAccount(deposit.transitId),cents,
    });
    await tx.cashBankDeposit.update({where:{sessionId:data.sessionId},data:{reference:data.reference,confirmedAt:new Date(),confirmedById:actor.id}});
  });
}

export const expenseCategories={rent:"Alquiler",utilities:"Servicios",transport:"Transporte",supplies:"Útiles y consumibles",maintenance:"Mantenimiento",other:"Otros gastos"} as const;
export async function recordTreasuryExpense(db:PrismaClient,actor:Principal,input:unknown) {
  assertAccess(actor,"accounting.read");
  const data=z.object({
    key:z.uuid(),accountId:z.uuid(),category:z.enum(["rent","utilities","transport","supplies","maintenance","other"]),
    description:z.string().trim().min(3).max(150),reference:z.string().trim().max(120),expenseDate:z.iso.date(),amount:z.string(),
  }).parse(input);
  const cents=units(data.amount);
  if(cents<=0)throw new PosError("El gasto debe ser mayor que cero.");
  await db.$transaction(async tx=>{
    const account=await lockTreasuryAccount(tx,data.accountId);
    if(account.kind==="IN_TRANSIT")throw new PosError("Selecciona una cuenta disponible para gastos.");
    const existing=await tx.treasuryExpense.findUnique({where:{key:data.key}});
    if(existing){
      if(existing.createdById===actor.id&&existing.accountId===account.id&&existing.category===data.category&&
        existing.description===data.description&&existing.reference===data.reference&&units(existing.amount)===cents&&
        existing.expenseDate.toISOString().slice(0,10)===data.expenseDate)return;
      throw new PosError("Referencia de gasto no válida.");
    }
    if(account.kind==="BANK"&&!data.reference)throw new PosError("Indica la referencia del pago bancario.");
    if(account.pettyLimit!==null&&cents>units(account.pettyLimit))throw new PosError("El gasto supera el límite de caja chica.");
    if(await treasuryBalance(tx,account.id)<cents)throw new PosError("La cuenta de origen no tiene saldo suficiente.");
    await tx.treasuryExpense.create({data:{...data,amount:amount(cents),createdById:actor.id,expenseDate:new Date(data.expenseDate)}});
    await postTreasuryEntry(tx,actor,{
      key:`treasury-expense:${data.key}`,description:`${expenseCategories[data.category]} · ${data.description}`,
      debit:`gasto:${data.category}`,credit:treasuryLedgerAccount(account.id),cents,
    });
  });
}
