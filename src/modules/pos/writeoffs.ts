import type {PrismaClient} from "@/generated/client-commercial/client";
import {z} from "zod";
import {assertAccess,type Principal} from "@/modules/identity/policy";
import {amount,units,extendedCost,PosError} from "./domain";
import {WRITEOFF_REASONS} from "./writeoff-reasons";
export const writeoffSchema=z.object({key:z.uuid(),productId:z.uuid(),locationId:z.string().min(1),quantity:z.coerce.number().int().min(1).max(1000000),category:z.enum(["DAMAGED","EXPIRED","LOSS","INTERNAL_USE","COUNT","OTHER"]),reason:z.string().trim().min(5).max(300),reference:z.string().trim().max(150).optional().default(""),confirmed:z.literal(true)});
export async function writeOffStock(db:PrismaClient,actor:Principal,input:unknown){
 const data=writeoffSchema.parse(input);
 assertAccess(actor,"inventory.writeoff",{locationId:data.locationId,moduleEnabled:(await db.moduleSetting.findUnique({where:{key:"inventory"}}))?.enabled??false});
 const key="writeoff:"+data.key,reason=`Baja · ${WRITEOFF_REASONS[data.category]}: ${data.reason}`;
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key},0))::text`;
  const previous=await tx.inventoryDocument.findUnique({where:{idempotencyKey:key},include:{movements:true}});
  if(previous){const m=previous.movements[0];if(previous.createdById!==actor.id||previous.reason!==reason||(previous.reference??"")!==data.reference||previous.movements.length!==1||m.productId!==data.productId||m.locationId!==data.locationId||m.quantity!==-data.quantity)throw new PosError("La referencia ya se utilizó para otra baja. Recarga el formulario.");return previous;}
  await tx.location.findFirstOrThrow({where:{id:data.locationId,active:true}});
  await tx.$queryRaw`SELECT "productId" FROM "StockBalance" WHERE "productId"=${data.productId} AND "locationId"=${data.locationId} FOR UPDATE`;
  const balance=await tx.stockBalance.findUnique({where:{productId_locationId:{productId:data.productId,locationId:data.locationId}},include:{product:true}});
  if(!balance||data.quantity>balance.onHand)throw new PosError("La cantidad supera la existencia actual. Actualiza la búsqueda y revisa la baja.");
  const remaining=balance.onHand-data.quantity;
  if(remaining<balance.reserved)throw new PosError("Hay unidades comprometidas en registros previos. Revisa esos registros antes de darles salida.");
  if(balance.averageCost===null)throw new PosError("La mercancía no tiene costo registrado. Define su valoración antes de darla de baja.");
  const value=extendedCost(units(balance.averageCost,4),balance.onHand)-extendedCost(units(balance.averageCost,4),remaining);
  await tx.stockBalance.update({where:{productId_locationId:{productId:data.productId,locationId:data.locationId}},data:{onHand:remaining}});
  const document=await tx.inventoryDocument.create({data:{idempotencyKey:key,type:"ADJUSTMENT",status:"POSTED",reason,reference:data.reference,createdById:actor.id,postedAt:new Date(),movements:{create:{productId:data.productId,locationId:data.locationId,quantity:-data.quantity}}}});
  await tx.journalEntry.create({data:{sourceKey:key,description:`Baja de mercancía · ${balance.product.sku} · ${WRITEOFF_REASONS[data.category]}`,createdById:actor.id,lines:{create:[{account:"5103",debit:amount(value),credit:"0.00"},{account:"1201",debit:"0.00",credit:amount(value)}]}}});
  await tx.auditEvent.create({data:{actorId:actor.id,action:"inventory.writeoff",entity:"InventoryDocument",entityId:document.id,metadata:{productId:data.productId,sku:balance.product.sku,productName:balance.product.name,locationId:data.locationId,quantity:data.quantity,previous:balance.onHand,remaining,unitCost:balance.averageCost.toFixed(4),value:amount(value),category:data.category,reason:data.reason,reference:data.reference}}});
  return document;
 },{timeout:30000});
}
