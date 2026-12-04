import type {Prisma} from "@/generated/client-commercial/client";
import {units} from "./domain";
export async function cashExpected(tx:Pick<Prisma.TransactionClient,"cashSession"|"posPayment"|"saleRefund"|"layawayPayment"|"layawayRefund">,sessionId:string){
 const [session,sales,refunds,advances,advanceRefunds]=await Promise.all([tx.cashSession.findUniqueOrThrow({where:{id:sessionId}}),tx.posPayment.aggregate({where:{sale:{sessionId},method:"CASH",fromLayaway:false},_sum:{amount:true}}),tx.saleRefund.aggregate({where:{cancellation:{sessionId},method:"CASH"},_sum:{amount:true}}),tx.layawayPayment.aggregate({where:{sessionId,method:"CASH"},_sum:{amount:true}}),tx.layawayRefund.aggregate({where:{cancellation:{sessionId},method:"CASH"},_sum:{amount:true}})]);
 return units(session.openingAmount)+units(sales._sum.amount??0)-units(refunds._sum.amount??0)+units(advances._sum.amount??0)-units(advanceRefunds._sum.amount??0);
}
