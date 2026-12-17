import {AccessError} from "@/shared/errors";
import Link from "next/link";
import {randomUUID} from "node:crypto";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {CancellationFields} from "@/components/cancellation-fields";
import {money} from "@/modules/pos/domain";
import {treasuryBalance} from "@/modules/pos/treasury";
import {CreditDisposition} from "../credit-disposition";
import {cancelSaleAction} from "./actions";

export default async function Cancel({params,searchParams}:{
 params:Promise<{id:string}>;
 searchParams:Promise<{error?:string}>;
}){
 let actor;
 try{
  actor=await requirePermission("sales.cancel","sales");
 }catch(error){
  if(error instanceof AccessError)return <p>Solo administradores y supervisores pueden anular facturas.</p>;
  throw error;
 }
 const {id}=await params;
 const q=await searchParams;
 const sale=await db.posSale.findFirst({
  where:{id,...(actor.permissions.includes("inventory.all")?{}:{session:{register:{locationId:{in:actor.locationIds}}}})},
  include:{cancellation:true,items:true,payments:true,session:{include:{register:true}}},
 });
 if(!sale)return <p>No se encontró una factura autorizada.</p>;
 if(sale.cancellation)return <><p>La factura ya está anulada o corregida.</p><Link href={`/admin/pos/ventas/${id}`}>Ver comprobante</Link></>;

 const credit=sale.paymentMethod==="CREDIT";
 const needsTreasury=Boolean(sale.session.closedAt&&sale.payments.some(payment=>payment.method==="CASH"));
 const accounts=needsTreasury?await db.treasuryAccount.findMany({
  where:{active:true,kind:{in:["VAULT","PETTY"]}},orderBy:{name:"asc"},
 }):[];
 const balances=await Promise.all(accounts.map(account=>treasuryBalance(db,account.id)));
 return <>
  <Link className="text-teal-700" href={`/admin/pos/ventas/${id}`}>← Volver a la factura</Link>
  <h1 className="my-4 text-3xl font-bold">Anular factura #{sale.number}</h1>
  {q.error&&<p role="alert" className="my-4 text-red-700">{q.error}</p>}
  <p>{sale.customerName} · {money(sale.total)}</p>
  <p>Caja original <strong>{sale.session.register.name}</strong> · {sale.session.closedAt?"Cerrada":"Abierta"}</p>
  <ul className="my-4">{sale.items.map(item=><li key={item.id}>{item.quantity} × {item.sku} · {item.name}</li>)}</ul>
  <form action={cancelSaleAction}>
   {credit&&<p>Se cancela el saldo por cobrar. Si hay abonos, indica qué harás con ese dinero.</p>}
   {needsTreasury&&<label className="block font-semibold">Origen del efectivo para la devolución
    <select name="cashRefundAccountId" required defaultValue="" className="mt-2 block w-full rounded-lg border bg-white p-3">
     <option value="">Selecciona una bóveda o caja chica</option>
     {accounts.map((account,index)=><option key={account.id} value={account.id}>{account.name} · {money(balances[index]/100)}</option>)}
    </select>
   </label>}
   {needsTreasury&&accounts.length===0&&<p className="mt-2">Crea una bóveda o caja chica con fondos en <Link className="text-teal-700" href="/admin/contabilidad/tesoreria">Tesorería</Link> para registrar la devolución.</p>}
   <CancellationFields hasMerchandise={sale.items.length>0} saleId={id} saleNumber={sale.number} total={sale.total.toFixed(2)}
    payments={sale.payments.map(payment=>({id:payment.id,method:payment.method,amount:payment.amount.toFixed(2),bankName:payment.bankName}))}
    sessionId={sale.sessionId} requestKey={randomUUID()}/>
   {credit&&<CreditDisposition saleId={id}/>}
   <button disabled={needsTreasury&&accounts.length===0} className="rounded-lg bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-50">
    {credit?"Anular factura a crédito":"Anular factura y registrar devolución"}
   </button>
  </form>
 </>;
}
