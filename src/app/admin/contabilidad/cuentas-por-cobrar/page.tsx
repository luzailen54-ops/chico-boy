import Link from "next/link";
import {Prisma} from "@/generated/client-commercial/client";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {money} from "@/modules/pos/domain";
import {ListNavigation} from "@/components/list-navigation";
import {pageNumber,pageWindow} from "@/shared/pagination";

export default async function CreditAccounts({searchParams}:{searchParams:Promise<{page?:string}>}) {
  const actor=await requirePermission("accounting.read","accounting");
  const q=await searchParams;
  const scope=actor.permissions.includes("inventory.all")?Prisma.empty:actor.locationIds.length
    ?Prisma.sql`AND r."locationId" IN (${Prisma.join(actor.locationIds)})`:Prisma.sql`AND FALSE`;
  const pending=Prisma.sql`
    FROM "PosSale" sale
    JOIN "CashSession" session ON session.id=sale."sessionId"
    JOIN "CashRegister" r ON r.id=session."registerId"
    LEFT JOIN LATERAL (
      SELECT COALESCE(SUM(amount),0) AS paid FROM "CreditCollection" WHERE "saleId"=sale.id
    ) collections ON true
    WHERE sale."paymentMethod"='CREDIT' AND sale.total>collections.paid+sale."creditCarriedAmount"
      AND NOT EXISTS (SELECT 1 FROM "SaleCancellation" WHERE "saleId"=sale.id) ${scope}
  `;
  const [count]=await db.$queryRaw<{total:bigint}[]>`SELECT count(*) AS total ${pending}`;
  const window=pageWindow(Number(count.total),pageNumber(q.page));
  const rows=await db.$queryRaw<{id:string;number:number;customerName:string;creditDueDate:Date;balance:Prisma.Decimal}[]>`
    SELECT sale.id,sale.number,sale."customerName",sale."creditDueDate",sale.total-collections.paid-sale."creditCarriedAmount" AS balance
    ${pending}
    ORDER BY sale."creditDueDate",sale.number
    LIMIT ${window.take} OFFSET ${window.skip}
  `;
  return <>
    <Link href="/admin/contabilidad" className="text-teal-700">Volver a Contabilidad</Link>
    <h1 className="my-5 text-3xl font-bold">Cuentas por cobrar</h1>
    {!rows.length?<p>No hay facturas a crédito con saldo pendiente.</p>:<div className="overflow-x-auto"><table className="w-full text-left">
      <thead><tr><th>Factura</th><th>Cliente</th><th>Vencimiento</th><th>Saldo pendiente</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.id} className="border-t">
        <td className="py-3"><Link className="text-teal-700" href={`/admin/pos/ventas/${row.id}`}>#{row.number}</Link></td>
        <td>{row.customerName}</td><td>{row.creditDueDate.toLocaleDateString("es-DO",{timeZone:"UTC"})}</td><td>{money(row.balance)}</td>
      </tr>)}</tbody>
    </table></div>}
    <ListNavigation path="/admin/contabilidad/cuentas-por-cobrar" query={q} {...window} total={Number(count.total)} label="facturas"/>
  </>;
}
