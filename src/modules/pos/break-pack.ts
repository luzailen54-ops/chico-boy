import type {Prisma,PrismaClient} from "@/generated/client-commercial/client";
import {assertAccess,type Principal} from "@/modules/identity/policy";
import {z} from "zod";
import {amount,averageCost,extendedCost,PosError,units} from "./domain";
import {slugify} from "@/modules/imports/mapping";

async function detailedProduct(tx:Prisma.TransactionClient,actor:Principal,sourceId:string,price:number|null){
  const source=await tx.product.findFirst({where:{id:sourceId,active:true,currency:"DOP",detailedFromId:null}});
  if(!source)throw new PosError("Selecciona el producto entero del que salieron las unidades.");
  const where={detailedFromId:source.id};
  const existing=await tx.product.findUnique({where});
  if(existing)return existing;
  assertAccess(actor,"catalog.manage",{moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"catalog"}}))?.enabled??false});
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('catalog:product-identity',0))::text`;
  const concurrent=await tx.product.findUnique({where});
  if(concurrent)return concurrent;
  if(price===null)throw new PosError("Indica el precio de venta por unidad para crear la ficha Detallado.");
  const name=`${source.name.slice(0,148).trimEnd()} Detallado`;
  const skuBase=`${source.sku.slice(0,45)}-DET`,slugBase=slugify(name)||slugify(skuBase)||"producto-detallado";
  let sku=skuBase,slug=slugBase;
  for(let n=2;await tx.product.findFirst({where:{OR:[{sku},{slug}]},select:{id:true}});n++){
    sku=`${skuBase}-${n}`;slug=`${slugBase}-${n}`;
  }
  const [collision]=await tx.$queryRaw<{found:boolean}[]>`SELECT EXISTS(SELECT 1 FROM "Product" WHERE catalog_product_name_key(name)=catalog_product_name_key(${name})) AS found`;
  if(collision.found)throw new PosError("Ya existe una ficha con ese nombre sin vincular. Revisa el producto en Catálogo antes de duplicarlo.");
  return tx.product.create({data:{name,sku,slug,brandId:source.brandId,categoryId:source.categoryId,price:amount(price),visible:false,detailedFromId:source.id}});
}

export async function registerLooseStock(db:PrismaClient,actor:Principal,input:unknown){
  const data=z.object({
    key:z.uuid(),sourceId:z.string().min(1),locationId:z.string().min(1),
    quantity:z.coerce.number().int().min(1).max(1_000_000),
    unitCost:z.string().trim().regex(/^\d{1,10}(\.\d{1,4})?$/),
    salePrice:z.preprocess(value=>value===""?undefined:value,z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/).optional()),
    confirmed:z.literal("on"),
  }).parse(input);
  assertAccess(actor,"inventory.manage",{locationId:data.locationId});
  const cents=units(data.unitCost,4),price=data.salePrice===undefined?null:units(data.salePrice);
  if(price!==null&&price<=0)throw new PosError("El precio de venta debe ser mayor que cero.");
  const key=`loose-opening:${data.key}`;
  const reference=JSON.stringify([data.locationId,data.sourceId,data.quantity,cents,price]);
  return db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key},0))::text`;
    const previous=await tx.inventoryDocument.findUnique({where:{idempotencyKey:key}});
    if(previous){
      if(previous.reference!==reference||previous.createdById!==actor.id)throw new PosError("La referencia corresponde a otra operación.");
      return previous;
    }
    if(!await tx.location.findFirst({where:{id:data.locationId,active:true}}))throw new PosError("Selecciona un almacén activo.");
    const detail=await detailedProduct(tx,actor,data.sourceId,price);
    if(price!==null){
      assertAccess(actor,actor.permissions.includes("catalog.manage")?"catalog.manage":"pricing.manage",{
        moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"catalog"}}))?.enabled??false,
      });
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${detail.id} FOR UPDATE`;
    }else await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${detail.id} FOR SHARE`;
    const product=await tx.product.findFirst({where:{id:detail.id,active:true,currency:"DOP"}});
    if(!product)throw new PosError("Selecciona un producto suelto activo.");
    if(price!==null&&product.promotionalPrice!==null&&price<units(product.promotionalPrice)){
      throw new PosError("El nuevo precio queda por debajo de la promoción. Ajusta la promoción en Catálogo.");
    }
    const where={productId_locationId:{productId:product.id,locationId:data.locationId}};
    await tx.stockBalance.upsert({where,create:{productId:product.id,locationId:data.locationId},update:{}});
    await tx.$queryRaw`SELECT "productId" FROM "StockBalance" WHERE "productId"=${product.id} AND "locationId"=${data.locationId} FOR UPDATE`;
    const balance=await tx.stockBalance.findUniqueOrThrow({where});
    if(balance.onHand>0&&balance.averageCost===null)throw new PosError("Define primero el costo de las unidades que ya están registradas.");
    if(balance.onHand+data.quantity>2_147_483_647)throw new PosError("La existencia supera el límite del almacén.");
    const oldCost=units(balance.averageCost??0,4);
    const cost=averageCost(balance.onHand,oldCost,data.quantity,cents);
    const delta=extendedCost(cost,balance.onHand+data.quantity)-extendedCost(oldCost,balance.onHand);
    const value=extendedCost(cents,data.quantity);
    await tx.stockBalance.update({where,data:{onHand:{increment:data.quantity},averageCost:amount(cost,4)}});
    const reason=`Existencias sueltas iniciales · ${data.quantity} × ${product.sku}`;
    const document=await tx.inventoryDocument.create({data:{
      idempotencyKey:key,type:"ADJUSTMENT",status:"POSTED",reason,reference,createdById:actor.id,postedAt:new Date(),
      movements:{create:{productId:product.id,locationId:data.locationId,quantity:data.quantity}},
    }});
    if(delta!==0||value!==0)await tx.journalEntry.create({data:{
      sourceKey:key,description:reason,createdById:actor.id,lines:{create:[
        {account:"1201",debit:amount(Math.max(0,delta)),credit:amount(Math.max(0,-delta))},
        {account:"3101",debit:"0.00",credit:amount(value)},
        {account:"5102",debit:amount(Math.max(0,value-delta)),credit:amount(Math.max(0,delta-value))},
      ]},
    }});
    if(price!==null&&price!==units(product.price))await tx.product.update({where:{id:product.id},data:{price:amount(price)}});
    await tx.auditEvent.create({data:{actorId:actor.id,action:"inventory.loose-stock.opening",entity:"InventoryDocument",entityId:document.id,
      metadata:{productId:product.id,locationId:data.locationId,quantity:data.quantity,unitCost:amount(cents,4),inventoryDelta:amount(delta),
        previousPrice:product.price.toFixed(2),price:price===null?null:amount(price)},
    }});
    return document;
  });
}

