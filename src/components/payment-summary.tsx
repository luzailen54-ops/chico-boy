import Link from "next/link";
import type { PaymentSummary } from "@/modules/pos/payment-summary";
import { money } from "@/modules/pos/domain";

export function PaymentBreakdown({data,params,active="",title="Resumen de pagos del período"}:{data:PaymentSummary;params?:string;active?:string;title?:string}){
 function href(method:string,type="sales"){const q=new URLSearchParams(params);q.set("type",type);if(method)q.set("payment",method);else q.delete("payment");return `/admin/reportes?${q}`;}
 return <section className="my-6 rounded-xl border border-slate-200 bg-white p-5" aria-label={title}>
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">{title}</h2>{params!==undefined&&<Link href={href("")} className="text-sm font-semibold text-teal-700">Ver todas las ventas</Link>}</div>
  <p className="mt-2 text-sm text-slate-500">Ventas por tipo de pago. Cada venta mixta se cuenta una sola vez. Las anulaciones se descuentan en la fecha en que se registran.{params!==undefined&&" Selecciona una tarjeta para filtrar el detalle."}</p>
  <div className="my-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{data.sales.map(s=>{
   const content=<><span className="font-semibold">{s.label}</span><strong className="my-2 block text-2xl">{s.count} <span className="text-sm font-normal">ventas</span></strong><span>Neto: {money(s.netTotal)}</span><small className="mt-2 block">{s.cancelledCount} anulaciones · {money(s.refunded)} devueltos</small>{active===s.method&&<span className="mt-2 block text-xs font-bold">Filtro activo</span>}</>;
   const cls=`block rounded-xl border p-4 ${active===s.method?"border-teal-700 bg-teal-50 text-teal-900":"border-slate-200 bg-slate-50"}`;
   return params!==undefined?<Link key={s.method} href={href(s.method)} className={cls} aria-current={active===s.method?"true":undefined}>{content}</Link>:<div key={s.method} className={cls}>{content}</div>;
  })}</div>
  {(Number(data.advanceReceived)>0||Number(data.advanceRefunded)>0)&&<p className="my-3 rounded-lg bg-teal-50 p-3 text-sm">Anticipos recibidos: {money(data.advanceReceived)} · Anticipos devueltos: {money(data.advanceRefunded)}. Se incluyen en cobros; no son ventas hasta la entrega.</p>}<h3 className="font-bold">Cobros netos para el cuadre{active?" · ventas filtradas":""}</h3>
  <div className="my-3 grid gap-3 md:grid-cols-3">{data.payments.map(p=><div key={p.method} className="rounded-lg border border-slate-200 p-3"><p className="text-sm text-slate-500">{p.method==="CASH"?"Efectivo neto recibido":p.label}</p><strong className="text-xl">{money(p.total)}</strong><small className="mt-1 block text-slate-500">Cobrado {money(p.received)} · Devuelto {money(p.refunded)}</small></div>)}</div>
  <p className="text-sm text-slate-500">Incluye pagos mixtos y anticipos de apartados cobrados en el período, menos sus devoluciones. Aplicar anticipos a una factura no suma un nuevo cobro. El efectivo ya descuenta la devuelta. No incluye el fondo inicial; para cerrar y comparar con el dinero contado, utiliza el arqueo de caja.</p>
  {params!==undefined&&<div className="mt-3 flex flex-wrap gap-5 text-sm font-semibold text-teal-700"><Link href={href(active,"payments")}>Ver cobros y bancos →</Link><Link href={href("","cash")}>Ver arqueos de caja →</Link></div>}
 </section>;
}
