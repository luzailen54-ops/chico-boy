import Link from "next/link";
import {db} from "@/infrastructure/database";
import {ListNavigation} from "@/components/list-navigation";
import {money} from "@/modules/pos/domain";
import {pageNumber,pageWindow} from "@/shared/pagination";
import {loadRouteWorkspace,RouteWorkspace,routePath} from "./workspace";

export type InvoiceQuery={route?:string;q?:string;customer?:string;page?:string};

export async function RouteInvoiceList({query}:{query:InvoiceQuery}){
  const workspace=await loadRouteWorkspace(query.route);
  const {selected,scope}=workspace;
  const section="facturas";
  const text=(query.q??"").trim().slice(0,150);
  const number=/^(?:#)?[1-9]\d{0,9}$/.test(text)?Number(text.replace("#","")):0;
  const where={
    routeId:selected?.id??"",route:scope,
    ...(query.customer?{customerId:query.customer}:{}),
    ...(text?{OR:[{customerName:{contains:text,mode:"insensitive" as const}},...(number>0&&number<=2147483647?[{number}]:[])]}:{}),
  };
  const total=selected?await db.routeSale.count({where}):0;
  const window=pageWindow(total,pageNumber(query.page));
  const invoices=selected?await db.routeSale.findMany({where,skip:window.skip,take:window.take,
    orderBy:[{createdAt:"desc"},{number:"desc"}],
    select:{id:true,number:true,customerName:true,total:true,paid:true,createdAt:true,dueDate:true,paymentMethod:true,collections:{where:{status:"APPLIED"},select:{amount:true}}},
  }):[];
  const date=new Intl.DateTimeFormat("es-DO",{dateStyle:"short",timeZone:"America/Santo_Domingo"});
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santo_Domingo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  return <RouteWorkspace active={section} workspace={workspace}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold">Facturas de la ruta</h2>
      {selected&&<Link className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white" href={routePath("facturar",selected.id)}>Facturar entrega</Link>}
    </div>
    {selected&&<>
      <form className="my-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="route" value={selected.id}/>
        {query.customer&&<input type="hidden" name="customer" value={query.customer}/>}
        <label className="grow">Buscar factura<input name="q" type="search" defaultValue={text} placeholder="Número o cliente" className="mt-2 block w-full rounded-lg border bg-white p-3"/></label>
        <button className="rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white">Buscar</button>
        {(text||query.customer)&&<Link className="rounded-lg border px-4 py-3" href={routePath(section,selected.id)}>Limpiar filtros</Link>}
      </form>
      <ul className="divide-y rounded-xl border bg-white px-4">{invoices.map(invoice=>{
        const collected=invoice.collections.reduce((paid,cash)=>paid.plus(cash.amount),invoice.paid);
        const pending=invoice.total.minus(collected);
        const overdue=pending.gt(0)&&invoice.dueDate!==null&&invoice.dueDate.toISOString().slice(0,10)<today;
        return <li key={invoice.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
          <div><Link className="font-semibold text-teal-800 underline" href={`/admin/rutas/facturas/${invoice.id}`}>Ruta #{invoice.number} · {invoice.customerName}</Link>
            <p className="text-sm text-slate-600">{date.format(invoice.createdAt)}{invoice.dueDate&&` · Vence ${invoice.dueDate.toLocaleDateString("es-DO",{timeZone:"UTC"})}`}</p>
          </div>
          <div className="text-sm">
            <strong>{money(invoice.total)}</strong>
            <p className={overdue?"font-semibold text-red-700":"text-slate-600"}>{pending.gt(0)?`${overdue?"Vencida":"Pendiente"} · ${money(pending)}`:`Pagada · ${invoice.collections.length?"Con abonos":invoice.paymentMethod==="TRANSFER"?"Transferencia":"Efectivo"}`}</p>
          </div>
        </li>;
      })}</ul>
      {!invoices.length&&<p className="my-4 text-slate-600">No hay facturas para estos filtros.</p>}
      {window.pages>1&&<ListNavigation path={`/admin/rutas/${section}`} query={{route:selected.id,q:text,customer:query.customer}} {...window} total={total} label="facturas"/>}
    </>}
  </RouteWorkspace>;
}
