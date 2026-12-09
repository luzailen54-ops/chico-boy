"use client";

import { useState } from "react";
import Link from "next/link";

export type TreasuryChoice = {id:string; name:string; kind:string};

export function SupplierPaymentFields({receipt = false, accounts}: {receipt?: boolean; accounts:TreasuryChoice[]}) {
  const [terms, setTerms] = useState("CREDIT");
  const [method, setMethod] = useState("TRANSFER");
  const [source, setSource] = useState("");
  const choices=accounts.filter(account=>method==="CASH"?["VAULT","PETTY"].includes(account.kind):account.kind==="BANK");
  const drawer=method==="CASH"&&source==="drawer";
  return <div className="receipt-details">
    {receipt && <label>Condición de compra
      <select name="paymentTerms" value={terms} onChange={event => setTerms(event.target.value)}>
        <option value="CREDIT">A crédito</option>
        <option value="IMMEDIATE">Al contado</option>
      </select>
    </label>}
    {receipt && terms === "CREDIT" ? <label>Vencimiento (opcional)<input name="dueDate" type="date" /></label> : <>
      <label>Medio de pago
        <select name={receipt ? "supplierMethod" : "method"} value={method} onChange={event => {setMethod(event.target.value);setSource("");}}>
          <option value="TRANSFER">Transferencia</option>
          <option value="CARD">Tarjeta</option>
          <option value="CASH">Efectivo</option>
        </select>
      </label>
      <label>Cuenta de origen<select value={source} onChange={event=>setSource(event.target.value)} required>
        <option value="">Selecciona el origen del dinero</option>
        {choices.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}
        {method==="CASH"&&<option value="drawer">Caja de venta (excepción)</option>}
      </select></label>
      <input type="hidden" name="treasuryAccountId" value={drawer?"":source}/>
      {!choices.length&&<p className="text-sm text-slate-600">
        {method==="CASH"?"No hay bóvedas ni cajas chicas activas.":"No hay cuentas bancarias activas para este medio de pago."}
        {" "}<Link href="/admin/contabilidad/tesoreria" className="font-semibold text-teal-700 underline">Configurar cuentas en Tesorería</Link>.
      </p>}
      {drawer?<label>Motivo de la salida<input name={receipt?"supplierReference":"cashExceptionReason"} minLength={5} maxLength={150} required /></label>:
        <label>Referencia del pago<input name={receipt ? "supplierReference" : "reference"} maxLength={150} required={method !== "CASH"} /></label>}
    </>}
  </div>;
}
