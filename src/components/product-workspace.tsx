import {COST_READ} from "@/modules/identity/module-access";
import Link from "next/link";
export function ProductWorkspace({permissions,view}:{permissions:string[];view:"stock"|"products"}){
 return <><h1 className="text-3xl font-bold">Productos e inventario</h1><p className="mt-3 text-slate-500">Consulta las existencias y administra las fichas y los precios de venta.</p><nav className="merchandise-tabs" aria-label="Productos e inventario">{permissions.includes("inventory.read")&&<Link href="/admin/inventario" aria-current={view==="stock"?"page":undefined}>{permissions.includes(COST_READ)?"Existencias y costos":"Existencias"}</Link>}{permissions.includes("catalog.manage")&&<Link href="/admin/catalogo" aria-current={view==="products"?"page":undefined}>Fichas y precios</Link>}{permissions.includes("inventory.manage")&&<Link href="/admin/entradas#nueva-entrada">Entradas de mercancía</Link>}</nav></>;
}
