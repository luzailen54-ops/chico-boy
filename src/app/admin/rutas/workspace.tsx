import Link from "next/link";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ROUTES_MANAGE,ROUTES_MODULE,ROUTES_USE} from "@/modules/identity/policy";
import {routeScope} from "@/modules/routes/sales";
import {RouteCashWorkspace} from "./deudas/cash-workspace";

const sections=[
  {key:"inventario",label:"Inventario"},
  {key:"clientes",label:"Clientes"},
  {key:"deudas",label:"Deudas"},
  {key:"facturas",label:"Facturas"},
  {key:"facturar",label:"Facturar entrega"},
] as const;
export type RouteSection=typeof sections[number]["key"];

export async function loadRouteWorkspace(routeId?:string){
  const actor=await requirePermission(ROUTES_USE,ROUTES_MODULE);
  const scope=routeScope(actor);
  const routes=await db.salesRoute.findMany({where:scope,orderBy:[{name:"asc"},{id:"asc"}]});
  const selected=routes.find(route=>route.id===routeId)??routes[0];
  return {scope,routes,selected,canManage:actor.permissions.includes(ROUTES_MANAGE)};
}

export function routePath(section:RouteSection,routeId?:string,extra:Record<string,string>={}){
  const query=new URLSearchParams({...extra,...(routeId?{route:routeId}:{})});
  return `/admin/rutas/${section}${query.size?`?${query}`:""}`;
}

export function RouteWorkspace({active,workspace,children}:{
  active:RouteSection;
  workspace:Awaited<ReturnType<typeof loadRouteWorkspace>>;
  children:React.ReactNode;
}){
  const {routes,selected,canManage}=workspace;
  const title=sections.find(section=>section.key===active)?.label;
  return <>
    <div className="no-print">
      <h1 className="text-3xl font-bold">Ventas en ruta</h1>
      <p className="mt-2 text-slate-600">{selected?.name??"Sin ruta asignada"} · {title}</p>
      <div className="my-5 grid items-start gap-3 lg:grid-cols-[1fr_auto]">
        <details open className="rounded-xl border bg-white p-3">
          <summary className="cursor-pointer rounded-md px-2 py-1 font-semibold text-slate-800">Menú de Ventas en ruta</summary>
          <nav aria-label="Ventas en ruta" className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {sections.map(section=>{
              const props={
                href:routePath(section.key,selected?.id),
                "aria-current":active===section.key?"page" as const:undefined,
                className:`rounded-md px-3 py-2 text-sm font-semibold ${active===section.key?"bg-teal-700 text-white":"border border-slate-200 text-teal-800 hover:bg-teal-50"}`,
              };
              return section.key==="deudas"
                ?<a key={section.key} {...props}>{section.label}</a>
                :<Link key={section.key} {...props}>{section.label}</Link>;
            })}
          </nav>
        </details>
        {routes.length>1&&<form action={routePath(active)} className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-3">
          <label className="text-sm font-medium">Ruta activa<select name="route" defaultValue={selected?.id} className="mt-1 block max-w-full rounded-lg border bg-white p-2">
            {routes.map(route=><option key={route.id} value={route.id}>{route.name}</option>)}
          </select></label>
          <button className="rounded-lg border border-teal-700 px-3 py-2 font-semibold text-teal-800">Cambiar</button>
        </form>}
      </div>
    </div>
    {!selected&&!canManage&&<p className="my-5 text-slate-600">Pide a administración que te asigne una ruta.</p>}
    {!selected&&canManage&&active!=="inventario"&&<Link href={routePath("inventario")} className="my-4 inline-block font-semibold text-teal-800 underline">Crear la primera ruta en Inventario</Link>}
    {selected&&active!=="deudas"&&<RouteCashWorkspace routeId={selected.id} background/>}
    {children}
  </>;
}
