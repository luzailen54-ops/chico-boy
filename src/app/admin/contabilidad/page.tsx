import {expenseCategories} from "@/modules/pos/treasury";
import Link from "next/link";
import {ListNavigation,ListSearch} from "@/components/list-navigation";
import {pageNumber,pageWindow} from "@/shared/pagination";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { dateRange,ACCOUNTS,money,PosError } from "@/modules/pos/domain";
export default async function Accounting({searchParams}:{searchParams:Promise<{from?:string;to?:string;q?:string;page?:string}>}){
 await requirePermission("accounting.read","accounting");const q=await searchParams;let range;
 try{range=dateRange(q.from,q.to);}catch(e){if(e instanceof PosError)return <p role="alert">{e.message}</p>;throw e;}
 const where={createdAt:{gte:range.gte,lt:range.lt},...(q.q?{description:{contains:q.q.slice(0,150),mode:"insensitive" as const}}:{})},total=await db.journalEntry.count({where}),window=pageWindow(total,pageNumber(q.page));
 const [entries,totals]=await Promise.all([db.journalEntry.findMany({where,include:{lines:true},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:window.skip,take:window.take}),db.journalLine.groupBy({by:["account"],where:{entry:where},_sum:{debit:true,credit:true}})]);
 const treasuryNames=new Map((await db.treasuryAccount.findMany({select:{id:true,name:true}})).map(account=>[`tesoreria:${account.id}`,account.name]));
 const label=(code:string)=>treasuryNames.get(code)??ACCOUNTS[code]??expenseCategories[code.replace(/^gasto:/,"") as keyof typeof expenseCategories]??code;
 const f="mt-2 w-full rounded-lg border border-slate-300 bg-white p-3";
 return <>
 <h1 className="text-3xl font-bold">Contabilidad interna · diario y movimientos</h1>
 <nav aria-label="Accesos de Contabilidad" className="my-5 flex flex-wrap gap-3">
  <Link href="/admin/contabilidad/tesoreria" className="inline-flex min-h-12 items-center justify-center rounded-lg bg-teal-700 px-5 font-bold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">Abrir Tesorería</Link>
  <Link href="/admin/contabilidad/cuentas-por-cobrar" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-teal-700 bg-white px-5 font-bold text-teal-800 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700">Cuentas por cobrar</Link>
  <Link href="/admin/entradas?pending=1#entradas-registradas" className="inline-flex min-h-12 items-center justify-center rounded-lg border border-teal-700 bg-white px-5 font-bold text-teal-800 hover:bg-teal-50">Compras por pagar</Link>
 </nav>
 <p className="my-4 text-slate-500">Asientos de ventas, costo de ventas, compras, pagos a proveedores, bajas de mercancía y valoración inicial. Importes en DOP.</p><form className="my-6 grid gap-4 md:grid-cols-3"><label>Desde<input name="from" type="date" required defaultValue={range.from} className={f}/></label><label>Hasta<input name="to" type="date" required defaultValue={range.to} className={f}/></label><label>Buscar asiento<input name="q" defaultValue={q.q} placeholder="Descripción" className={f}/></label><button className="self-end rounded-lg bg-teal-700 p-3 font-bold text-white">Consultar</button></form>
 <h2 className="text-xl font-bold">Movimientos por cuenta del período</h2><div className="overflow-x-auto"><table className="my-5 w-full text-left"><thead><tr><th className="p-3">Cuenta</th><th>Débito</th><th>Crédito</th></tr></thead><tbody>{totals.map(t=><tr key={t.account} className="border-t border-slate-200"><td className="p-3">{label(t.account)}</td><td>{money(t._sum.debit)}</td><td>{money(t._sum.credit)}</td></tr>)}</tbody></table></div><h2 className="mt-8 text-xl font-bold">Asientos del período</h2><div className="my-5 space-y-4">{entries.map(e=><details key={e.id} className="rounded-lg bg-white p-4"><summary>{e.createdAt.toLocaleString("es-DO",{timeZone:"America/Santo_Domingo"})} · {e.description}</summary><table className="mt-4 w-full text-left"><thead><tr><th>Cuenta</th><th>Débito</th><th>Crédito</th></tr></thead><tbody>{e.lines.map(l=><tr key={l.id}><td>{label(l.account)}</td><td>{money(l.debit)}</td><td>{money(l.credit)}</td></tr>)}</tbody></table></details>)}</div><ListNavigation path="/admin/contabilidad" query={{...q,from:range.from,to:range.to}} {...window} total={total} label="asientos"/></>;
}
