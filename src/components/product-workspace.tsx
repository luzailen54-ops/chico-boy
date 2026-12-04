import Link from "next/link";
export function ProductWorkspace({permissions,view}:{permissions:string[];view:"stock"|"products"}){
 return <><h1 className="text-3xl font-bold">Productos e inventario</h1><p className="mt-3 text-slate-500">Consulta tu mercancía, existencias y costos; administra las fichas y precios desde el mismo espacio.</p><nav className="merchandise-tabs" aria-label="Productos e inventario">{permissions.includes("inventory.read")&&<Link href="/admin/inventario" aria-current={view==="stock"?"page":undefined}>Existencias y costos</Link>}{permissions.includes("catalog.manage")&&<Link href="/admin/catalogo" aria-current={view==="products"?"page":undefined}>Fichas y precios</Link>}</nav></>;
}
