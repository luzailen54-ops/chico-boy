"use client";

import Link from "next/link";
import {useActionState} from "react";
import {registerRouteCustomer} from "./actions";

const input="mt-1 block w-full rounded-lg border bg-white p-2.5";

export function RouteCustomerForm({routeId}:{routeId:string}){
  const [customerState,createCustomer,creating]=useActionState(registerRouteCustomer,{});
  return <details className="rounded-lg border p-3">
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
        {customerState.customer&&<p role="status" className="text-sm text-teal-800">{customerState.customer.name} quedó registrado. <Link className="underline" href={`/admin/rutas/facturar?${new URLSearchParams({route:routeId,customer:customerState.customer.id})}`}>Facturar a este cliente</Link></p>}
      </form>
    </details>;
}