export async function breakPack(db:PrismaClient,actor:Principal,input:unknown) {
  const data=z.object({
    key:z.uuid(),sourceId:z.string().min(1),locationId:z.string().min(1),
    packages:z.coerce.number().int().min(1).max(1_000_000),
    unitsPerPackage:z.coerce.number().int().min(1).max(1_000_000),
    salePrice:z.preprocess(value=>value===""?undefined:value,z.string().trim().regex(/^\d{1,12}(\.\d{1,2})?$/).optional()),
  }).parse(input);
  assertAccess(actor,"inventory.manage",{locationId:data.locationId});
  const incoming=data.packages*data.unitsPerPackage;
  if(incoming>1_000_000)throw new PosError("Registra un máximo de 1,000,000 de unidades por operación.");
  const key=`break-pack:${data.key}`;
  const price=data.salePrice===undefined?null:units(data.salePrice);
  if(price!==null&&price<=0)throw new PosError("El precio de venta debe ser mayor que cero.");
  const reference=JSON.stringify([data.locationId,data.sourceId,data.packages,data.unitsPerPackage,...(price===null?[]:[price])]);
  return db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key},0))::text`;
    const previous=await tx.inventoryDocument.findUnique({where:{idempotencyKey:key}});
    if(previous){
      if(previous.reference!==reference||previous.createdById!==actor.id)throw new PosError("La referencia corresponde a otra operación.");
      return previous;
    }
    if(!await tx.location.findFirst({where:{id:data.locationId,active:true}}))throw new PosError("Selecciona un almacén activo.");
    if(price!==null)assertAccess(actor,actor.permissions.includes("catalog.manage")?"catalog.manage":"pricing.manage",{
      moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"catalog"}}))?.enabled??false,
    });
    const detail=await detailedProduct(tx,actor,data.sourceId,price);
    const productIds=[data.sourceId,detail.id].sort();
    for(const id of productIds){
      if(price!==null&&id===detail.id)await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${id} FOR UPDATE`;
      else await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${id} FOR SHARE`;
    }
    const products=await tx.product.findMany({where:{id:{in:productIds},active:true,currency:"DOP"}});
    const source=products.find(product=>product.id===data.sourceId),target=products.find(product=>product.id===detail.id);
    if(!source||!target)throw new PosError("Selecciona dos productos activos.");
    if(price!==null&&target.promotionalPrice!==null&&price<units(target.promotionalPrice)){
      throw new PosError("El nuevo precio general queda por debajo de la promoción. Ajusta la promoción en la ficha del producto suelto.");
    }
    for(const productId of productIds){
      await tx.stockBalance.upsert({
        where:{productId_locationId:{productId,locationId:data.locationId}},create:{productId,locationId:data.locationId},update:{},
      });
      await tx.$queryRaw`SELECT "productId" FROM "StockBalance" WHERE "productId"=${productId} AND "locationId"=${data.locationId} FOR UPDATE`;
    }
    const balances=await tx.stockBalance.findMany({where:{productId:{in:productIds},locationId:data.locationId}});
    const from=balances.find(balance=>balance.productId===source.id)!;
    const to=balances.find(balance=>balance.productId===target.id)!;
    if(from.onHand-from.reserved<data.packages)throw new PosError("No hay suficientes paquetes libres en el almacén.");
    if(from.averageCost===null)throw new PosError("Define el costo de los paquetes antes de abrirlos.");
    if(to.onHand>0&&to.averageCost===null)throw new PosError("Define el costo de las unidades sueltas que ya están en inventario.");
    if(to.onHand+incoming>2_147_483_647)throw new PosError("La existencia de unidades supera el límite del almacén.");
    const packageCost=units(from.averageCost,4),oldCost=units(to.averageCost??0,4);
    const looseCost=Math.round(packageCost/data.unitsPerPackage);
    const newCost=averageCost(to.onHand,oldCost,incoming,looseCost);
    const outgoingValue=extendedCost(packageCost,from.onHand)-extendedCost(packageCost,from.onHand-data.packages);
    const incomingValue=extendedCost(newCost,to.onHand+incoming)-extendedCost(oldCost,to.onHand);
    await tx.stockBalance.update({where:{productId_locationId:{productId:source.id,locationId:data.locationId}},data:{onHand:{decrement:data.packages}}});
    await tx.stockBalance.update({where:{productId_locationId:{productId:target.id,locationId:data.locationId}},data:{onHand:{increment:incoming},averageCost:amount(newCost,4)}});
    if(price!==null&&price!==units(target.price)){
      await tx.product.update({where:{id:target.id},data:{price:amount(price)}});
      await tx.auditEvent.create({data:{actorId:actor.id,action:"pricing.break-pack.update",entity:"Product",entityId:target.id,
        metadata:{previous:target.price.toFixed(2),price:amount(price),operationKey:key}}});
    }
    const reason=`Venta al detalle · ${data.packages} × ${source.sku} → ${incoming} × ${target.sku}`;
    const document=await tx.inventoryDocument.create({data:{
      idempotencyKey:key,type:"ADJUSTMENT",status:"POSTED",reason,reference,createdById:actor.id,postedAt:new Date(),
      movements:{create:[
        {productId:source.id,locationId:data.locationId,quantity:-data.packages},
        {productId:target.id,locationId:data.locationId,quantity:incoming},
      ]},
    }});
    const difference=incomingValue-outgoingValue;
    if(difference!==0)await tx.journalEntry.create({data:{
      sourceKey:key,description:reason,createdById:actor.id,lines:{create:[
        {account:"1201",debit:amount(Math.max(0,difference)),credit:amount(Math.max(0,-difference))},
        {account:"5102",debit:amount(Math.max(0,-difference)),credit:amount(Math.max(0,difference))},
      ]},
    }});
    await tx.auditEvent.create({data:{actorId:actor.id,action:"inventory.break-pack",entity:"InventoryDocument",entityId:document.id,
      metadata:{...data,incoming,packageCost:amount(packageCost,4),looseCost:amount(looseCost,4),outgoingValue:amount(outgoingValue),incomingValue:amount(incomingValue)},
    }});
    return document;
  });
}
