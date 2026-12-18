"use client";

import {useActionState,useState} from "react";
import {SearchSelect} from "@/components/search-select";
import {money} from "@/modules/pos/domain";
import {issueRouteSaleAction,registerRouteCustomer} from "./actions";

type Product={id:string;sku:string;name:string;quantity:number;price:string};
const input="mt-1 block w-full rounded-lg border bg-white p-2.5";

export function RouteCheckout({routeId,requestKey,products}:{routeId:string;requestKey:string;products:Product[]}){
  const [customerState,createCustomer,creating]=useActionState(registerRouteCustomer,{});
  const [saleState,issue,issuing]=useActionState(issueRouteSaleAction,{});
  const [key]=useState(requestKey);
  const [quantities,setQuantities]=useState<Record<string,string>>({});
  const [productId,setProductId]=useState("");
  const [terms,setTerms]=useState("PAID");
  const [method,setMethod]=useState("CASH");
  const [deposit,setDeposit]=useState("");
  const [reference,setReference]=useState("");
  const [dueDate,setDueDate]=useState("");
  const [search,setSearch]=useState("");
  const cart=products.filter(product=>Object.hasOwn(quantities,product.id));
  const items=cart.map(product=>({productId:product.id,quantity:Number(quantities[product.id]),price:product.price}));
  const total=items.reduce((sum,item)=>sum+Math.round(Number(item.price)*100)*item.quantity,0);
  const invalidQuantity=cart.some(product=>!Number.isInteger(Number(quantities[product.id]))||Number(quantities[product.id])<1||Number(quantities[product.id])>product.quantity);
  const cashReceived=terms==="PAID"||Number(deposit)>0;
  const available=products.filter(product=>!Object.hasOwn(quantities,product.id)&&
    (`${product.name} ${product.sku}`.toLowerCase().includes(search.trim().toLowerCase())||product.id===productId));

  return <section className="my-6 space-y-4 rounded-xl border bg-white p-4">
    <h2 className="text-xl font-bold">Facturar entrega</h2>
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold text-teal-800">Registrar cliente</summary>
      <form action={createCustomer} className="mt-3 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="routeId" value={routeId}/>
        <label>Nombre<input name="name" required minLength={2} maxLength={150} className={input}/></label>
        <label>Teléfono<input name="phone" type="tel" maxLength={30} className={input}/></label>
        <label>Tipo de documento<select name="documentType" className={input}><option value="CEDULA">Cédula</option><option value="PASAPORTE">Pasaporte</option><option value="OTRO">Otro documento</option></select></label>
        <label>Número de documento<input name="documentNumber" required maxLength={60} className={input}/></label>
        <label>Correo (opcional)<input name="email" type="email" className={input}/></label>
        <label>RNC (opcional)<input name="rnc" inputMode="numeric" maxLength={30} className={input}/></label>
        <button disabled={creating} className="rounded-lg border border-teal-700 p-2 font-semibold text-teal-800">{creating?"Guardando…":"Guardar cliente"}</button>
        {customerState.error&&<p role="alert" className="text-sm text-red-700">{customerState.error}</p>}
        {customerState.customer&&<p role="status" className="text-sm text-teal-800">{customerState.customer.name} quedó seleccionado para la factura.</p>}
      </form>
    </details>
    <form action={issue} className="space-y-4">
      <input type="hidden" name="key" value={key}/>
      <input type="hidden" name="routeId" value={routeId}/>
      <input type="hidden" name="items" value={JSON.stringify(items)}/>
      <p className="font-medium">Cliente de la factura</p>
      <SearchSelect key={customerState.customer?.id??"customer"} name="customerId" type="route-customers" label="cliente"
        initial={customerState.customer?[customerState.customer]:[]} value={customerState.customer?.id} required/>
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label>Buscar producto<input type="search" value={search} onKeyDown={event=>{if(event.key==="Enter")event.preventDefault();}} onChange={event=>setSearch(event.target.value)} placeholder="Nombre o código" className={input}/></label>
        <label>Producto entregado<select value={productId} onChange={event=>setProductId(event.target.value)} className={input}>
          <option value="">Selecciona un producto</option>
          {available.map(product=><option key={product.id} value={product.id}>{product.name} · {money(product.price)} · {product.quantity} disponibles</option>)}
        </select></label>
        <button type="button" disabled={!productId} onClick={()=>{setQuantities(previous=>({...previous,[productId]:"1"}));setProductId("");setSearch("");}} className="rounded-lg border border-teal-700 p-2.5 font-semibold text-teal-800 disabled:opacity-50">Agregar</button>
      </div>
      {cart.length>0&&<ul className="divide-y rounded-lg border px-3">
        {cart.map(product=><li key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <p><strong>{product.name}</strong><span className="block text-sm text-slate-600">{money(product.price)} por unidad · {product.quantity} disponibles</span></p>
          <label className="w-28 text-sm">Entregadas<input aria-label={`Unidades entregadas de ${product.name}`} type="number" min={1} max={product.quantity} required
            value={quantities[product.id]} onChange={event=>setQuantities(previous=>({...previous,[product.id]:event.target.value}))} className={input}/></label>
          <button type="button" onClick={()=>setQuantities(previous=>Object.fromEntries(Object.entries(previous).filter(([id])=>id!==product.id)))} className="text-sm text-red-700">Quitar</button>
        </li>)}
      </ul>}
      {!products.length&&<p className="text-sm text-slate-600">La ruta aún no tiene productos disponibles para entregar.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Condición<select name="terms" value={terms} onChange={event=>setTerms(event.target.value)} className={input}><option value="PAID">Contado</option><option value="CREDIT">Crédito</option></select></label>
        <input type="hidden" name="deposit" value={terms==="CREDIT"?deposit:""}/>
        <input type="hidden" name="dueDate" value={terms==="CREDIT"?dueDate:""}/>
        {terms==="CREDIT"&&<>
          <label>Abono inicial (opcional)<input type="number" inputMode="decimal" min="0" step="0.01" value={deposit} onChange={event=>setDeposit(event.target.value)} className={input}/></label>
          <label>Vencimiento<input type="date" required value={dueDate} onChange={event=>setDueDate(event.target.value)} className={input}/></label>
        </>}
        <input type="hidden" name="method" value={cashReceived?method:"CASH"}/>
        <input type="hidden" name="reference" value={cashReceived&&method==="TRANSFER"?reference:""}/>
        {cashReceived&&<label>Medio de pago<select value={method} onChange={event=>setMethod(event.target.value)} className={input}><option value="CASH">Efectivo</option><option value="TRANSFER">Transferencia</option></select></label>}
        {cashReceived&&method==="TRANSFER"&&<label>Referencia de transferencia<input required maxLength={100} value={reference} onChange={event=>setReference(event.target.value)} className={input}/></label>}
      </div>
      <p className="text-lg font-bold">Total {money(total/100)}</p>
      {terms==="CREDIT"&&<p>Pendiente {money(Math.max(0,total/100-(Number(deposit)||0)))}</p>}
      {saleState.error&&<p role="alert" className="text-sm text-red-700">{saleState.error}</p>}
      <button disabled={issuing||!cart.length||invalidQuantity} className="w-full rounded-lg bg-teal-700 p-3 font-semibold text-white disabled:opacity-50">{issuing?"Registrando…":"Confirmar entrega y emitir factura"}</button>
    </form>
  </section>;
}
