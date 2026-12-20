import type {Prisma,PrismaClient} from "@/generated/client-commercial/client";
import {assertAccess,ROUTES_MODULE,ROUTES_USE,type Principal} from "@/modules/identity/policy";
import {amount,LIMIT,PosError,units} from "@/modules/pos/domain";
import {routeScope} from "./sales";
import {z} from "zod";

const collectionSchema=z.object({
  id:z.uuid(),routeId:z.uuid(),saleId:z.uuid(),operatorId:z.uuid(),
  cents:z.number().int().min(1).max(LIMIT),receivedAt:z.iso.datetime(),
});
export type RouteDebt={id:string;number:number;customerId:string;customerName:string;dueDate:Date;balance:Prisma.Decimal};

export function outstandingDebts(db:PrismaClient,routeId:string){
  return db.$queryRaw<RouteDebt[]>`
    SELECT s.id,s.number,s."customerId",s."customerName",s."dueDate",s.total-s.paid-COALESCE(c.paid,0) AS balance
    FROM "RouteSale" s
    LEFT JOIN LATERAL (
      SELECT SUM(amount) AS paid FROM "RouteCollection" WHERE "saleId"=s.id AND status='APPLIED'
    ) c ON true
    WHERE s."routeId"=${routeId} AND s."dueDate" IS NOT NULL AND s.total>s.paid+COALESCE(c.paid,0)
    ORDER BY s."dueDate",s.number
  `;
}

export async function synchronizeCashCollection(db:PrismaClient,actor:Principal,input:unknown){
  const parsed=collectionSchema.safeParse(input);
  if(!parsed.success)throw new PosError("El cobro guardado tiene datos inválidos.");
  const cash=parsed.data;
  if(cash.operatorId!==actor.id)throw new PosError("Inicia sesión con el usuario que registró el cobro.");
  return db.$transaction(async tx=>{
    assertAccess(actor,ROUTES_USE,{moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:ROUTES_MODULE}}))?.enabled??false});
    const route=await tx.salesRoute.findFirst({where:{id:cash.routeId,...routeScope(actor)},select:{id:true}});
    if(!route)throw new PosError("Tu usuario ya no tiene acceso a esta ruta.");
    await tx.$queryRaw`SELECT id FROM "RouteSale" WHERE id=${cash.saleId} AND "routeId"=${route.id} FOR UPDATE`;
    const invoice=await tx.routeSale.findFirst({where:{id:cash.saleId,routeId:route.id},select:{id:true,total:true,paid:true,dueDate:true}});
    if(!invoice?.dueDate)throw new PosError("No se encontró la factura a crédito de esta ruta.");
    const existing=await tx.routeCollection.findUnique({where:{id:cash.id}});
    if(existing&&(existing.saleId!==invoice.id||existing.receivedById!==actor.id||
      units(existing.amount)!==cash.cents||existing.receivedAt.toISOString()!==cash.receivedAt)){
      throw new PosError("La referencia del cobro ya se usó con otros datos.");
    }
    const sum=await tx.routeCollection.aggregate({where:{saleId:invoice.id,status:"APPLIED"},_sum:{amount:true}});
    const balance=units(invoice.total)-units(invoice.paid)-units(sum._sum.amount??0);
    if(existing)return {id:existing.id,status:existing.status,reason:existing.reason,balance};

    const reason=cash.cents>balance?"El efectivo recibido supera el saldo vigente. Pendiente de conciliación.":null;
    const status=reason?"REVIEW":"APPLIED";
    await tx.routeCollection.create({data:{
      id:cash.id,saleId:invoice.id,receivedById:actor.id,amount:amount(cash.cents),
      status,reason,receivedAt:new Date(cash.receivedAt),
    }});
    await tx.auditEvent.create({data:{
      actorId:actor.id,action:"routes.collection.sync",entity:"RouteCollection",entityId:cash.id,
      metadata:{routeId:route.id,saleId:invoice.id,cents:cash.cents,status},
    }});
    return {id:cash.id,status,reason,balance:reason?balance:balance-cash.cents};
  });
}
