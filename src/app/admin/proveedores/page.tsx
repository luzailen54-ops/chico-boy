import Link from "next/link";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ListNavigation} from "@/components/list-navigation";
import {pageNumber,pageWindow} from "@/shared/pagination";
import {createSupplier} from "./actions";

export default async function Suppliers({searchParams}:{searchParams:Promise<{q?:string;page?:string;from?:string;error?:string;saved?:string}>}){
 await requirePermission("inventory.manage","inventory");
 const params=await searchParams;
 const text=(params.q??"").trim().slice(0,150);
 const where=text?{OR:[{name:{contains:text,mode:"insensitive" as const}},{rnc:{contains:text}}]}:{};
 const total=await db.supplier.count({where});
 const window=pageWindow(total,pageNumber(params.page));
 const suppliers=await db.supplier.findMany({where,orderBy:[{name:"asc"},{id:"asc"}],skip:window.skip,take:window.take});
 const field="mt-2 block w-full rounded-lg border p-3";
 return <>
  <h1 className="text-3xl font-bold">Proveedores</h1>
  <Link href="/admin/entradas" className="my-3 inline-block text-teal-700">← Entradas de mercancía</Link>
  {params.error&&<p role="alert">{params.error}</p>}{params.saved&&<p role="status">Proveedor registrado.</p>}
  <form action={createSupplier} className="my-5 grid gap-4 rounded-xl border p-5 md:grid-cols-2">
   <h2 className="font-semibold md:col-span-2">Nuevo proveedor</h2><input type="hidden" name="from" value={params.from??""}/>
   <label>Nombre<input name="name" required minLength={2} maxLength={150} className={field}/></label>
   <label>Teléfono (opcional)<input name="phone" type="tel" maxLength={30} className={field}/></label>
   <label>Correo (opcional)<input name="email" type="email" className={field}/></label>
   <label>RNC (opcional)<input name="rnc" maxLength={30} className={field}/></label>
   <button className="rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white">Registrar proveedor</button>
  </form>
  <form className="my-4 flex flex-wrap items-end gap-3"><input type="hidden" name="from" value={params.from??""}/><label className="grow">Buscar proveedor<input name="q" type="search" defaultValue={text} placeholder="Nombre o RNC" className={field}/></label><button className="rounded-lg border px-4 py-2 text-teal-800">Buscar</button></form>
  <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th>Proveedor</th><th>RNC</th><th>Teléfono</th><th>Correo</th></tr></thead>
  <tbody>{suppliers.map(supplier=><tr key={supplier.id}><td>{supplier.name}</td><td>{supplier.rnc??"—"}</td><td>{supplier.phone??"—"}</td><td>{supplier.email??"—"}</td></tr>)}</tbody></table></div>
  <ListNavigation path="/admin/proveedores" query={params} {...window} total={total} label="proveedores"/>
 </>;
}
