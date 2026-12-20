import {createHash} from "node:crypto";
import type {Prisma,PrismaClient} from "@/generated/client-commercial/client";
import {assertAccess,ROUTES_MANAGE,ROUTES_MODULE,ROUTES_USE,type Principal} from "@/modules/identity/policy";
import {amount,LIMIT,PosError,roundedDivide,units} from "@/modules/pos/domain";
import {z} from "zod";

export function routeScope(actor:Principal):Prisma.SalesRouteWhereInput {
  return {active:true,...(actor.permissions.includes(ROUTES_MANAGE)?{}:{users:{some:{userId:actor.id}}})};
}

export function routeUnitPrice(storePrice:unknown,markup:unknown,fixedPrice:unknown):number {
  if(fixedPrice!=null)return units(fixedPrice);
  return roundedDivide(BigInt(units(storePrice))*BigInt(10000+units(markup)),10000n);
}

const checkoutSchema=z.object({
  key:z.uuid(),routeId:z.uuid(),customerId:z.uuid(),
  items:z.array(z.object({productId:z.uuid(),quantity:z.number().int().min(1).max(9999999),price:z.string()})).min(1).max(100),
  terms:z.enum(["PAID","CREDIT"]),
  deposit:z.string().trim().max(20),
  method:z.enum(["CASH","TRANSFER"]),
  reference:z.string().trim().max(100),
  dueDate:z.union([z.literal(""),z.iso.date()]),
});

export const routeSaleItems=z.array(z.object({
  sku:z.string(),name:z.string(),quantity:z.number(),unitPrice:z.string(),total:z.string(),
}));

export async function issueRouteSale(db:PrismaClient,actor:Principal,input:unknown) {
  const parsed=checkoutSchema.safeParse(input);
  if(!parsed.success)throw new PosError("Selecciona el cliente, los productos y las condiciones de pago.");
  const sale=parsed.data;
  const ids=sale.items.map(item=>item.productId);
  if(new Set(ids).size!==ids.length)throw new PosError("Cada producto debe aparecer una sola vez.");
  const fingerprint=createHash("sha256").update(JSON.stringify(sale)).digest("hex");
  return db.$transaction(async tx=>{
    assertAccess(actor,ROUTES_USE,{moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:ROUTES_MODULE}}))?.enabled??false});
    await tx.$queryRaw`SELECT id FROM "SalesRoute" WHERE id=${sale.routeId} FOR UPDATE`;
    const route=await tx.salesRoute.findFirst({where:{id:sale.routeId,...routeScope(actor)}});
    if(!route)throw new PosError("La ruta no está disponible para tu usuario.");
    const existing=await tx.routeSale.findUnique({where:{key:sale.key}});
    if(existing){
      if(existing.sellerId!==actor.id||existing.requestHash!==fingerprint)throw new PosError("La referencia ya fue utilizada para otra factura.");
      return existing;
    }
    const customer=await tx.customer.findFirst({where:{id:sale.customerId,active:true},select:{id:true,name:true}});
    if(!customer)throw new PosError("Selecciona un cliente activo.");
    const stock=await tx.routeProduct.findMany({
      where:{routeId:route.id,productId:{in:ids},product:{active:true,currency:"DOP"}},
      include:{product:{select:{sku:true,name:true,price:true}}},
    });
    const stockByProduct=new Map(stock.map(item=>[item.productId,item]));
    let total=0;
    const items=sale.items.map(item=>{
      const current=stockByProduct.get(item.productId);
      if(!current)throw new PosError("Un producto ya no está disponible en esta ruta.");
      if(current.quantity<item.quantity)throw new PosError(`${current.product.name}: quedan ${current.quantity} unidades en ruta.`);
      const price=routeUnitPrice(current.product.price,route.markupPercent,current.routePrice);
      if(price!==units(item.price))throw new PosError("Un precio cambió. Recarga la ruta y verifica los importes.");
      const lineTotal=price*item.quantity;
      total+=lineTotal;
      return {sku:current.product.sku,name:current.product.name,quantity:item.quantity,unitPrice:amount(price),total:amount(lineTotal)};
    });
    if(total<=0||total>LIMIT)throw new PosError("El importe de la factura está fuera del rango permitido.");
    const onCredit=sale.terms==="CREDIT";
    const paid=onCredit?units(sale.deposit||"0"):total;
    if(onCredit&&paid>=total)throw new PosError("El abono debe ser menor que el total. Usa Contado si recibiste el pago completo.");
    const today=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santo_Domingo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    if(onCredit&&(!sale.dueDate||sale.dueDate<today))throw new PosError("Indica una fecha de vencimiento vigente.");
    if(paid>0&&sale.method==="TRANSFER"&&!sale.reference)throw new PosError("Escribe la referencia de la transferencia.");
    for(const item of sale.items){
      const changed=await tx.routeProduct.updateMany({
        where:{routeId:route.id,productId:item.productId,quantity:{gte:item.quantity}},
        data:{quantity:{decrement:item.quantity}},
      });
      if(changed.count!==1)throw new PosError("El inventario cambió. Revisa las cantidades y reintenta.");
    }
    const invoice=await tx.routeSale.create({data:{
      key:sale.key,requestHash:fingerprint,routeId:route.id,sellerId:actor.id,customerId:customer.id,
      customerName:customer.name,items,total:amount(total),paid:amount(paid),
      paymentMethod:paid>0?sale.method:null,paymentReference:paid>0&&sale.method==="TRANSFER"?sale.reference:null,
      dueDate:onCredit?new Date(sale.dueDate+"T00:00:00Z"):null,
    }});
    await tx.salesRouteCustomer.upsert({
      where:{routeId_customerId:{routeId:route.id,customerId:customer.id}},
      create:{routeId:route.id,customerId:customer.id},
      update:{},
    });
    await tx.auditEvent.create({data:{
      actorId:actor.id,action:"routes.sale.issue",entity:"RouteSale",entityId:invoice.id,
      metadata:{routeId:route.id,number:invoice.number,total:amount(total),paid:amount(paid)},
    }});
    return invoice;
  });
}
