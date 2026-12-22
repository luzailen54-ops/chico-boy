import {randomUUID} from "node:crypto";
import {Prisma} from "@/generated/client-commercial/client";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ListNavigation,ListSearch} from "@/components/list-navigation";
import {pageNumber,pageWindow} from "@/shared/pagination";
import {amount,money,units} from "@/modules/pos/domain";
import {treasuryBalance} from "@/modules/pos/treasury";
import {cashExpected} from "@/modules/pos/cash-balance";
import {SupplierPaymentForm,type TreasuryChoice} from "../../entradas/payment-fields";

export default async function Payables({searchParams}:{searchParams:Promise<{q?:string;page?:string;saved?:string}>}){
 const actor=await requirePermission("accounting.read","accounting");
 const query=await searchParams;
 const text=(query.q??"").trim().slice(0,150);
 const scope=actor.permissions.includes("inventory.all")?Prisma.empty:actor.locationIds.length
  ?Prisma.sql`AND r."locationId" IN (${Prisma.join(actor.locationIds)})`:Prisma.sql`AND FALSE`;
 const pending=Prisma.sql`FROM "GoodsReceipt" r
  LEFT JOIN LATERAL (SELECT COALESCE(sum(p.amount),0) AS total FROM "SupplierPayment" p WHERE p."receiptId"=r.id) p ON true
  WHERE r.total>p.total ${scope}
  ${text?Prisma.sql`AND (position(lower(${text}) in lower(r.supplier))>0 OR position(lower(${text}) in lower(r.reference))>0)`:Prisma.empty}`;
 const [summary,accounts,drawer]=await Promise.all([
  db.$queryRaw<{count:number;balance:Prisma.Decimal|null}[]>`SELECT count(*)::int AS count,sum(r.total-p.total) AS balance ${pending}`,
  db.treasuryAccount.findMany({where:{active:true},select:{id:true,name:true,kind:true},orderBy:{name:"asc"}}),
  db.cashSession.findFirst({where:{openedById:actor.id,closedAt:null,register:{active:true}},include:{register:true}}),
 ]);
 const total=summary[0].count,window=pageWindow(total,pageNumber(query.page));
 const [entries,choices]=await Promise.all([
  db.$queryRaw<{id:string;number:number;supplier:string;reference:string;dueDate:Date|null;total:Prisma.Decimal;paid:Prisma.Decimal;locationId:string}[]>`
   SELECT r.id,r.number,r.supplier,r.reference,r."dueDate",r.total,p.total AS paid,r."locationId"
   ${pending} ORDER BY r."dueDate" ASC NULLS LAST,r."createdAt" DESC,r.number DESC LIMIT ${window.take} OFFSET ${window.skip}`,
  Promise.all(accounts.map(async account=>({...account,balance:amount(await treasuryBalance(db,account.id))}))) as Promise<TreasuryChoice[]>,
 ]);
 if(drawer)choices.push({id:"drawer",name:drawer.register.name,kind:"DRAWER",balance:amount(await cashExpected(db,drawer.id)),locationId:drawer.register.locationId});
 return <>
  <h1 className="text-3xl font-bold">Cuentas por pagar</h1>
  {query.saved&&<p role="status" className="my-4">Pago registrado.</p>}
  <p className="my-4 font-semibold">Saldo pendiente {money(summary[0].balance??0)}</p>
  <ListSearch query={query.q} placeholder="Proveedor o referencia"/>
  <div className="space-y-3">{entries.map(entry=>{
   const balance=amount(units(entry.total)-units(entry.paid));
   return <details key={entry.id} className="rounded-xl border bg-white p-4">
    <summary><strong>{entry.supplier}</strong> · {entry.reference} · Pendiente {money(balance)}</summary>
    <p className="my-3">Compra #{entry.number} · Total {money(entry.total)} · Pagado {money(entry.paid)}{entry.dueDate&&` · Vence ${entry.dueDate.toLocaleDateString("es-DO",{timeZone:"UTC"})}`}</p>
    <SupplierPaymentForm receiptId={entry.id} balance={balance} accounts={choices} requestKey={randomUUID()} locationId={entry.locationId}/>
   </details>;
  })}</div>
  {!total&&<p className="my-4 text-slate-600">No hay cuentas pendientes para esta búsqueda.</p>}
  <ListNavigation path="/admin/contabilidad/cuentas-por-pagar" query={query} {...window} total={total} label="cuentas"/>
 </>;
}
