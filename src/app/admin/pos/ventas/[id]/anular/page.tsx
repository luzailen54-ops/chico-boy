import {AccessError} from "@/shared/errors";
import Link from "next/link";
import {randomUUID} from "node:crypto";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {CancellationFields} from "@/components/cancellation-fields";
import {money} from "@/modules/pos/domain";
import {CreditDisposition} from "../credit-disposition";
import {cancelSaleAction} from "./actions";
export default async function Cancel({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{error?:string}>}){
 let actor;try{actor=await requirePermission("sales.cancel","sales");}catch(e){if(e instanceof AccessError)return <p>Necesitas permiso para anular o corregir facturas. Solicítalo al administrador.</p>;throw e;}
 const {id}=await params,q=await searchParams,sale=await db.posSale.findFirst({where:{id,...(actor.permissions.includes("inventory.all")?{}:{session:{register:{locationId:{in:actor.locationIds}}}})},include:{cancellation:true,items:true,payments:true,session:{include:{register:true}}}});
 if(!sale)return <p>No se encontró una factura autorizada.</p>;if(sale.cancellation)return <><p>La factura ya está anulada o corregida.</p><Link href={`/admin/pos/ventas/${id}`}>Ver comprobante</Link></>;
 const credit=sale.paymentMethod==="CREDIT";
 const session=credit?sale.session:await db.cashSession.findFirst({where:{openedById:actor.id,closedAt:null},include:{register:true}});
 return <><Link className="text-teal-700" href={`/admin/pos/ventas/${id}`}>← Volver a la factura</Link><h1 className="my-4 text-3xl font-bold">Anular factura #{sale.number}</h1>{q.error&&<p role="alert" className="my-4 text-red-700">{q.error}</p>}<p>{sale.customerName} · {money(sale.total)} · {sale.session.register.name}</p><ul className="my-4">{sale.items.map(i=><li key={i.id}>{i.quantity} × {i.sku} · {i.name}</li>)}</ul>{!session?<p className="my-5">Abre tu propia caja desde <Link className="text-teal-700" href="/admin/pos">Punto de venta</Link> y regresa a esta factura para registrar la devolución.</p>:session.register.branchId!==sale.session.register.branchId?<p className="my-5 text-red-700">Tu caja debe pertenecer a la misma sucursal de la factura.</p>:<form action={cancelSaleAction}>{credit?<p>Se cancela el saldo por cobrar. Si hay abonos, indica qué harás con ese dinero.</p>:<p>La devolución se registra en tu caja abierta: <strong>{session.register.name}</strong>.</p>}<CancellationFields hasMerchandise={sale.items.length>0} saleId={id} saleNumber={sale.number} total={sale.total.toFixed(2)} payments={sale.payments.map(p=>({id:p.id,method:p.method,amount:p.amount.toFixed(2),bankName:p.bankName}))} sessionId={session.id} requestKey={randomUUID()}/>{credit&&<CreditDisposition saleId={id}/>}<button className="rounded-lg bg-red-700 px-5 py-3 font-bold text-white">{credit?"Anular factura a crédito":"Anular factura y registrar devolución"}</button></form>}</>;
}
