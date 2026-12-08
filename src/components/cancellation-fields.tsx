"use client";
import {useState} from "react";
import {money} from "@/modules/pos/domain";
export function CancellationFields({saleId,saleNumber,total,payments,sessionId,requestKey,correction=false,hasMerchandise=true}:{saleId:string;saleNumber:number;total:string;payments:{id:string;method:string;amount:string;bankName:string|null}[];sessionId:string;requestKey:string;correction?:boolean;hasMerchandise?:boolean}){
 const [restock,setRestock]=useState("");
 if(correction)return <section className="my-5 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
  <h2 className="text-lg font-bold">Corrección de factura #{saleNumber}</h2>
  <input type="hidden" name="cancelSaleId" value={saleId}/>
  <input type="hidden" name="cancelKey" value={requestKey}/>
  <input type="hidden" name="cancelSessionId" value={sessionId}/>
  <input type="hidden" name="restock" value="yes"/>
  <label className="block text-sm font-semibold">Motivo del cambio
   <input name="cancelReason" required minLength={5} maxLength={300} placeholder="Ej. Precio ingresado por error" className="mt-2 block w-full rounded-lg border bg-white p-3"/>
  </label>
  {payments.filter(payment=>payment.method!=="CASH").map(payment=><label key={payment.id} className="block text-sm">
   Referencia de la devolución o compensación por {payment.method==="CARD"?"tarjeta":"transferencia"} ({money(payment.amount)})
   <input name={`refund_${payment.id}`} required maxLength={100} className="mt-2 block w-full rounded-lg border p-2"/>
  </label>)}
  <label className="block text-sm font-semibold"><input type="checkbox" name="cancelConfirmed" required/> Confirmo que revisé el cambio y la diferencia del pago.</label>
 </section>;
 return <section className="my-5 space-y-4 rounded-xl border border-amber-300 bg-amber-50 p-4"><h2 className="text-lg font-bold">Anulación de factura #{saleNumber}</h2><input type="hidden" name="cancelSaleId" value={saleId}/><input type="hidden" name="cancelKey" value={requestKey}/><input type="hidden" name="cancelSessionId" value={sessionId}/><p>Se revierte el importe original de <strong>{money(total)}</strong>. La factura original y los cierres anteriores se conservan.</p><label className="block">Motivo obligatorio<textarea name="cancelReason" required minLength={5} maxLength={300} className="mt-2 block w-full rounded-lg border bg-white p-3"/></label>{hasMerchandise?<><label className="block">¿La mercancía vuelve apta para la venta?<select name="restock" required value={restock} onChange={e=>setRestock(e.target.value)} className="mt-2 block w-full rounded-lg border bg-white p-3"><option value="">Selecciona el tratamiento</option><option value="yes">Sí, recibí toda la mercancía vendible: reintegrar al almacén original</option><option value="no">No fue devuelta o no es vendible: no reintegrar, registrar pérdida al costo</option></select></label>{restock==="no"&&<p className="font-semibold text-red-800">No aumentará la existencia. El costo original se registrará como mercancía no recuperada.</p>}</>:<input type="hidden" name="restock" value="no"/>}
 <h3 className="font-semibold">Devolución del pago original</h3>{payments.map(p=><div key={p.id} className="rounded-lg border bg-white p-3"><p>{p.method==="CASH"?"Efectivo":p.method==="CARD"?"Tarjeta":"Transferencia"}{p.bankName?` · ${p.bankName}`:""}: <strong>{money(p.amount)}</strong></p><label className="mt-2 block text-sm">Referencia {p.method==="CASH"?"(opcional)":"del reverso o compensación (obligatoria)"}<input name={`refund_${p.id}`} maxLength={100} required={p.method!=="CASH"} className="mt-2 block w-full rounded-lg border p-2"/></label></div>)}
 <p className="text-sm">Los importes son los aplicados a la venta; la devuelta en efectivo no se reembolsa de nuevo. El sistema registra operaciones y referencias, no ejecuta transferencias ni reversos de tarjeta.</p><label className="block font-semibold"><input type="checkbox" name="cancelConfirmed" required/> Confirmo el motivo, el tratamiento de la mercancía y la devolución o compensación por los medios indicados.</label></section>;
}
