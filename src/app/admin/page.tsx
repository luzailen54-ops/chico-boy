import {PaymentBreakdown} from "@/components/payment-summary";
import {loadPaymentSummary} from "@/modules/pos/payment-summary";
import {dailyDiscountTotals, discountSalesWhere} from "@/modules/pos/daily-discounts";
import {invoiceOwnerScope} from "@/modules/pos/invoice-visibility";
import Link from "next/link";
import {isRouteOnly,ROUTES_MODULE,ROUTES_USE} from "@/modules/identity/policy";
import { redirect } from "next/navigation";
import { getPrincipal } from "@/modules/identity/access";
import { assertAccess } from "@/modules/identity/policy";
import { db } from "@/infrastructure/database";
import { AdminIcon } from "@/components/admin-icon";
import { dateRange,money } from "@/modules/pos/domain";
export default async function Dashboard(){
 const principal=await getPrincipal();if(!principal)redirect('/login');assertAccess(principal,'admin.access');
 const routesEnabled=principal.permissions.includes(ROUTES_USE)&&((await db.moduleSetting.findUnique({where:{key:ROUTES_MODULE}}))?.enabled??false);
 if(isRouteOnly(principal.permissions)){
  if(routesEnabled)redirect('/admin/rutas');
  return <p>Ventas en ruta está desactivado. Consulta con administración.</p>;
 }
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santo_Domingo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),range=dateRange(today,today);
 const [user,orders,salesModule]=await Promise.all([db.user.findUniqueOrThrow({where:{id:principal.id},select:{name:true}}),principal.permissions.includes('orders.manage')?db.order.count({where:{status:'REQUESTED'}}):null,db.moduleSetting.findUnique({where:{key:'sales'}})]);
 const personal=!principal.permissions.includes("reports.read");
 const saleOwner=invoiceOwnerScope(principal);
 const locationScope=principal.permissions.includes("inventory.all")?{}:{session:{register:{locationId:{in:principal.locationIds}}}};
 const salesWhere={createdAt:{gte:range.gte,lt:range.lt},...(personal?saleOwner:locationScope)};
 const sales=salesModule?.enabled&&principal.permissions.includes('sales.use')?await db.posSale.aggregate({where:salesWhere,_sum:{total:true},_count:true}):null;
 const dailyScope=discountSalesWhere(principal,today);
 const [discounts,services,paymentSummary]=sales?await Promise.all([
  dailyDiscountTotals(db,dailyScope),
  db.posSale.aggregate({where:dailyScope,_sum:{shippingAmount:true,repairAmount:true},_count:{shippingAmount:true,repairAmount:true}}),
  loadPaymentSummary(salesWhere,{createdAt:{gte:range.gte,lt:range.lt},...(personal?{sale:saleOwner}:locationScope)},personal?principal.id:undefined,locationScope.session),
 ]):[null,null,null];
 const links=[...(routesEnabled?[{title:"Ventas en ruta",text:"Consulta rutas y existencias.",href:"/admin/rutas",permission:ROUTES_USE,icon:"truck"} as const]:[]),{title:'Punto de venta',text:'Abre tu caja y registra la próxima venta.',href:'/admin/pos',permission:'sales.use',icon:'pos'},{title:'Entradas de mercancía',text:'Recibe productos, cantidades y costos.',href:'/admin/entradas',permission:'inventory.manage',icon:'truck'},{title:'Inventario',text:'Consulta existencias y movimientos.',href:'/admin/inventario',permission:'inventory.read',icon:'box'},{title:'Reportes',text:'Analiza ventas, mercancía y arqueos.',href:'/admin/reportes',permission:'reports.read',icon:'chart'},{title:'Productos',text:'Administra precios, categorías y fotos.',href:'/admin/catalogo',permission:'catalog.manage',icon:'tag'},{title:'Empresa y cajas',text:'Organiza tus sucursales y puntos de cobro.',href:'/admin/negocio',permission:'settings.manage',icon:'shop'}];
 return <><div className="page-heading"><div><p className="eyebrow">VISTA GENERAL</p><h1>Hola, {user.name.split(' ')[0]}.</h1><p>Así va tu negocio. ¿Por dónde empezamos?</p></div>{principal.permissions.includes('sales.use')&&<Link href="/admin/pos" className="rounded-lg bg-teal-700 px-4 py-3 text-xs font-semibold text-white inline-flex items-center gap-2"><AdminIcon name="plus" size={16}/>Nueva venta</Link>}</div><div className="dashboard-stats">{sales&&<section className="stat-card"><div className="stat-card-top"><span>{principal.permissions.includes('reports.read')?'Ventas de hoy':'Mis ventas de hoy'}</span><span className="stat-icon"><AdminIcon name="chart" size={18}/></span></div><strong>{money(paymentSummary?.netTotal??sales._sum.total??0)}</strong><small>{sales._count} ventas · {paymentSummary?.refundCount??0} anulaciones · neto de hoy en República Dominicana</small></section>}{discounts&&<Link href="/admin/descuentos" className="stat-card hover:border-teal-600"><div className="stat-card-top"><span>Descuentos de hoy</span><span className="stat-icon amber"><AdminIcon name="tag" size={18}/></span></div><strong>{money(discounts[0]._sum.lineDiscount??0)}</strong><small>{discounts[1]} facturas · {discounts[0]._count} líneas · Ver detalle →</small></Link>}{services&&([
 {field:"shippingAmount",title:"Envíos de hoy",icon:"truck",tipo:"envios"},
 {field:"repairAmount",title:"Reparaciones de hoy",icon:"settings",tipo:"reparaciones"},
] as const).map(({field,title,icon,tipo})=><Link href={`/admin/servicios?tipo=${tipo}&dia=${today}`} className="stat-card hover:border-teal-600" key={field}>
 <div className="stat-card-top"><span>{title}</span><span className="stat-icon blue"><AdminIcon name={icon} size={18}/></span></div>
 <strong>{money(services._sum[field]??0)}</strong>
 <small>{services._count[field]} {services._count[field]===1?"factura":"facturas"} · Ver detalle →</small>
</Link>)}{orders!==null&&<section className="stat-card"><div className="stat-card-top"><span>Pedidos por atender</span><span className="stat-icon amber"><AdminIcon name="receipt" size={18}/></span></div><strong>{orders}</strong><small>Solicitudes nuevas del catálogo</small></section>}</div>{paymentSummary&&<PaymentBreakdown data={paymentSummary} title={principal.permissions.includes("reports.read")?"Pagos de hoy":"Mis cobros de hoy"} params={principal.permissions.includes("reports.read")?new URLSearchParams({from:today,to:today}).toString():undefined}/>}<div className="dashboard-section-heading"><h2>Tu espacio de trabajo</h2><span>Accesos rápidos</span></div><div className="dashboard-actions">{links.filter(l=>principal.permissions.includes(l.permission)).map(l=><Link key={l.href} href={l.href} className="dashboard-action"><div className="action-top"><span className="action-icon"><AdminIcon name={l.icon} size={23}/></span><AdminIcon name="arrow" size={17}/></div><h3>{l.title}</h3><p>{l.text}</p></Link>)}</div><div className="dashboard-note"><AdminIcon name="receipt" size={20}/><p>Las ventas del POS generan comprobantes internos. Puedes consultar su detalle y reimprimirlos desde tus reportes.</p></div></>;
}
