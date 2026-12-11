"use client";

import {startTransition,useActionState,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {money} from "@/modules/pos/domain";
import {supplierPaymentAction} from "./payment-action";

export type TreasuryChoice={id:string;name:string;kind:string;balance:string;locationId?:string};
type Part={id:number;method:string;source:string;amount?:string;reference:string};
const emptyPart=(id:number):Part=>({id,method:"TRANSFER",source:"",reference:""});

export function SupplierPaymentFields({receipt=false,accounts,total,locationId}:{receipt?:boolean;accounts:TreasuryChoice[];total:string;locationId:string}){
  const router=useRouter();
  const [terms,setTerms]=useState("CREDIT");
  const [parts,setParts]=useState<Part[]>([emptyPart(1)]);
  const paying=!receipt||terms!=="CREDIT";
  const defaultAmount=receipt&&terms==="PARTIAL"?"":total;
  const update=(id:number,change:Partial<Part>)=>setParts(current=>current.map(part=>part.id===id?{...part,...change}:part));
  return <section className="my-3 space-y-3">
    {receipt&&<><input type="hidden" name="paymentTerms" value={terms==="IMMEDIATE"?"IMMEDIATE":"CREDIT"}/>
      <label>Condición de compra<select value={terms} onChange={event=>setTerms(event.target.value)}>
        <option value="CREDIT">Guardar pendiente de pago</option><option value="IMMEDIATE">Pagar el total ahora</option><option value="PARTIAL">Abonar y dejar el resto pendiente</option>
      </select></label>
      {terms!=="IMMEDIATE"&&<label>Vencimiento (opcional)<input name="dueDate" type="date"/></label>}
    </>}
    {paying&&<>
      <input type="hidden" name="paymentParts" value={JSON.stringify(parts.map(part=>({
        method:part.method,treasuryAccountId:part.source==="drawer"?"":part.source,
        amount:part.amount??(parts.length===1?defaultAmount:""),reference:part.reference,
      })))}/>
      {parts.map(part=>{
        const choices=accounts.filter(account=>part.method==="CASH"?["VAULT","PETTY"].includes(account.kind):account.kind==="BANK");
        const drawer=part.source==="drawer";
        const drawerAccount=accounts.find(choice=>choice.kind==="DRAWER"&&choice.locationId===locationId);
        const account=drawer?drawerAccount:choices.find(choice=>choice.id===part.source);
        const entered=part.amount??(parts.length===1?defaultAmount:"");
        return <fieldset key={part.id} className="receipt-details rounded-lg border p-3">
          <label>Medio de pago<select value={part.method} onChange={event=>update(part.id,{method:event.target.value,source:""})}>
            <option value="TRANSFER">Transferencia</option><option value="CARD">Tarjeta</option><option value="CASH">Efectivo</option>
          </select></label>
          <label>Cuenta de origen<select value={part.source} required onChange={event=>update(part.id,{source:event.target.value})}>
            <option value="">Selecciona una cuenta</option>
            {choices.map(choice=><option key={choice.id} value={choice.id}>{choice.name} · {money(choice.balance)}</option>)}
            {part.method==="CASH"&&drawerAccount&&<option value="drawer">Caja de venta (excepción) · {money(drawerAccount.balance)}</option>}
          </select></label>
          <label>Importe (RD$)<input type="number" min="0.01" step="0.01" required value={entered} onChange={event=>update(part.id,{amount:event.target.value})}/></label>
          <label>{drawer?"Motivo de la salida":"Referencia del pago"}<input value={part.reference} maxLength={150} minLength={drawer?5:undefined} required={drawer||part.method!=="CASH"} onChange={event=>update(part.id,{reference:event.target.value})}/></label>
          {account&&Number(entered)>Number(account.balance)&&<p className="text-sm text-amber-800">{account.name} tiene {money(account.balance)} disponibles.</p>}
          {parts.length>1&&<button type="button" className="text-sm text-red-700" onClick={()=>setParts(current=>current.filter(row=>row.id!==part.id))}>Quitar medio</button>}
        </fieldset>;
      })}
      <div className="flex flex-wrap gap-3 text-sm">
        {parts.length<10&&<button type="button" className="text-teal-800 underline" onClick={()=>setParts(current=>[...current,emptyPart(Math.max(...current.map(part=>part.id))+1)])}>Agregar otro medio de pago</button>}
        <Link href="/admin/contabilidad/tesoreria" target="_blank" rel="noreferrer" className="text-teal-800 underline">Abrir Tesorería para trasladar fondos</Link>
        <button type="button" className="text-teal-800 underline" onClick={()=>router.refresh()}>Actualizar saldos</button>
      </div>
    </>}
  </section>;
}

export function SupplierPaymentForm({receiptId,balance,accounts,requestKey,locationId}:{receiptId:string;balance:string;accounts:TreasuryChoice[];requestKey:string;locationId:string}){
  const [state,submit,pending]=useActionState(supplierPaymentAction,{error:""});
  const [key]=useState(requestKey);
  return <form action={submit} onSubmit={event=>{event.preventDefault();if(!pending){const form=new FormData(event.currentTarget);startTransition(()=>submit(form));}}} className="mt-4 space-y-3 border-t pt-4">
    <input type="hidden" name="key" value={key}/>
    <input type="hidden" name="receiptId" value={receiptId}/>
    <SupplierPaymentFields accounts={accounts} total={balance} locationId={locationId}/>
    {state.error&&<p role="alert" className="text-sm text-red-700">{state.error}</p>}
    <button disabled={pending} className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{pending?"Registrando…":"Registrar pago"}</button>
  </form>;
}
