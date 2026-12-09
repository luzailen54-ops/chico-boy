import Link from "next/link";
import { z } from "zod";
import { db } from "@/infrastructure/database";
import type { Prisma } from "@/generated/client-commercial/client";
import { requirePermission } from "@/modules/identity/access";
import { discountSalesWhere } from "@/modules/pos/daily-discounts";
import { money } from "@/modules/pos/domain";
import { PAYMENT_LABELS } from "@/modules/pos/payment-summary";
import { ListNavigation } from "@/components/list-navigation";
import { pageNumber, pageWindow } from "@/shared/pagination";

const methods=z.enum(["CASH","CARD","TRANSFER","MIXED"]);
const path="/admin/servicios";

export default async function ServiceSales({searchParams}:{searchParams:Promise<{tipo?:string;dia?:string;pago?:string;q?:string;page?:string}>}){
  const actor=await requirePermission("sales.use","sales"), query=await searchParams;
  const tipo=query.tipo==="reparaciones"?"reparaciones":"envios";
  const field=tipo==="envios"?"shippingAmount":"repairAmount";
  const title=tipo==="envios"?"Envíos":"Reparaciones";
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santo_Domingo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const day=z.iso.date().safeParse(query.dia).data??today;
  const payment=methods.safeParse(query.pago).data;
  const term=query.q?.trim().slice(0,150)??"";
  const number=/^#?\d{1,10}$/.test(term)?Number(term.replace("#","")):0;
  const where:Prisma.PosSaleWhereInput={
    ...discountSalesWhere(actor,day),
    [field]:{not:null},
    ...(payment?{paymentMethod:payment}:{}),
    ...(term?{OR:[{customerName:{contains:term,mode:"insensitive"}},...(number>0&&number<=2147483647?[{number}]:[])]}:{}),
  };
  const summary=await db.posSale.aggregate({where,_count:true,_sum:{shippingAmount:true,repairAmount:true}});
  const pagination=pageWindow(summary._count,pageNumber(query.page));
  const sales=await db.posSale.findMany({
    where,
    select:{id:true,number:true,createdAt:true,customerName:true,total:true,paymentMethod:true,shippingAmount:true,repairAmount:true,
      payments:{select:{id:true,method:true,amount:true,bankName:true,reference:true},orderBy:{id:"asc"}},
      session:{select:{register:{select:{name:true,branch:{select:{name:true}}}}}},
    },
    orderBy:[{createdAt:"desc"},{id:"desc"}],skip:pagination.skip,take:pagination.take,
  });
  const stamp=new Intl.DateTimeFormat("es-DO",{timeZone:"America/Santo_Domingo",hour:"2-digit",minute:"2-digit"});
  const input="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3";
  return <>
    <Link href="/admin" className="text-teal-700">← Volver al resumen</Link>
    <h1 className="my-4 text-3xl font-bold">{title} por factura</h1>
    <form className="my-5 flex flex-wrap items-end gap-3">
      <input name="tipo" type="hidden" value={tipo}/>
      <label className="text-sm font-semibold">Fecha<input name="dia" type="date" defaultValue={day} required className={input}/></label>
      <label className="text-sm font-semibold">Pago de la factura<select name="pago" defaultValue={payment??""} className={input}>
        <option value="">Todos</option>
        {methods.options.map(method=><option value={method} key={method}>{PAYMENT_LABELS[method]}</option>)}
      </select></label>
      <label className="grow text-sm font-semibold">Factura o cliente<input name="q" type="search" maxLength={150} defaultValue={term} className={input}/></label>
      <button className="rounded-lg bg-teal-700 px-5 py-3 font-semibold text-white">Filtrar</button>
    </form>
    <div className="my-5 flex flex-wrap items-center gap-4 rounded-xl border bg-white p-4">
      <strong>{money(summary._sum[field]??0)}</strong>
      <span>{summary._count} {summary._count===1?"factura vigente":"facturas vigentes"}</span>
    </div>
    {sales.length?<div className="overflow-x-auto rounded-xl border bg-white">
      <table className="w-full min-w-[43rem] text-left text-sm">
        <thead className="border-b bg-slate-50"><tr>
          <th className="p-3">Factura</th><th className="p-3">Cliente y caja</th>
          <th className="p-3">{tipo==="envios"?"Envío":"Reparación"}</th><th className="p-3">Total factura</th>
          <th className="p-3">Pago de la factura</th>
        </tr></thead>
        <tbody>{sales.map(sale=><tr key={sale.id} className="border-b align-top last:border-0">
          <td className="p-3"><Link href={`/admin/pos/ventas/${sale.id}`} className="font-semibold text-teal-700 underline">#{sale.number}</Link><small className="block text-slate-600">{stamp.format(sale.createdAt)}</small></td>
          <td className="p-3"><strong>{sale.customerName}</strong><small className="block text-slate-600">{sale.session.register.branch.name} · {sale.session.register.name}</small></td>
          <td className="p-3 font-semibold">{money(sale[field])}</td>
          <td className="p-3">{money(sale.total)}</td>
          <td className="p-3">
            <strong>{PAYMENT_LABELS[sale.paymentMethod]??sale.paymentMethod}</strong>
            <ul className="mt-1 space-y-1 text-xs text-slate-600">{sale.payments.map(part=><li key={part.id}>
              {PAYMENT_LABELS[part.method]??part.method} {money(part.amount)}{part.bankName?` · ${part.bankName}`:""}{part.reference?` · Ref. ${part.reference}`:""}
            </li>)}</ul>
          </td>
        </tr>)}</tbody>
      </table>
    </div>:<p className="my-5 rounded-xl border bg-white p-5">No hay facturas con este servicio para la selección.</p>}
    {sales.some(sale=>sale.paymentMethod==="MIXED")&&<p className="my-4 text-sm text-slate-600">En pagos mixtos, el desglose corresponde a toda la factura. El sistema registra el pago por comprobante.</p>}
    <ListNavigation path={path} query={{tipo,dia:day,pago:payment,q:term}} {...pagination} total={summary._count} label="facturas"/>
  </>;
}
