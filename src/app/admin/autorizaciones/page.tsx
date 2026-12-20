import { db } from "@/infrastructure/database";
import {COST_READ} from "@/modules/identity/module-access";
import { requirePermission } from "@/modules/identity/access";
import Link from "next/link";
import { ListNavigation } from "@/components/list-navigation";
import type { ApprovalPayload } from "@/modules/pos/approvals";
import { pageNumber, pageWindow } from "@/shared/pagination";
import { SALE_SERVICES, money, amount, units } from "@/modules/pos/domain";
import { decideApprovalAction } from "./actions";
import { DrawerRequests } from "./drawer-requests";

export default async function Approvals({searchParams}:{searchParams:Promise<{error?:string;q?:string;page?:string;view?:string}>}){
 const actor=await requirePermission("sales.use","sales"),q=await searchParams;
 const canApprove=actor.permissions.includes("sales.approve");
 const scope=actor.permissions.includes("inventory.all")?{}:{locationId:{in:actor.locationIds}};
 const now=new Date(),issued=q.view==="emitidas";
 const term=q.q?.trim().slice(0,150)??"";
 const number=/^#?\d{1,10}$/.test(term)?Number(term.replace("#","")):0;
 const where={
  AND:[
   {OR:[{requestedById:actor.id},...(canApprove?[{...scope,OR:[{assignedToId:actor.id},{assignedToId:null}]}]:[])]},
   ...(issued?[{sale:{isNot:null}}]:[{sale:{is:null},usedAt:null,expiresAt:{gt:now},OR:[
    {status:"PENDING"},
    {requestedById:actor.id,status:{in:["APPROVED","ADJUSTED"]}},
   ]}]),
   ...(term?[{OR:[{reason:{contains:term,mode:"insensitive" as const}},{saleKey:{contains:term,mode:"insensitive" as const}},...(number>0&&number<=2147483647?[{sale:{number}}]:[])]}]:[]),
  ],
 };
 const total=await db.priceApproval.count({where}),window=pageWindow(total,pageNumber(q.page));
 const requests=await db.priceApproval.findMany({where,include:{sale:{select:{id:true,number:true}}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:window.skip,take:window.take});
 const userIds=[...new Set(requests.flatMap(r=>[r.requestedById,r.assignedToId,r.approvedById]).filter((id):id is string=>!!id))];
 const users=new Map((await db.user.findMany({where:{id:{in:userIds}},select:{id:true,name:true}})).map(user=>[user.id,user.name]));
 return <>
  <h1 className="text-3xl font-bold">Autorizaciones</h1>
  {q.error&&<p role="alert" className="my-4 text-red-700">{q.error}</p>}
  <DrawerRequests actor={actor}/>
  <h2 className="mt-6 text-xl font-bold">Solicitudes de precio</h2>
  <div className="my-3 flex flex-wrap gap-3">
   <Link href="/admin/autorizaciones" aria-current={!issued?"page":undefined} className={!issued?"rounded-lg bg-teal-700 px-4 py-2 text-white":"rounded-lg border px-4 py-2 text-teal-700"}>En curso</Link>
   <Link href="/admin/autorizaciones?view=emitidas" aria-current={issued?"page":undefined} className={issued?"rounded-lg bg-teal-700 px-4 py-2 text-white":"rounded-lg border px-4 py-2 text-teal-700"}>Facturas emitidas</Link>
  </div>
  <p className="my-3 text-slate-600">{issued?"Aquí aparecen las autorizaciones que se usaron en una factura guardada.":"Las solicitudes en curso corresponden a tickets sin emitir."}</p>
  <form className="my-5 flex flex-wrap items-end gap-3">
   {issued&&<input type="hidden" name="view" value="emitidas"/>}
   <label className="grow text-sm font-semibold">Buscar<input name="q" type="search" defaultValue={term} placeholder={issued?"Número de factura, motivo o referencia":"Motivo o referencia"} maxLength={150} className="mt-2 block w-full rounded-lg border border-slate-300 p-3"/></label>
   <button className="rounded-lg bg-teal-700 px-5 py-3 font-semibold text-white">Buscar</button>
  </form>
  <div className="my-6 space-y-5">{requests.map(request=>{
   const payload=request.payload as unknown as ApprovalPayload;
   const active=request.status==="PENDING"&&request.expiresAt>now;
   const canRespond=canApprove&&active&&request.requestedById!==actor.id;
   const status=request.sale?"Usada en factura":request.status==="APPROVED"?"Precio aprobado · sin emitir":request.status==="ADJUSTED"?"Ajuste enviado · sin emitir":"Pendiente de revisión";
   return <section key={request.id} className="rounded-xl border border-slate-200 bg-white p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
     <div><h2 className="text-lg font-bold">{payload.customer||"Consumidor"}</h2><p className="text-sm text-slate-600">Solicita {users.get(request.requestedById)??"Usuario"}{request.assignedToId?` · Para ${users.get(request.assignedToId)??"Autorizador"}`:""}</p></div>
     <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium">{status}</span>
    </div>
    {request.sale&&<Link href={`/admin/pos/ventas/${request.sale.id}`} className="mt-3 inline-block font-semibold text-teal-700 underline">Abrir factura #{request.sale.number}</Link>}
    <p className="my-3 text-sm"><strong>Motivo</strong> {request.reason}</p>
    <form action={decideApprovalAction}>
     <input type="hidden" name="id" value={request.id}/>
     <div className="overflow-x-auto">
      <table className="w-full min-w-[42rem] text-left text-sm">
       <thead><tr className="border-b"><th className="p-2">Producto</th><th className="p-2">Cant.</th><th className="p-2">Solicitado / ud.</th><th className="p-2">Autorizado / ud.</th><th className="p-2">Mínimo / ud.</th><th className="p-2">Importe</th>{canRespond&&<th className="p-2">Ajuste / ud.</th>}</tr></thead>
       <tbody>{payload.items?.map((item,index)=>{
        const issues=item.issues??(item.discountRequestedOverride?["Descuento manual fuera de regla"]:[]);
        return <tr className={issues.length?"border-b bg-amber-50":"border-b"} key={item.productId??index}>
         <td className="p-2"><strong>{item.name??item.sku}</strong>{issues.length>0&&<p className="text-xs font-semibold text-amber-900">{issues.join(" · ")}</p>}</td>
         <td className="p-2">{item.quantity}</td><td className="p-2">RD$ {item.requestedUnitPrice??item.unitPrice}</td>
         <td className="p-2">{item.authorizedUnitPrice?`RD$ ${item.authorizedUnitPrice}`:"—"}</td>
         <td className="p-2">{actor.permissions.includes(COST_READ)&&item.minimumPrice?`RD$ ${item.minimumPrice}`:"—"}</td>
         <td className="p-2">RD$ {item.lineTotal}</td>
         {canRespond&&<td className="p-2">{issues.length>0&&payload.draft&&<input type="number" name={`price_${item.productId}`} min="0.01" step="0.01" placeholder="Opcional" aria-label={`Precio ajustado para ${item.name}`} className="w-28 rounded border p-2"/>}</td>}
        </tr>;
       })}</tbody>
      </table>
     </div>
     {SALE_SERVICES.map(({field,label})=>payload[field]!==undefined&&<p className="mt-2 text-right text-sm" key={field}>{label} {money(payload[field])}</p>)}
     <p className="my-3 text-right text-sm">
      <strong>Total del ticket</strong>{" "}
      {money(amount((payload.items??[]).reduce((sum,item)=>sum+units(item.lineTotal??0),0)+units(payload.shippingAmount??0)+units(payload.repairAmount??0)))}
     </p>
     {canRespond&&<div className="mt-4 flex flex-wrap gap-3">
      <button name="decision" value="approve" formNoValidate className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Aprobar precios solicitados</button>
      <button name="decision" value="adjust" className="rounded-lg border border-teal-600 px-4 py-2 text-teal-800">Enviar ajuste</button>
      <button name="decision" value="reject" formNoValidate className="rounded-lg border border-red-300 px-4 py-2 text-red-700">Rechazar</button>
     </div>}
    </form>
    <p className="mt-3 text-xs text-slate-600">Referencia {request.saleKey}{request.approvedById?` · Atendió ${users.get(request.approvedById)??"Autorizador"}`:""}</p>
   </section>;
  })}</div>{!requests.length&&<p>{issued?"No hay facturas emitidas con autorización para esta búsqueda.":"No hay solicitudes en curso."}</p>}<ListNavigation path="/admin/autorizaciones" query={q} {...window} total={total} label={issued?"autorizaciones usadas":"solicitudes"}/>
 </>;
}
