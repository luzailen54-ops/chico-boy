import {randomUUID} from "node:crypto";
import {redirect} from "next/navigation";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {collectCredit} from "@/modules/pos/credit-collections";
import {amount,money,PosError,units} from "@/modules/pos/domain";

async function collect(form:FormData) {
  "use server";
  const actor=await requirePermission("sales.cancel","sales");
  const saleId=String(form.get("saleId")??"");
  let error="";
  try{
    await collectCredit(db,actor,Object.fromEntries(form));
  }catch(e){
    error=e instanceof PosError?e.message:"No se pudo registrar el abono.";
  }
  redirect(`/admin/pos/ventas/${encodeURIComponent(saleId)}?${new URLSearchParams(error?{creditError:error}:{creditSaved:"1"})}`);
}

export async function CreditPanel({saleId,canCollect,error,saved}:{saleId:string;canCollect:boolean;error?:string;saved?:string}) {
  const [sale,banks]=await Promise.all([
    db.posSale.findUniqueOrThrow({where:{id:saleId},include:{creditCollections:{orderBy:{createdAt:"asc"},include:{treasuryAccount:true}}}}),
    canCollect?db.treasuryAccount.findMany({where:{kind:"BANK",active:true},orderBy:{name:"asc"}}):[],
  ]);
  const pending=units(sale.total)-units(sale.creditCarriedAmount)-sale.creditCollections.reduce((sum,row)=>sum+units(row.amount),0);
  const credits=canCollect&&sale.customerId&&pending>0?await db.creditAdjustmentSettlement.findMany({
    where:{customerId:sale.customerId,kind:"CUSTOMER_CREDIT"},include:{
      applications:{select:{amount:true}},cancellation:{select:{number:true}},
    },orderBy:{createdAt:"asc"},
  }):[];
  const available=credits.map(credit=>({...credit,balance:units(credit.amount)-credit.applications.reduce((sum,row)=>sum+units(row.amount),0)})).filter(credit=>credit.balance>0);
  const field="mt-2 block w-full rounded-lg border p-2";
  return <section className="no-print my-5 space-y-3 rounded-lg border p-5">
    <h2 className="text-xl font-bold">Cuenta por cobrar</h2>
    <p>Saldo pendiente <strong>{money(amount(pending))}</strong></p>
    {units(sale.creditCarriedAmount)>0&&<p>Abonos aplicados desde la factura anterior: {money(sale.creditCarriedAmount)}</p>}
    {sale.creditDueDate&&<p>Vence el {sale.creditDueDate.toLocaleDateString("es-DO",{timeZone:"UTC"})}</p>}
    {error&&<p role="alert" className="text-red-700">{error}</p>}
    {saved&&<p role="status" className="text-emerald-700">Abono registrado.</p>}
    <ul className="space-y-1">{sale.creditCollections.map(row=><li key={row.id}>
      {money(row.amount)} · {row.customerCreditId?"Saldo a favor aplicado":row.treasuryAccount?.name??"Efectivo en caja"} · {row.createdAt.toLocaleDateString("es-DO",{timeZone:"America/Santo_Domingo"})}{row.reference&&` · ${row.reference}`}
    </li>)}</ul>
    {canCollect&&pending>0&&<form action={collect} className="grid gap-3 md:grid-cols-2">
      <input type="hidden" name="key" value={randomUUID()}/>
      <input type="hidden" name="saleId" value={saleId}/>
      <label>Importe<input name="amount" type="number" min="0.01" max={amount(pending)} step="0.01" className={field} required/></label>
      <label>Medio del abono<select name="source" className={field} required>
        <option value="">Selecciona una opción</option><option value="drawer">Efectivo en mi caja</option>
        {banks.map(bank=><option key={bank.id} value={bank.id}>{bank.name}</option>)}
        {available.map(credit=><option key={credit.cancellationId} value={`credit:${credit.cancellationId}`}>Saldo a favor · Ajuste #{credit.cancellation.number} · {money(amount(credit.balance))}</option>)}
      </select></label>
      <label>Referencia del cobro<input name="reference" maxLength={120} className={field}/></label>
      <button className="self-end rounded-lg bg-teal-700 p-2 text-white">Registrar abono</button>
    </form>}
  </section>;
}
