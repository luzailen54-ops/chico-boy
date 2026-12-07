import {suggestCategory,isUnclassified} from "@/modules/catalog/category-suggestions";
import {slugify} from "./mapping";
import type { PrismaClient, Prisma } from "@/generated/client-commercial/client";
import { assertAccess,type Principal } from "@/modules/identity/policy";
import { z } from "zod";
import { units,amount,extendedCost,PosError,LIMIT } from "@/modules/pos/domain";
import type { ImportSource } from "./parser";
import { importNumber } from "./formats";
import {productPricingSchema} from "@/modules/pos/pricing";
import {booleanValue} from "./mapping";
import { stockPlan } from "./stock-plan";
import { randomUUID } from "node:crypto";
import {stockCatalog,stockCatalogPreviewSchema,STOCK_CATALOG_LABELS} from "./stock-catalog";
export const STOCK_FIELDS=["sku","name","quantity","cost","price","retailPrice2","minMarkupPercent","wholesalePrice","maxRetailDiscount","maxWholesaleDiscount","allowManualPrice","maxRetailDiscountAmount","maxWholesaleDiscountAmount",...Object.keys(STOCK_CATALOG_LABELS) as (keyof typeof STOCK_CATALOG_LABELS)[]] as const;
export const stockMappingSchema=z.object({autoCategorize:z.boolean().optional().default(false),kind:z.literal("STOCK"),locationId:z.string().min(1),createMissing:z.boolean().optional().default(false),negativeAsZero:z.boolean().optional().default(false),existingMode:z.enum(["OPENING","KEEP","ADD","REPLACE"]).optional().default("OPENING"),sheet:z.number().int().min(0).max(9),columns:z.object({retailPrice2:z.number().int().min(0).max(39).nullable().optional().default(null),minMarkupPercent:z.number().int().min(0).max(39).nullable().optional().default(null),...Object.fromEntries(Object.keys(STOCK_CATALOG_LABELS).map(k=>[k,z.number().int().min(0).max(39).nullable().optional().default(null)])) as Record<keyof typeof STOCK_CATALOG_LABELS,z.ZodDefault<z.ZodOptional<z.ZodNullable<z.ZodNumber>>>>,maxRetailDiscountAmount:z.number().int().min(0).max(39).nullable().optional().default(null),maxWholesaleDiscountAmount:z.number().int().min(0).max(39).nullable().optional().default(null),wholesalePrice:z.number().int().min(0).max(39).nullable().optional().default(null),maxRetailDiscount:z.number().int().min(0).max(39).nullable().optional().default(null),maxWholesaleDiscount:z.number().int().min(0).max(39).nullable().optional().default(null),allowManualPrice:z.number().int().min(0).max(39).nullable().optional().default(null),name:z.number().int().min(0).max(39).nullable().optional().default(null),sku:z.number().int().min(0).max(39),quantity:z.number().int().min(0).max(39).nullable().optional().default(null),cost:z.number().int().min(0).max(39).nullable().optional().default(null),price:z.number().int().min(0).max(39).nullable().optional().default(null)})}).refine(m=>{const indices=Object.values(m.columns).filter(v=>v!==null);return new Set(indices).size===indices.length;},"Selecciona una columna diferente para cada campo.");
export const stockPayloadSchema=z.object({autoCategory:z.string().optional(),stockProvided:z.boolean().optional().default(true),newCatalog:stockCatalogPreviewSchema.optional(),newPricing:productPricingSchema.optional(),expectedBalance:z.string().nullable().optional(),existing:z.boolean().optional(),currentQuantity:z.number().optional(),finalQuantity:z.number().optional(),productId:z.uuid(),create:z.boolean().optional().default(false),name:z.string(),sku:z.string().min(1),quantity:z.number().int().min(0).max(1000000),cost:z.string(),value:z.string(),newName:z.string().min(2).max(160).nullable().optional().default(null),currentName:z.string().nullable().optional().default(null),newPrice:z.string().nullable().optional().default(null),currentPrice:z.string().nullable().optional().default(null),promotionalPrice:z.string().nullable().optional().default(null),expectedUpdatedAt:z.string().nullable().optional().default(null)});
export function stockName(cells:string[],index?:number|null){const value=index===null||index===undefined?"":(cells[index]??"").trim();if(!value)return null;if(value.length<2||value.length>160)throw new PosError("La descripción del producto debe tener entre 2 y 160 caracteres.");return value;}
export function stockPrice(cells:string[],index?:number|null){if(index===null||index===undefined||!cells[index]?.trim())return null;return amount(units(importNumber(cells[index])));}
async function catalogActor(db:Pick<PrismaClient,"moduleSetting">,actor:Principal){assertAccess(actor,"catalog.manage",{moduleEnabled:(await db.moduleSetting.findUnique({where:{key:"catalog"}}))?.enabled??false});}
export function stockValues(cells:string[],columns:{sku:number;quantity:number;cost:number|null},negativeAsZero=false){
 const sku=(cells[columns.sku]??"").trim().toUpperCase(),raw=(cells[columns.quantity]??"").trim(),rawCost=(columns.cost===null?"":cells[columns.cost]??"").trim();
 if(!sku)throw new PosError("Falta el código del producto.");
 if(/^\d{1,3}[.,]\d{3}$/.test(raw))throw new PosError("Cantidad ambigua: usa 1000 para mil unidades o 1.0 para una unidad.");
 if(/^-/.test(raw)&&!negativeAsZero)throw new PosError("Existencia negativa en el archivo. Corrígela o activa Iniciar existencias negativas en cero.");
 let normalized:string;try{normalized=importNumber(negativeAsZero&&raw.startsWith("-")?raw.slice(1):raw);}catch(e){throw new PosError("Cantidad: "+(e instanceof Error?e.message:"Formato inválido."));}
 if(!/^\d+$/.test(normalized)||Number(normalized)>1000000)throw new PosError("La cantidad debe representar unidades enteras entre 0 y 1.000.000; se admiten valores como 7.0, pero no fracciones.");
 const quantity=raw.startsWith("-")?0:Number(normalized);if(quantity>0&&!rawCost)throw new PosError("Indica el costo unitario; usa 0 solo si su costo real es cero.");
 let cost:number;try{cost=units(importNumber(rawCost||"0"),4);}catch(e){throw new PosError("Costo unitario: "+(e instanceof Error?e.message:"Formato inválido."));}
 return {sku,quantity,cost:amount(cost,4),value:amount(extendedCost(cost,quantity))};
}
export function stockInput(cells:string[],columns:{sku:number;quantity:number|null;cost:number|null},negativeAsZero=false,keep=false){
 const stockProvided=!keep&&columns.quantity!==null&&!!cells[columns.quantity]?.trim();
 const values=stockProvided?stockValues(cells,{...columns,quantity:columns.quantity!},negativeAsZero):stockValues([cells[columns.sku]??"","0",""],{sku:0,quantity:1,cost:2});
 return {...values,stockProvided};
}
async function stockActor(db:PrismaClient,actor:Principal,locationId?:string){
 const modules=await db.moduleSetting.findMany({where:{key:{in:["imports","inventory"]}}});
 assertAccess(actor,"inventory.manage",{locationId,moduleEnabled:["imports","inventory"].every(key=>modules.some(m=>m.key===key&&m.enabled))});
}
export async function previewStock(db:PrismaClient,actor:Principal,id:string,source:ImportSource,input:unknown){
 const mapping=stockMappingSchema.parse(input);await stockActor(db,actor,mapping.locationId);
 await db.location.findFirstOrThrow({where:{id:mapping.locationId,active:true}});
 const sheet=source.sheets[mapping.sheet];if(!sheet||Object.values(mapping.columns).some(i=>i!==null&&i>=sheet.headers.length))throw new PosError("Selecciona una hoja y columnas válidas.");
 if(mapping.autoCategorize||mapping.createMissing||Object.entries(mapping.columns).some(([k,v])=>!["sku","quantity","cost"].includes(k)&&v!==null))await catalogActor(db,actor);
 const skus=sheet.rows.map(r=>(r.cells[mapping.columns.sku]??"").trim().toUpperCase()),duplicates=new Set(skus.filter((s,i)=>s&&skus.indexOf(s)!==i));
 const products=await db.product.findMany({where:{sku:{in:skus}},include:{balances:{where:{locationId:mapping.locationId}},movements:{where:{locationId:mapping.locationId},take:1,select:{id:true}}}});
 const [brands,categories]=await Promise.all([db.brand.findMany(),db.category.findMany()]);
 const rows=sheet.rows.map((row,i)=>{const sku=skus[i],product=products.find(p=>p.sku===sku),errors:string[]=[];let values={sku,quantity:0,cost:"0.0000",value:"0.00",stockProvided:false};
  let newCatalog:ReturnType<typeof stockCatalog>={};try{newCatalog=stockCatalog(row.cells,mapping.columns,brands,categories,true);}catch(e){errors.push(e instanceof Error?e.message:"Configuración de catálogo inválida.");}
  let newPricing:ReturnType<typeof productPricingSchema.parse>={},newPrice:string|null=null,newName:string|null=null;try{values=stockInput(row.cells,mapping.columns,mapping.negativeAsZero,mapping.existingMode==="KEEP"&&!!product);}catch(e){errors.push(e instanceof Error?e.message:"Datos inválidos.");}
  try{newPrice=stockPrice(row.cells,mapping.columns.price);}catch(e){errors.push("Precio de venta: "+(e instanceof Error?e.message:"Formato inválido."));}
  try{newName=stockName(row.cells,mapping.columns.name);}catch(e){errors.push(e instanceof Error?e.message:"Descripción inválida.");}
  try{for(const f of ["retailPrice2","minMarkupPercent","wholesalePrice","maxRetailDiscount","maxWholesaleDiscount","maxRetailDiscountAmount","maxWholesaleDiscountAmount","allowManualPrice"] as const){const i=mapping.columns[f],v=i===null?"":row.cells[i]?.trim();if(v){if(f==="allowManualPrice")newPricing[f]=booleanValue(v);else newPricing[f]=stockPrice(row.cells,i);}}newPricing=productPricingSchema.parse(newPricing);}catch(e){errors.push("Reglas de precio y descuentos: "+(e instanceof Error?e.message:"Datos inválidos."));}
  const categoryCell=mapping.columns.category===null?"":row.cells[mapping.columns.category]?.trim(),currentCategory=categories.find(c=>c.id===product?.categoryId);
  const autoCategory=mapping.autoCategorize&&!categoryCell&&(!product||currentCategory&&isUnclassified(currentCategory))?suggestCategory(newName??product?.name??"")??undefined:undefined;
  const effectivePromo=newCatalog.promotionalPrice===undefined?product?.promotionalPrice?.toFixed(2):newCatalog.promotionalPrice;
  if(effectivePromo!=null&&units(effectivePromo)>units(newPrice??product?.price??0))errors.push("El precio promocional no puede superar el precio de venta. Ajusta ambos en el archivo o quita la promoción con QUITAR.");
  if(duplicates.has(sku))errors.push("Código del producto repetido. Unifica sus cantidades en una sola fila.");
  if(!product){if(!mapping.createMissing&&mapping.existingMode==="OPENING")errors.push("Producto no encontrado. Activa Crear productos faltantes y relaciona descripción y precio para crearlo en esta carga.");else if(!mapping.createMissing){}else if(!newName)errors.push("Falta la descripción para crear el producto nuevo.");else if(newPrice===null)newPrice="0.00";}
  if(product&&product.currency!=="DOP")errors.push("Moneda no compatible; esta migración utiliza DOP.");
  const balance=product?.balances[0];if(values.stockProvided&&mapping.existingMode==="OPENING"&&values.quantity>0&&(product?.movements.length||balance&&(balance.onHand!==0||balance.reserved!==0||balance.averageCost!==null)))errors.push("Ya existe inventario, costo o historial en este destino. Usa una ubicación nueva; no se sobrescriben saldos.");
  let finalQuantity=values.quantity,valueDelta=units(values.value);
  if(product&&(!values.stockProvided||mapping.existingMode!=="OPENING"))try{const plan=stockPlan({quantity:balance?.onHand??0,reserved:balance?.reserved??0,cost:balance?.averageCost?.toFixed(4)??null},values,values.stockProvided?mapping.existingMode:"KEEP");finalQuantity=plan.quantity;valueDelta=plan.valueDelta;}catch(e){errors.push(e instanceof Error?e.message:"No se pudo calcular la existencia final.");}
  const priceChanged=product&&newPrice!==null&&!product.price.eq(newPrice);
  const nameChanged=product&&newName!==null&&product.name!==newName;
  return {jobId:id,rowNumber:row.number,sku:sku||null,action:errors.length?"ERROR":!product?(mapping.createMissing?"CREATE":"SKIP"):mapping.existingMode!=="OPENING"?"UPDATE":values.quantity===0?(nameChanged||!!autoCategory||Object.keys(newPricing).length>0||Object.keys(newCatalog).length>0)?"DETAILS":priceChanged?"PRICE":"UNCHANGED":"OPENING",payload:{...values,autoCategory,newCatalog,catalogChanges:Object.entries(newCatalog).map(([key,value])=>({label: key==="newBrandName"?"Marca nueva":key==="newCategoryName"?"Categoría nueva":key==="brandId"?"Marca":key==="categoryId"?"Categoría":STOCK_CATALOG_LABELS[key as keyof typeof STOCK_CATALOG_LABELS]??key,value:typeof value==="boolean"?(value?"Sí":"No"):value===null?"Quitar promoción":key==="brandId"?brands.find(b=>b.id===value)?.name??String(value):key==="categoryId"?categories.find(c=>c.id===value)?.name??String(value):String(value)})),newPricing,existing:!!product,currentQuantity:balance?.onHand??0,finalQuantity,valueDelta:amount(valueDelta),stockMode:mapping.existingMode,expectedBalance:balance?JSON.stringify([balance.onHand,balance.reserved,balance.averageCost?.toFixed(4)??null,balance.updatedAt.toISOString()]):null,originalQuantity:mapping.columns.quantity===null?"":row.cells[mapping.columns.quantity]??"",originalCost:mapping.columns.cost===null?"":row.cells[mapping.columns.cost]??"",originalPrice:mapping.columns.price===null?null:row.cells[mapping.columns.price]??"",productId:product?.id??randomUUID(),create:!product,name:newName??product?.name??"",newName,currentName:product?.name??null,newPrice,currentPrice:product?.price.toFixed(2)??null,promotionalPrice:product?.promotionalPrice?.toFixed(2)??null,expectedUpdatedAt:product?.updatedAt.toISOString()??null},errors};
 });
 const slugs=rows.map(r=>r.payload.newCatalog.slug).filter((v):v is string=>!!v),conflicts=slugs.length?await db.product.findMany({where:{slug:{in:slugs}},select:{id:true,slug:true}}):[];
 for(const row of rows)if(row.payload.newCatalog.slug&&(rows.some(r=>r!==row&&r.payload.newCatalog.slug===row.payload.newCatalog.slug)||conflicts.some(p=>p.slug===row.payload.newCatalog.slug&&p.id!==row.payload.productId))){row.action="ERROR";row.errors.push("URL corta repetida. Usa una URL diferente para cada producto.");}
 if(rows.filter(r=>r.action==="OPENING"||r.action==="CREATE").reduce((n,r)=>n+units(r.payload.value),0)>LIMIT)for(const row of rows){if(row.action==="OPENING"||row.action==="CREATE"){row.action="ERROR";row.errors.push("El valor total supera el límite permitido. Divide el archivo en lotes más pequeños.");}}
 await db.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM "ImportJob" WHERE id=${id} FOR UPDATE`;const job=await tx.importJob.findUniqueOrThrow({where:{id}});if(job.createdById!==actor.id||(job.columnMap as {kind?:string}).kind!=="STOCK"||job.status!=="PREVIEW")throw new PosError("La importación cambió de estado o pertenece a otro usuario.");await tx.importRow.deleteMany({where:{jobId:id}});await tx.importRow.createMany({data:rows});await tx.importJob.update({where:{id},data:{columnMap:mapping as Prisma.InputJsonValue}});},{timeout:30000});
}
export async function applyStock(db:PrismaClient,actor:Principal,id:string,version:string){
 await stockActor(db,actor);
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "ImportJob" WHERE id=${id} FOR UPDATE`;
  const job=await tx.importJob.findUniqueOrThrow({where:{id},include:{rows:true}});
  if(job.createdById!==actor.id||(job.columnMap as {kind?:string}).kind!=="STOCK")throw new PosError("Importación no autorizada.");
  const mapping=stockMappingSchema.parse(job.columnMap);assertAccess(actor,"inventory.manage",{locationId:mapping.locationId});
  if(job.status==="COMPLETED")return {already:true};
  if(job.status!=="PREVIEW"||job.updatedAt.toISOString()!==version)throw new PosError("La vista previa cambió. Recarga y revísala antes de confirmar.");
  if(!job.rows.length||job.rows.some(r=>r.action==="ERROR"))throw new PosError("Genera una vista previa sin errores antes de confirmar.");
  if(job.rows.some(r=>{const p=r.payload as {newPrice?:unknown;newName?:unknown;newPricing?:object;newCatalog?:object;autoCategory?:string};return p.newPrice!=null||p.newName!=null||Object.keys(p.newPricing??{}).length>0||Object.keys(p.newCatalog??{}).length>0||!!p.autoCategory;}))await catalogActor(tx,actor);
  await tx.location.findFirstOrThrow({where:{id:mapping.locationId,active:true}});
  const rows=job.rows.filter(r=>r.action!=="SKIP").map(r=>({...stockPayloadSchema.parse(r.payload),rowId:r.id})).sort((a,b)=>a.productId.localeCompare(b.productId));
  let total=0;const movements:{productId:string;locationId:string;quantity:number}[]=[];
  const brandIds=new Map<string,string>(), categoryIds=new Map<string,string>();
  for(const row of rows){
   if(mapping.existingMode==="OPENING"&&row.quantity===0&&row.newPrice===null&&row.newName===null&&Object.keys(row.newPricing??{}).length===0&&Object.keys(row.newCatalog??{}).length===0&&!row.autoCategory)continue;
   await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${row.productId} FOR NO KEY UPDATE`;
   let product=await tx.product.findUnique({where:{id:row.productId}});
   const {newBrandName,newCategoryName,...catalog}=row.newCatalog??{};
   if(newBrandName){
    const slug=slugify(newBrandName);
    catalog.brandId=brandIds.get(slug)??(await tx.brand.upsert({where:{slug},create:{slug,name:newBrandName},update:{}})).id;
    brandIds.set(slug,catalog.brandId);
   }
   if(newCategoryName){
    const slug=slugify(newCategoryName);
    catalog.categoryId=categoryIds.get(slug)??(await tx.category.upsert({where:{slug},create:{slug,name:newCategoryName},update:{}})).id;
    categoryIds.set(slug,catalog.categoryId);
   }
   if(row.create){
    if(!mapping.createMissing||!row.newName||row.newPrice===null)throw new PosError("Revisa los datos del producto nuevo.");
    await catalogActor(tx,actor);
    if(await tx.product.findUnique({where:{sku:row.sku}}))throw new PosError("Un código fue creado después de la vista previa. Genera otra vista previa.");
    const brand=await tx.brand.upsert({where:{slug:"importados-sin-marca"},create:{slug:"importados-sin-marca",name:"Sin marca (importados)"},update:{}});
    const category=await tx.category.upsert({where:{slug:"importados-sin-clasificar"},create:{slug:"importados-sin-clasificar",name:"Sin clasificar (importados)"},update:{}});
    product=await tx.product.create({data:{id:row.productId,sku:row.sku,slug:"importado-"+row.productId,name:row.newName,price:row.newPrice,brandId:brand.id,categoryId:category.id,visible:true,...row.newPricing,...catalog}});
    await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.inventory.product.create",entity:"Product",entityId:product.id,metadata:{jobId:id,sku:row.sku}}});
   }
   if(!product||product.sku!==row.sku||product.currency!=="DOP")throw new PosError("Un producto cambió después de la vista previa. Genera otra vista previa.");
   if(!row.create&&(row.newPrice!==null||row.newName!==null||Object.keys(row.newPricing??{}).length>0||Object.keys(row.newCatalog??{}).length>0||!!row.autoCategory)){
    if(!row.expectedUpdatedAt||product.updatedAt.toISOString()!==row.expectedUpdatedAt)throw new PosError(`El producto ${row.sku} cambió después de la vista previa. No se aplicó ninguna fila; vuelve a generarla.`);
   }
   if(row.newName!==null&&product.name!==row.newName){await tx.product.update({where:{id:product.id},data:{name:row.newName}});await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.inventory.description",entity:"Product",entityId:product.id,metadata:{jobId:id,previous:product.name,name:row.newName}}});}
   if(row.newPrice!==null){
    const price=amount(units(row.newPrice));if((row.newCatalog?.promotionalPrice===undefined?product.promotionalPrice:row.newCatalog.promotionalPrice)!=null&&units(row.newCatalog?.promotionalPrice===undefined?product.promotionalPrice:row.newCatalog.promotionalPrice)>units(price))throw new PosError("El precio no puede ser menor que la promoción vigente.");
    if(!product.price.eq(price)){await tx.product.update({where:{id:product.id},data:{price,...(row.newCatalog?.promotionalPrice!==undefined?{promotionalPrice:row.newCatalog.promotionalPrice}:{})}});await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.inventory.price",entity:"Product",entityId:product.id,metadata:{jobId:id,previous:product.price.toFixed(2),price}}});}
   }
   if(!row.create&&Object.keys(row.newPricing??{}).length){await tx.product.update({where:{id:product.id},data:row.newPricing!});await tx.auditEvent.create({data:{actorId:actor.id,action:"pricing.import.update",entity:"Product",entityId:product.id,metadata:{jobId:id,...row.newPricing}}});}
   if(!row.create&&Object.keys(catalog).length){await tx.product.update({where:{id:product.id},data:catalog});await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.inventory.catalog",entity:"Product",entityId:product.id,metadata:{jobId:id,...catalog}}});}
   if(row.autoCategory){
    const category=await tx.category.upsert({where:{slug:slugify(row.autoCategory)},create:{name:row.autoCategory,slug:slugify(row.autoCategory),active:true},update:{}});
    if(row.create||product.categoryId!==category.id){await tx.product.update({where:{id:product.id},data:{categoryId:category.id}});await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.inventory.category.auto",entity:"Product",entityId:product.id,metadata:{jobId:id,previousCategoryId:product.categoryId,categoryId:category.id}}});}
   }
   if(!row.stockProvided||!row.create&&mapping.existingMode==="KEEP")continue;
   if(mapping.existingMode==="OPENING"&&row.quantity===0)continue;
   const where={productId_locationId:{productId:row.productId,locationId:mapping.locationId}};
   await tx.stockBalance.upsert({where,create:{productId:row.productId,locationId:mapping.locationId},update:{}});
   await tx.$queryRaw`SELECT "productId" FROM "StockBalance" WHERE "productId"=${row.productId} AND "locationId"=${mapping.locationId} FOR UPDATE`;
   const balance=await tx.stockBalance.findUniqueOrThrow({where});
   if(mapping.existingMode==="OPENING"){
    if(balance.onHand!==0||balance.reserved!==0||balance.averageCost!==null||await tx.stockMovement.count({where:{productId:row.productId,locationId:mapping.locationId}}))throw new PosError(`El inventario de ${row.sku} cambió o ya tiene historial. No se aplicó ninguna fila; revisa otra vista previa.`);
   }else if(!row.create){
    const snapshot=JSON.stringify([balance.onHand,balance.reserved,balance.averageCost?.toFixed(4)??null,balance.updatedAt.toISOString()]);
    if(row.expectedBalance===null?(balance.onHand!==0||balance.reserved!==0||balance.averageCost!==null):snapshot!==row.expectedBalance)throw new PosError("El inventario cambió después de la vista previa. No se aplicó ninguna fila; genera otra.");
   }
   const plan=stockPlan({quantity:balance.onHand,reserved:balance.reserved,cost:balance.averageCost?.toFixed(4)??null},row,row.create?"REPLACE":mapping.existingMode==="OPENING"?"REPLACE":mapping.existingMode);
   total+=plan.valueDelta;amount(total);
   await tx.stockBalance.update({where,data:{onHand:plan.quantity,averageCost:plan.cost}});
   if(plan.delta!==0)movements.push({productId:row.productId,locationId:mapping.locationId,quantity:plan.delta});
   await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.inventory.balance",entity:"StockBalance",entityId:row.productId+":"+mapping.locationId,metadata:{jobId:id,mode:mapping.existingMode,previous:balance.onHand,incoming:row.quantity,quantity:plan.quantity,previousCost:balance.averageCost?.toFixed(4)??null,cost:plan.cost,valueDelta:amount(plan.valueDelta)}}});
  }
  if(movements.length||total!==0){
   await tx.inventoryDocument.create({data:{idempotencyKey:`opening-import:${id}`,type:"ADJUSTMENT",status:"POSTED",reason:mapping.existingMode==="OPENING"?"Migración inicial de inventario":"Carga de inventario: "+mapping.existingMode,reference:id,createdById:actor.id,postedAt:new Date(),movements:{create:movements}}});
   await tx.journalEntry.create({data:{sourceKey:`opening-import:${id}`,description:mapping.existingMode==="OPENING"?"Migración inicial de inventario":"Ajuste de inventario por importación",createdById:actor.id,lines:{create:[{account:"1201",debit:amount(Math.max(total,0)),credit:amount(Math.max(-total,0))},{account:mapping.existingMode==="OPENING"?"3101":"3102",debit:amount(Math.max(-total,0)),credit:amount(Math.max(total,0))}]}}});
  }
  await tx.importRow.updateMany({where:{jobId:id},data:{appliedAt:new Date()}});
  await tx.importJob.update({where:{id},data:{status:"COMPLETED",finishedAt:new Date()}});
  await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.inventory.opening",entity:"ImportJob",entityId:id,metadata:{locationId:mapping.locationId,rows:rows.length,value:amount(total)}}});
  return {already:false};
 },{timeout:60000});
}
