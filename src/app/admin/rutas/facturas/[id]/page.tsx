import Link from "next/link";
import {notFound} from "next/navigation";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ROUTES_MODULE,ROUTES_USE} from "@/modules/identity/policy";
import {money} from "@/modules/pos/domain";
import {routeSaleItems,routeScope} from "@/modules/routes/sales";
import {Print} from "@/app/admin/pos/ventas/[id]/print";
import {loadRouteWorkspace,routePath,RouteWorkspace} from "../../workspace";

export default async function RouteInvoice({params}:{params:Promise<{id:string}>}){
  const actor=await requirePermission(ROUTES_USE,ROUTES_MODULE);
  const {id}=await params;
  const [sale,company]=await Promise.all([
    db.routeSale.findFirst({where:{id,route:routeScope(actor)},include:{
      route:{select:{id:true,name:true}},seller:{select:{name:true}},
      collections:{orderBy:{receivedAt:"asc"},select:{id:true,amount:true,status:true,receivedAt:true,reason:true}},
    }}),
    db.company.findUnique({where:{id:"main"},select:{name:true}}),
  ]);
  if(!sale)notFound();
  const items=routeSaleItems.parse(sale.items);
  const received=sale.collections.filter(cash=>cash.status==="APPLIED").reduce((total,cash)=>total.plus(cash.amount),sale.paid);
  const pending=sale.total.minus(received);
  const workspace=await loadRouteWorkspace(sale.route.id);
  return <RouteWorkspace workspace={workspace} active="facturas">
    <Link href={routePath("facturas",sale.route.id)} className="no-print text-teal-800">← Volver a facturas</Link>
    <Print>
      <article className="ticket mx-auto my-4 max-w-xl rounded-xl border p-5">
        <p className="font-semibold">{company?.name??"Mi negocio"}</p>
        <h1 className="text-xl font-bold">Comprobante interno de ruta #{sale.number}</h1>
        <p>{sale.route.name} · {sale.seller.name}</p>
        <p>{sale.createdAt.toLocaleString("es-DO",{timeZone:"America/Santo_Domingo"})}</p>
        <p className="mt-3">Cliente {sale.customerName}</p>
        <ul className="my-4 divide-y border-y">{items.map(item=><li key={item.sku} className="flex justify-between gap-2 py-2">
          <span>{item.quantity} × {item.name}<small className="block">{item.sku} · {money(item.unitPrice)} por unidad</small></span>
          <strong>{money(item.total)}</strong>
        </li>)}</ul>
        <p className="font-bold">Total {money(sale.total)}</p>
        <p>Recibido {money(sale.paid)}{sale.paymentMethod&&` · ${sale.paymentMethod==="CASH"?"Efectivo":"Transferencia"}`}</p>
        {sale.paymentReference&&<p>Referencia {sale.paymentReference}</p>}
        {sale.collections.length>0&&<ul className="my-3 space-y-2">{sale.collections.map(cash=><li key={cash.id}>
          {cash.status==="APPLIED"?"Abono en efectivo":"Cobro en revisión"} · {money(cash.amount)} · {cash.receivedAt.toLocaleString("es-DO",{timeZone:"America/Santo_Domingo"})}
          {cash.reason&&<p>{cash.reason}</p>}
          <small className="block break-all">Ref. {cash.id}</small>
        </li>)}</ul>}
        {pending.gt(0)&&<p>Saldo pendiente {money(pending)} · Vence {sale.dueDate?.toLocaleDateString("es-DO",{timeZone:"UTC"})}</p>}
      </article>
    </Print>
  </RouteWorkspace>;
}
