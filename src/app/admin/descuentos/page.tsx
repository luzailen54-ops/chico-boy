import Link from "next/link";
import { z } from "zod";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { dailyDiscountTotals, discountSalesWhere } from "@/modules/pos/daily-discounts";
import { money } from "@/modules/pos/domain";
import { pageNumber, pageWindow } from "@/shared/pagination";
import { ListNavigation } from "@/components/list-navigation";

export default async function DailyDiscounts({searchParams}:{searchParams:Promise<{day?:string;q?:string;page?:string}>}) {
  const actor = await requirePermission("sales.use", "sales");
  const query = await searchParams;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone:"America/Santo_Domingo", year:"numeric", month:"2-digit", day:"2-digit" }).format(new Date());
  const day = z.iso.date().safeParse(query.day).data ?? today;
  const term = query.q?.trim().slice(0,150) ?? "";
  const invoice = /^#?\d{1,10}$/.test(term) ? Number(term.replace("#","")) : 0;
  const sale = discountSalesWhere(actor, day);
  const where = {
    sale, lineDiscount:{gt:0},
    ...(term?{OR:[
      {name:{contains:term,mode:"insensitive" as const}},
      {sku:{contains:term,mode:"insensitive" as const}},
      ...(invoice>0&&invoice<=2147483647?[{sale:{number:invoice}}]:[]),
    ]}:{}),
  };
  const [[summary, invoices], total] = await Promise.all([
    dailyDiscountTotals(db,sale),
    term ? db.posSaleItem.count({where}) : Promise.resolve(null),
  ]);
  const count = total ?? summary._count;
  const window = pageWindow(count, pageNumber(query.page));
  const rows = await db.posSaleItem.findMany({
    where,
    include:{sale:{select:{id:true,number:true,createdAt:true,createdById:true,session:{select:{register:{select:{name:true}}}}}}},
    orderBy:[{sale:{createdAt:"desc"}},{id:"desc"}],
    skip:window.skip,take:window.take,
  });
  const users = new Map((await db.user.findMany({where:{id:{in:[...new Set(rows.map(row=>row.sale.createdById))]}},select:{id:true,name:true}})).map(user=>[user.id,user.name]));
  const stamp = new Intl.DateTimeFormat("es-DO",{timeZone:"America/Santo_Domingo",hour:"2-digit",minute:"2-digit"});
  const field = "mt-1 block w-full rounded-lg border border-slate-300 bg-white p-3";
  return <>
    <Link href="/admin" className="text-teal-700">← Volver al panel</Link>
    <h1 className="my-4 text-3xl font-bold">Descuentos del día</h1>
    <p className="text-slate-600">Descuentos registrados por producto en facturas vigentes. Las facturas anuladas o sustituidas quedan fuera del total.</p>
    <div className="my-5 flex flex-wrap gap-4 rounded-xl border bg-white p-4">
      <strong>{money(summary._sum.lineDiscount??0)} en descuentos</strong>
      <span>{invoices} facturas · {summary._count} líneas con descuento</span>
    </div>
    <form className="my-5 flex flex-wrap items-end gap-3">
      <label className="text-sm font-medium">Fecha<input name="day" type="date" defaultValue={day} required className={field}/></label>
      <label className="grow text-sm font-medium">Factura, producto o código<input name="q" type="search" defaultValue={term} maxLength={150} className={field}/></label>
      <button className="rounded-lg bg-teal-700 px-5 py-3 font-bold text-white">Filtrar</button>
    </form>
    {rows.length?<div className="overflow-x-auto rounded-xl border bg-white">
      <table className="w-full min-w-[48rem] text-left text-sm">
        <thead><tr className="border-b bg-slate-50"><th className="p-3">Factura</th><th className="p-3">Producto</th><th className="p-3">Caja y usuario</th><th className="p-3">Cant.</th><th className="p-3">Precio / ud.</th><th className="p-3">Descuento</th><th className="p-3">Importe final</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.id} className="border-b last:border-0">
          <td className="p-3"><Link href={`/admin/pos/ventas/${row.sale.id}`} className="font-semibold text-teal-700 underline">#{row.sale.number}</Link><small className="block">{stamp.format(row.sale.createdAt)}</small></td>
          <td className="p-3"><strong>{row.name}</strong><small className="block">{row.sku}</small></td>
          <td className="p-3">{row.sale.session.register.name}<small className="block">{users.get(row.sale.createdById)??"Usuario"}</small></td>
          <td className="p-3">{row.quantity}</td><td className="p-3">{money(row.unitPrice)}</td>
          <td className="p-3 font-semibold">{money(row.lineDiscount)}</td><td className="p-3">{money(row.lineTotal)}</td>
        </tr>)}</tbody>
      </table>
    </div>:<p className="my-5 rounded-xl border bg-white p-5">No hay descuentos para esta selección.</p>}
    <ListNavigation path="/admin/descuentos" query={{day,q:term}} {...window} total={count} label="líneas con descuento"/>
  </>;
}
