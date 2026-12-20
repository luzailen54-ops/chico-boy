import Link from "next/link";
import {db} from "@/infrastructure/database";
import type {Principal} from "@/modules/identity/policy";
import {invoiceStatus,invoiceVisibility} from "@/modules/pos/invoice-visibility";

export async function InvoiceActivity({actor}:{actor:Principal}){
  const since=new Date(Date.now()-7*24*60*60*1000);
  const owned={AND:[invoiceVisibility(actor),{OR:[
    {createdById:actor.id},{correctionRoot:{original:{createdById:actor.id}}},
  ]}]};
  const [adjustments,edits]=await Promise.all([
    db.saleCancellation.findMany({
      where:{sale:owned,createdById:{not:actor.id},createdAt:{gte:since}},
      include:{createdBy:{select:{name:true}},sale:{select:{id:true,number:true,correctedBy:{select:{id:true,number:true}}}}},
      orderBy:[{createdAt:"desc"},{id:"desc"}],take:5,
    }),
    db.posSale.findMany({
      where:{...owned,receiptEditedAt:{gte:since},cancellation:null},
      select:{id:true,number:true,receiptEditedAt:true},
      orderBy:[{receiptEditedAt:"desc"},{id:"desc"}],take:5,
    }),
  ]);
  const entries=[
    ...adjustments.map(change=>({
      key:change.id,date:change.createdAt,sale:change.sale,status:invoiceStatus({cancellation:change}),
      detail:change.createdBy.name,reason:change.reason,replacement:change.sale.correctedBy,
    })),
    ...edits.map(sale=>({
      key:sale.id,date:sale.receiptEditedAt!,sale,status:"Datos del comprobante editados",
      detail:null,reason:null,replacement:null,
    })),
  ].sort((a,b)=>b.date.getTime()-a.date.getTime()).slice(0,5);
  if(entries.length===0)return null;
  const time=new Intl.DateTimeFormat("es-DO",{dateStyle:"short",timeStyle:"short",timeZone:"America/Santo_Domingo"});
  return <details className="my-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
    <summary className="cursor-pointer font-semibold text-slate-800">
      Cambios recientes en tus facturas <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs">{entries.length}</span>
    </summary>
    <ul className="mt-2 divide-y divide-amber-200">
      {entries.map(entry=><li key={entry.key} className="py-2">
        <Link className="font-medium text-teal-800 underline" href={`/admin/pos/ventas/${entry.sale.id}`}>Factura #{entry.sale.number}</Link>
        <span> · {entry.status}</span>
        <p className="text-sm text-slate-600">{time.format(entry.date)}{entry.detail&&` · ${entry.detail}`}</p>
        {entry.reason&&<p className="text-sm text-slate-700">{entry.reason}</p>}
        {entry.replacement&&<Link className="text-sm text-teal-800 underline" href={`/admin/pos/ventas/${entry.replacement.id}`}>Ver reemplazo #{entry.replacement.number}</Link>}
      </li>)}
    </ul>
  </details>;
}
