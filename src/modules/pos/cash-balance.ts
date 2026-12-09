import type {Prisma} from "@/generated/client-commercial/client";
import {units} from "./domain";
export async function cashExpected(tx:Pick<Prisma.TransactionClient,"$queryRaw">,sessionId:string){
 const [row]=await tx.$queryRaw<{total:Prisma.Decimal|null}[]>`SELECT cash_session_expected(${sessionId}) AS total`;
 if(row?.total==null)throw new Error("No se encontró la sesión de caja.");
 return units(row.total);
}
