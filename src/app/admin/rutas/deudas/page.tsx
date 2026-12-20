import Link from "next/link";
import {db} from "@/infrastructure/database";
import {money} from "@/modules/pos/domain";
import {loadRouteWorkspace,RouteWorkspace,routePath} from "../workspace";
import {RouteCashWorkspace} from "./cash-workspace";

export default async function RouteDebts({searchParams}:{searchParams:Promise<{route?:string;customer?:string}>}){
  const query=await searchParams;
  const workspace=await loadRouteWorkspace(query.route);
  const {selected,scope}=workspace;
  const reviews=selected?await db.routeCollection.findMany({
    where:{status:"REVIEW",sale:{routeId:selected.id,route:scope,...(query.customer?{customerId:query.customer}:{})}},
    include:{sale:{select:{id:true,number:true,customerName:true}}},
    orderBy:[{synchronizedAt:"desc"},{id:"desc"}],take:10,
  }):[];
  return <RouteWorkspace active="deudas" workspace={workspace}>
    {selected&&<>
      {query.customer&&<Link className="text-sm font-semibold text-teal-800 underline" href={routePath("deudas",selected.id)}>Ver todos los clientes</Link>}
      <RouteCashWorkspace key={`${selected.id}:${query.customer??""}`} routeId={selected.id} customerId={query.customer}/>
      {reviews.length>0&&<section className="my-5 rounded-lg border border-amber-200 bg-amber-50 p-4">
        <h3 className="font-semibold">Últimos cobros en revisión</h3>
        <ul className="mt-2 divide-y">{reviews.map(cash=><li key={cash.id} className="py-2">
          <Link className="underline" href={`/admin/rutas/facturas/${cash.sale.id}`}>Ruta #{cash.sale.number} · {cash.sale.customerName}</Link>
          <p>{money(cash.amount)} · {cash.reason}</p><p className="break-all text-sm">Referencia {cash.id}</p>
        </li>)}</ul>
      </section>}
    </>}
  </RouteWorkspace>;
}
