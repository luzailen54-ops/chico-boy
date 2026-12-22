"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useState} from "react";
import {COST_READ} from "@/modules/identity/module-access";
import {isRouteOnly,ROUTES_USE} from "@/modules/identity/policy";
import {SignOut} from "./sign-out";
import {AdminIcon} from "@/components/admin-icon";
import {ApprovalNotification} from "./autorizaciones/notification";

type Item={href:string;label:string;icon:string;permission?:string;children?:Item[]};
const groups:{label:string;items:Item[]}[]=[
 {label:"OPERACIÓN",items:[
  {href:"/admin",label:"Resumen",icon:"grid"},
  {href:"/admin/rutas",label:"Ventas en ruta",icon:"truck",permission:ROUTES_USE,children:[
   {href:"/admin/rutas/inventario",label:"Inventario de ruta",icon:"box"},
   {href:"/admin/rutas/clientes",label:"Clientes de ruta",icon:"shop"},
   {href:"/admin/rutas/deudas",label:"Deudas",icon:"book"},
   {href:"/admin/rutas/facturas",label:"Facturas de ruta",icon:"receipt"},
   {href:"/admin/rutas/facturar",label:"Facturar entrega",icon:"pos"},
  ]},
  {href:"/admin/pos",label:"Punto de venta",icon:"pos",permission:"sales.use",children:[
   {href:"/admin/pos",label:"Caja y ventas",icon:"pos"},
   {href:"/admin/ventas",label:"Facturas",icon:"receipt"},
   {href:"/admin/compromisos",label:"Cotizaciones y apartados",icon:"book"},
   {href:"/admin/autorizaciones",label:"Autorizaciones",icon:"check"},
  ]},
  {href:"/admin/clientes",label:"Clientes",icon:"shop",permission:"customers.manage"},
  {href:"/admin/pedidos",label:"Pedidos",icon:"receipt",permission:"orders.manage"},
 ]},
 {label:"MERCANCÍA",items:[
  {href:"/admin/inventario",label:"Productos e inventario",icon:"box",children:[
   {href:"/admin/inventario",label:"Existencias",icon:"box",permission:"inventory.read"},
   {href:"/admin/catalogo",label:"Productos",icon:"box",permission:"catalog.manage"},
   {href:"/admin/entradas",label:"Entradas de mercancía",icon:"truck",permission:"inventory.manage"},
   {href:"/admin/proveedores",label:"Proveedores",icon:"shop",permission:"inventory.manage"},
   {href:"/admin/bajas",label:"Bajas de mercancía",icon:"box",permission:"inventory.writeoff"},
   {href:"/admin/importaciones",label:"Importar / exportar",icon:"transfer",permission:"imports.manage"},
  ]},
 ]},
 {label:"ADMINISTRACIÓN",items:[
  {href:"/admin/reportes",label:"Reportes",icon:"chart",permission:"reports.read"},
  {href:"/admin/contabilidad",label:"Contabilidad",icon:"book",permission:"accounting.read",children:[
   {href:"/admin/contabilidad",label:"Diario y movimientos",icon:"book"},
   {href:"/admin/contabilidad/tesoreria",label:"Tesorería",icon:"card"},
   {href:"/admin/contabilidad/cuentas-por-cobrar",label:"Cuentas por cobrar",icon:"receipt"},
   {href:"/admin/contabilidad/cuentas-por-pagar",label:"Cuentas por pagar",icon:"receipt"},
  ]},
  {href:"/admin/configuracion",label:"Configuración",icon:"settings",permission:"settings.manage",children:[
   {href:"/admin/configuracion",label:"Configuración comercial",icon:"settings"},
   {href:"/admin/negocio",label:"Empresa y cajas",icon:"shop"},
   {href:"/admin/respaldos",label:"Respaldos",icon:"book",permission:COST_READ},
  ]},
  {href:"/admin/usuarios",label:"Usuarios y perfiles",icon:"settings",permission:"identity.manage"},
  {href:"/admin/mi-cuenta",label:"Mi cuenta",icon:"settings"},
 ]},
];

