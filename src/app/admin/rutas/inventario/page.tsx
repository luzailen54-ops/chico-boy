import {db} from "@/infrastructure/database";
import {ListNavigation} from "@/components/list-navigation";
import {SearchSelect} from "@/components/search-select";
import {amount,money} from "@/modules/pos/domain";
import {routeUnitPrice} from "@/modules/routes/sales";
import {pageNumber,pageWindow} from "@/shared/pagination";
import {countRouteProduct,createRoute} from "../actions";
import {loadRouteWorkspace,RouteWorkspace} from "../workspace";

const field="mt-2 block w-full rounded-lg border bg-white p-3";
const button="rounded-lg bg-teal-700 px-4 py-3 font-semibold text-white";

export default async function RouteInventory({searchParams}:{searchParams:Promise<{route?:string;error?:string;saved?:string;q?:string;page?:string}>}){
  const query=await searchParams;
  const workspace=await loadRouteWorkspace(query.route);
  const {selected,scope,canManage}=workspace;
  const text=(query.q??"").trim().slice(0,150);
  const contains={contains:text,mode:"insensitive" as const};
  const where={routeId:selected?.id??"",route:scope,...(text?{product:{OR:[{name:contains},{sku:contains}]}}:{})};
  const total=selected?await db.routeProduct.count({where}):0;
  const window=pageWindow(total,pageNumber(query.page));
  const rows=selected?await db.routeProduct.findMany({where,skip:window.skip,take:window.take,
    include:{product:{select:{name:true,sku:true,price:true}}},orderBy:[{quantity:"asc"},{product:{name:"asc"}},{productId:"asc"}],
  }):[];

  return <RouteWorkspace active="inventario" workspace={workspace}>
    <h2 className="text-xl font-bold">Inventario</h2>
    {query.error&&<p role="alert" className="my-3 text-red-700">{query.error}</p>}
    {query.saved&&<p role="status" className="my-3 text-teal-800">Conteo registrado.</p>}
    {canManage&&<details open={!selected} className="my-4 rounded-xl border bg-white p-4">
      <summary className="cursor-pointer font-semibold">Crear ruta</summary>
      <form action={createRoute} className="mt-4 grid gap-4 sm:grid-cols-2">
        <label>Nombre<input name="name" required maxLength={100} className={field}/></label>
        <label>Recargo sobre el precio de tienda (%)<input name="markup" type="number" min="0" max="1000" step="0.01" defaultValue="0" required className={field}/></label>
        <button className={button}>Crear ruta</button>
      </form>
    </details>}
    {selected&&<>
      {canManage&&<details className="my-4 rounded-xl border bg-white p-4">
        <summary className="cursor-pointer font-semibold">Agregar producto o registrar conteo</summary>
        <form action={countRouteProduct} className="mt-4 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="routeId" value={selected.id}/>
          <div>Producto del catálogo<SearchSelect name="productId" type="route-products" label="producto" required/></div>
          <label>Existencia física en ruta<input name="quantity" type="number" min="0" max="9999999" step="1" required className={field}/></label>
          <div><label>Precio de ruta fijo (opcional)<input name="price" type="number" min="0.01" step="0.01" className={field}/></label>
            <label className="mt-2 flex gap-2 text-sm"><input name="useMarkup" type="checkbox"/>Usar el recargo de la ruta en lugar del precio fijo</label></div>
          <label>Motivo del conteo (opcional)<input name="reason" maxLength={150} className={field}/></label>
          <button className={button}>Registrar conteo</button>
        </form>
      </details>}
      <form className="my-5 flex flex-wrap items-end gap-3">
        <input type="hidden" name="route" value={selected.id}/>
        <label className="grow">Buscar producto<input type="search" name="q" defaultValue={text} placeholder="Nombre o código" className={field}/></label>
        <button className={button}>Buscar</button>
      </form>
      <ul className="my-4 grid gap-3 sm:grid-cols-2">{rows.map(row=><li key={row.productId} className="rounded-lg border bg-white p-4">
        <strong>{row.product.name}</strong><p className="text-sm text-slate-600">{row.product.sku}</p>
        <p>{row.quantity===0?<span className="font-semibold text-red-700">Agotado</span>:row.quantity===1?<span className="font-semibold text-amber-800">Queda 1</span>:`${row.quantity} disponibles`}</p>
        <p className="text-sm">Tienda {money(row.product.price)} · Ruta {money(amount(routeUnitPrice(row.product.price,selected.markupPercent,row.routePrice)))}</p>
      </li>)}</ul>
      {rows.length===0&&<p className="my-4 text-slate-600">{text?"No hay productos para esta búsqueda.":"Todavía no hay productos en esta ruta."}</p>}
      {window.pages>1&&<ListNavigation path="/admin/rutas/inventario" query={{route:selected.id,q:text}} {...window} total={total} label="productos"/>}
    </>}
  </RouteWorkspace>;
}
