import Link from "next/link";
import {randomUUID} from "node:crypto";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ROUTES_MANAGE,ROUTES_MODULE,ROUTES_USE} from "@/modules/identity/policy";
import {AccessError} from "@/shared/errors";
import {SearchSelect} from "@/components/search-select";
import {amount,money} from "@/modules/pos/domain";
import {routeScope,routeUnitPrice} from "@/modules/routes/sales";
import {RouteCheckout} from "./checkout";
import {countRouteProduct,createRoute} from "./actions";

export default async function RoutesPage({searchParams}:{searchParams:Promise<{route?:string;error?:string;saved?:string}>}){
  let actor;
  try{actor=await requirePermission(ROUTES_USE,ROUTES_MODULE);}
  catch(error){
    if(error instanceof AccessError)return <p>Ventas en ruta no está disponible para tu cuenta. Consulta con administración.</p>;
    throw error;
  }
  const canManage=actor.permissions.includes(ROUTES_MANAGE);
  const q=await searchParams;
  const scope=routeScope(actor);
  const routes=await db.salesRoute.findMany({
    where:scope,
    orderBy:{name:"asc"},
  });
  const selected=routes.find(route=>route.id===q.route)??routes[0];
  const [products,invoices]=selected?await Promise.all([
    db.routeProduct.findMany({where:{routeId:selected.id,route:scope},include:{
      product:{select:{id:true,name:true,sku:true,price:true,active:true}},
    },orderBy:[{quantity:"asc"},{product:{name:"asc"}}]}),
    db.routeSale.findMany({where:{routeId:selected.id,route:scope},orderBy:[{createdAt:"desc"},{number:"desc"}],take:10,
      select:{id:true,number:true,customerName:true,total:true,paid:true}}),
  ]):[[],[]];
  const stock=selected?products.map(row=>({...row,price:amount(routeUnitPrice(row.product.price,selected.markupPercent,row.routePrice))})):[];
  const field="mt-2 block w-full rounded-lg border border-slate-300 p-3";
  const button="rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white";
  return <>
    <h1 className="text-3xl font-bold">Ventas en ruta</h1>
    {q.error&&<p role="alert" className="my-4 text-red-700">{q.error}</p>}
    {q.saved&&<p role="status" className="my-4 text-emerald-700">Conteo registrado.</p>}
    {canManage&&<details open={!routes.length} className="my-5 rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">Crear ruta</summary>
      <form action={createRoute} className="mt-4 grid gap-4 md:grid-cols-2">
        <label>Nombre<input name="name" required maxLength={100} className={field}/></label>
        <label>Recargo sobre el precio de tienda (%)<input name="markup" type="number" min="0" max="1000" step="0.01" defaultValue="0" required className={field}/></label>
        <button className={button}>Crear ruta</button>
      </form>
    </details>}
    {!canManage&&!routes.length&&<p className="my-4 text-slate-600">Pide a administración que te asigne una ruta.</p>}
    {selected&&<>
      <form className="flex flex-wrap items-end gap-3">
        <label>Ruta<select name="route" defaultValue={selected.id} className={field}>{routes.map(route=><option key={route.id} value={route.id}>{route.name}</option>)}</select></label>
        <button className={button}>Ver inventario</button>
      </form>
      <RouteCheckout key={selected.id} routeId={selected.id} requestKey={randomUUID()}
        products={stock.filter(row=>row.quantity>0&&row.product.active).map(row=>({
          id:row.productId,sku:row.product.sku,name:row.product.name,quantity:row.quantity,price:row.price,
        }))}/>
      {invoices.length>0&&<section className="my-6">
        <h2 className="text-xl font-bold">Últimas facturas de la ruta</h2>
        <ul className="my-3 divide-y rounded-lg border bg-white px-4">{invoices.map(invoice=><li key={invoice.id} className="flex flex-wrap justify-between gap-2 py-3">
          <Link className="font-medium text-teal-800 underline" href={`/admin/rutas/facturas/${invoice.id}`}>Ruta #{invoice.number} · {invoice.customerName}</Link>
          <span>{money(invoice.total)} · {invoice.total.eq(invoice.paid)?"Pagada":`Pendiente ${money(invoice.total.minus(invoice.paid))}`}</span>
        </li>)}</ul>
      </section>}
      <section className="my-6">
        <h2 className="text-xl font-bold">Inventario de {selected.name}</h2>
        <ul className="my-4 grid gap-3 sm:grid-cols-2">{stock.map(row=><li key={row.productId} className="rounded-lg border p-4">
          <strong>{row.product.name}</strong><p className="text-sm text-slate-600">{row.product.sku}</p>
          <p>{row.quantity===0?<span className="font-semibold text-red-700">Agotado</span>:row.quantity===1?<span className="font-semibold text-amber-800">Queda 1</span>:`${row.quantity} disponibles`}</p>
          <p className="text-sm">Tienda {money(row.product.price)} · Ruta {money(row.price)}</p>
        </li>)}</ul>
        {!products.length&&<p className="my-4 text-slate-600">Todavía no hay productos en esta ruta.</p>}
        {canManage&&<><h3 className="font-semibold">Agregar producto o registrar conteo</h3>
        <form action={countRouteProduct} className="my-4 grid gap-4 rounded-lg border p-4 md:grid-cols-2">
          <input type="hidden" name="routeId" value={selected.id}/>
          <div>Producto del catálogo<SearchSelect name="productId" type="route-products" label="producto" required/></div>
          <label>Existencia física en ruta<input name="quantity" type="number" min="0" max="9999999" step="1" required className={field}/></label>
          <div><label>Precio de ruta fijo (opcional)<input name="price" type="number" min="0.01" step="0.01" className={field}/></label>
            <label className="mt-2 flex gap-2 text-sm"><input name="useMarkup" type="checkbox"/>Usar el recargo de la ruta en lugar del precio fijo</label></div>
          <label>Motivo del conteo (opcional)<input name="reason" maxLength={150} className={field}/></label>
          <button className={button}>Registrar conteo</button>
        </form></>}
      </section>
    </>}
  </>;
}
