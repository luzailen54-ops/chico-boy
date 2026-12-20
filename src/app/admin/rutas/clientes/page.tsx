import Link from "next/link";
import {db} from "@/infrastructure/database";
import {ListNavigation} from "@/components/list-navigation";
import {pageNumber,pageWindow} from "@/shared/pagination";
import {RouteCustomerForm} from "../customer-form";
import {loadRouteWorkspace,RouteWorkspace,routePath} from "../workspace";

export default async function RouteCustomers({searchParams}:{searchParams:Promise<{route?:string;q?:string;page?:string}>}){
  const query=await searchParams;
  const workspace=await loadRouteWorkspace(query.route);
  const {selected,scope}=workspace;
  const text=(query.q??"").trim().slice(0,150);
  const contains={contains:text,mode:"insensitive" as const};
  const document=text.replace(/[\s.-]/g,"").toUpperCase();
  const where={
    routeId:selected?.id??"",route:scope,
    customer:text?{OR:[{name:contains},{phone:contains},...(document?[{documentNumber:document}]:[])]}:undefined,
  };
  const total=selected?await db.salesRouteCustomer.count({where}):0;
  const window=pageWindow(total,pageNumber(query.page));
  const customers=selected?await db.salesRouteCustomer.findMany({
    where,orderBy:[{customer:{name:"asc"}},{customerId:"asc"}],skip:window.skip,take:window.take,
    select:{customer:{select:{id:true,name:true,phone:true,active:true}}},
  }):[];
  return <RouteWorkspace active="clientes" workspace={workspace}>
    <h2 className="text-xl font-bold">Clientes de la ruta</h2>
    {selected&&<>
      <div className="my-4"><RouteCustomerForm key={selected.id} routeId={selected.id}/></div>
      <form className="my-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="route" value={selected.id}/>
        <label className="grow">Buscar cliente<input className="mt-2 block w-full rounded-lg border bg-white p-3" type="search" name="q" defaultValue={text} placeholder="Nombre, teléfono o documento"/></label>
        <button className="rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white">Buscar</button>
      </form>
      <ul className="divide-y rounded-xl border bg-white px-4">{customers.map(({customer})=><li key={customer.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><strong>{customer.name}</strong>{customer.phone&&<p className="text-sm text-slate-600">{customer.phone}</p>}{!customer.active&&<p className="text-sm text-slate-600">Inactivo</p>}</div>
        <div className="flex gap-4 text-sm font-medium text-teal-800">
          {customer.active&&<Link className="underline" href={routePath("facturar",selected.id,{customer:customer.id})}>Facturar</Link>}
          <a className="underline" href={routePath("deudas",selected.id,{customer:customer.id})}>Ver deuda</a>
        </div>
      </li>)}</ul>
      {!customers.length&&<p className="my-4 text-slate-600">{text?"No hay clientes para esta búsqueda.":"Todavía no hay clientes vinculados a esta ruta."}</p>}
      {window.pages>1&&<ListNavigation path="/admin/rutas/clientes" query={{route:selected.id,q:text}} {...window} total={total} label="clientes"/>}
    </>}
  </RouteWorkspace>;
}