export function AdminShell({children,permissions,businessName,userName,logoVersion,routesEnabled}:{children:React.ReactNode;permissions:string[];businessName:string;userName:string;logoVersion?:string;routesEnabled:boolean}){
 const pathname=usePathname(),[mobileOpen,setMobileOpen]=useState(false),[collapsed,setCollapsed]=useState(false);
 const [expanded,setExpanded]=useState<Record<string,boolean>>({});
 useEffect(()=>{setCollapsed(localStorage.getItem("admin-sidebar-collapsed")==="1");},[]);
 const routesOnly=isRouteOnly(permissions);
 const visible=(item:Item)=>!(item.permission&&!permissions.includes(item.permission))&&
  (item.href!=="/admin/rutas"||routesEnabled)&&(item.href!=="/admin"||!routesOnly||!routesEnabled);
 const authorized=groups.map(group=>({...group,items:group.items.filter(visible).map(item=>({...item,children:item.children?.filter(visible)}))
  .filter(item=>!item.children||item.children.length>0)}));
 const links=authorized.flatMap(group=>group.items.flatMap(item=>item.children??[item]));
 const matches=(href:string)=>pathname===href||(href!=="/admin"&&pathname.startsWith(href+"/"));
 const current=links.filter(item=>matches(item.href)).sort((a,b)=>b.href.length-a.href.length)[0];
 function toggle(){
  if(window.matchMedia("(max-width:760px)").matches){setMobileOpen(open=>!open);return;}
  setCollapsed(value=>{localStorage.setItem("admin-sidebar-collapsed",value?"0":"1");return !value;});
 }
 function renderLink(item:Item,nested=false){
  const active=current?.href===item.href;
  const props={href:item.href,onClick:()=>setMobileOpen(false),"aria-current":active?"page" as const:undefined,
   className:`nav-item ${nested?"nav-child":""} ${active?"is-active":""}`};
  const label=<><AdminIcon name={item.icon}/><span>{item.label}</span>{active&&<span className="nav-active-dot"/>}</>;
  return item.href==="/admin/rutas/deudas"?<a key={item.href} {...props}>{label}</a>:<Link key={item.href} {...props}>{label}</Link>;
 }
 return <div className={`admin-app ${collapsed?"is-sidebar-collapsed":""}`}>
  {mobileOpen&&<button className="admin-overlay no-print" aria-label="Cerrar menú" onClick={()=>setMobileOpen(false)}/>}
  <aside className={`admin-sidebar no-print ${mobileOpen?"is-open":""}`} id="admin-navigation">
   <Link href="/admin" className="admin-brand" onClick={()=>setMobileOpen(false)}><span className="brand-symbol">{logoVersion?<img src={`/api/company-logo?v=${logoVersion}`} alt=""/>:<>CB<span/></>}</span><span><strong>{businessName}</strong><small>GESTIÓN COMERCIAL</small></span></Link>
   <nav aria-label="Navegación principal">{authorized.map(group=>group.items.length>0&&<div className="nav-group" key={group.label}>
    <p>{group.label}</p>
    {group.items.map(item=>{
     if(!item.children)return renderLink(item);
     const active=item.children.some(child=>current?.href===child.href);
     const open=expanded[item.href]??active;
     return <div className="nav-branch" key={item.href}>
      <button type="button" aria-expanded={open} className={`nav-item nav-parent ${active?"is-active":""}`}
       onClick={()=>setExpanded(previous=>({...previous,[item.href]:!open}))}>
       <AdminIcon name={item.icon}/><span>{item.label}</span><span className="nav-chevron" aria-hidden>{open?"▾":"▸"}</span>
      </button>
      {open&&<div className="nav-children">{item.children.map(child=>renderLink(child,true))}</div>}
     </div>;
    })}
   </div>)}</nav>
   <div className="sidebar-bottom">{!routesOnly&&<Link href="/catalogo"><AdminIcon name="shop"/>Ver catálogo público<AdminIcon name="arrow" size={16}/></Link>}<p>{businessName} <span>·</span> Comprobantes internos</p></div>
  </aside>
  <div className="admin-workspace">
   <header className="admin-topbar no-print"><div className="topbar-left">
    <button type="button" className="menu-toggle admin-menu-toggle" onClick={toggle} aria-label="Mostrar u ocultar menú" aria-controls="admin-navigation"><AdminIcon name="menu"/></button>
    {logoVersion&&<img className="topbar-logo" src={`/api/company-logo?v=${logoVersion}`} alt={businessName}/>}
    <span className="topbar-breadcrumb">Mi negocio <span>/</span> <strong>{current?.label??"Administración"}</strong></span>
   </div><div className="topbar-account">{permissions.includes("sales.approve")&&<ApprovalNotification/>}
    <span className="user-avatar">{userName.trim().charAt(0).toUpperCase()}</span><Link href="/admin/mi-cuenta" className="user-name" title="Mi cuenta y contraseña">{userName}</Link><SignOut/>
   </div></header>
   <main className={`admin-content ${pathname==="/admin/pos"?"pos-workspace":""}`}>{children}</main>
   <footer className="admin-footer no-print"><span>{businessName}</span><span>República Dominicana · DOP</span></footer>
  </div>
 </div>;
}
