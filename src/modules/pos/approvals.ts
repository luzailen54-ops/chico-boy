import {assertMinimumSale} from "./price-floor";
import {units,amount} from "./domain";
import type {PrismaClient,Prisma} from "@/generated/client-commercial/client";
import {createHash} from "node:crypto";
import {assertAccess,type Principal} from "@/modules/identity/policy";
import {PosError,saleSchema} from "./domain";
import {priceLine} from "./pricing";
type Tx=Prisma.TransactionClient;
export async function pricingContext(tx:Tx,data:ReturnType<typeof saleSchema.parse>){
 await tx.$queryRaw`SELECT id FROM "Company" WHERE id='main' FOR SHARE`;
 const company=await tx.company.findUniqueOrThrow({where:{id:"main"}});
 if(data.customerId)await tx.$queryRaw`SELECT id FROM "Customer" WHERE id=${data.customerId} FOR SHARE`;
 for(const id of data.items.map(i=>i.productId).sort())await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${id} FOR SHARE`;
 const customer=data.customerId?await tx.customer.findUnique({where:{id:data.customerId}}):null;
 if(data.customerId&&!customer?.active)throw new PosError("Cliente inactivo o no disponible.");
 const products=await tx.product.findMany({where:{id:{in:data.items.map(i=>i.productId)}},orderBy:{id:"asc"}});
 const fingerprint=createHash("sha256").update(JSON.stringify({correctionOfId:data.correctionOfId??null,minimumMarkupPercent:company.minimumMarkupPercent.toFixed(2),sessionId:data.sessionId,key:data.key,customerId:data.customerId??null,customerName:data.customerName,wholesale:customer?.wholesale??false,discount:data.discount,items:[...data.items].sort((a,b)=>a.productId.localeCompare(b.productId)).map(i=>({productId:i.productId,quantity:i.quantity,priceMode:i.priceMode,discountPercent:i.discountPercent,discountType:i.discountType,discountAmount:i.discountAmount,manualPrice:i.manualPrice??null,finalUnitPrice:i.finalUnitPrice??null})),products:products.map(p=>({id:p.id,updatedAt:p.updatedAt.toISOString()}))})).digest("hex");
 return {customer,products,fingerprint,company};
}
export async function requestPriceApproval(db:PrismaClient,actor:Principal,input:unknown,reason:string){
 assertAccess(actor,"sales.use");const data=saleSchema.parse(input);
 if(reason.trim().length<5||reason.length>300)throw new PosError("Explica el motivo de la autorización (5 a 300 caracteres).");
 return db.$transaction(async tx=>{
  const session=await tx.cashSession.findUnique({where:{id:data.sessionId},include:{register:true}});
  if(!session||session.closedAt||session.openedById!==actor.id)throw new PosError("La caja no está disponible.");
  assertAccess(actor,"sales.use",{locationId:session.register.locationId,moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"sales"}}))?.enabled??false});
  const context=await pricingContext(tx,data);
  for(const line of data.items){const p=context.products.find(p=>p.id===line.productId);if(!p?.active)throw new PosError("Producto no disponible.");const priced=priceLine(p,line,{wholesaleCustomer:context.customer?.wholesale??false,wholesaleOverride:true,manualAllowed:actor.permissions.includes("sales.price.manual"),discountAllowed:actor.permissions.includes("sales.discount.manual"),discountOverride:actor.permissions.includes("sales.discount.manual")});const balance=await tx.stockBalance.findUnique({where:{productId_locationId:{productId:p.id,locationId:session.register.locationId}}});assertMinimumSale(priced.total,line.quantity,balance?.averageCost,context.company.minimumMarkupPercent,p.minMarkupPercent,p.sku);}
  const request=await tx.priceApproval.create({data:{saleKey:data.key,requestedById:actor.id,locationId:session.register.locationId,fingerprint:context.fingerprint,payload:{customer:context.customer?.name??data.customerName??"Consumidor",items:data.items.map(i=>{const product=context.products.find(p=>p.id===i.productId)!;const priced=priceLine(product,i,{wholesaleCustomer:context.customer?.wholesale??false,wholesaleOverride:true,manualAllowed:actor.permissions.includes("sales.price.manual"),discountAllowed:actor.permissions.includes("sales.discount.manual"),discountOverride:actor.permissions.includes("sales.discount.manual")});return {...i,name:product.name,discountRequestedOverride:priced.discountOverrideUsed,configuredDiscountLimit:amount(priced.configuredDiscountLimit),unitPrice:priced.unitPrice,lineTotal:(priced.total/100).toFixed(2)};})},reason:reason.trim(),expiresAt:new Date(Date.now()+15*60*1000)}});
  await tx.auditEvent.create({data:{actorId:actor.id,action:"pricing.approval.request",entity:"PriceApproval",entityId:request.id}});return request;
 });
}
export async function decidePriceApproval(db:PrismaClient,actor:Principal,id:string,approve:boolean){
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "PriceApproval" WHERE id=${id} FOR UPDATE`;
  const request=await tx.priceApproval.findUniqueOrThrow({where:{id}});
  assertAccess(actor,"sales.approve",{locationId:request.locationId,moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"sales"}}))?.enabled??false});
  if(request.requestedById===actor.id)throw new PosError("No puedes aprobar tu propia solicitud. Usa tus permisos directos o solicita otro supervisor.");
  if(request.status!=="PENDING"||request.expiresAt<=new Date())throw new PosError("La solicitud ya fue atendida o venció.");
  if(approve){const company=await tx.company.findUniqueOrThrow({where:{id:"main"}}),payload=request.payload as {items:{productId:string;quantity:number;lineTotal:string}[]};for(const item of payload.items){const product=await tx.product.findUniqueOrThrow({where:{id:item.productId}}),balance=await tx.stockBalance.findUnique({where:{productId_locationId:{productId:item.productId,locationId:request.locationId}}});assertMinimumSale(units(item.lineTotal),item.quantity,balance?.averageCost,company.minimumMarkupPercent,product.minMarkupPercent,product.sku);}}
  await tx.priceApproval.update({where:{id},data:{approvedById:actor.id,status:approve?"APPROVED":"REJECTED"}});
  await tx.auditEvent.create({data:{actorId:actor.id,action:approve?"pricing.approval.approve":"pricing.approval.reject",entity:"PriceApproval",entityId:id}});
 });
}
export async function validateApproval(tx:Tx,actor:Principal,id:string|undefined,fingerprint:string,locationId:string){
 if(!id)return false;
 await tx.$queryRaw`SELECT id FROM "PriceApproval" WHERE id=${id} FOR UPDATE`;
 const approval=await tx.priceApproval.findUnique({where:{id}});
 if(!approval||approval.status!=="APPROVED"||approval.usedAt||approval.requestedById!==actor.id||approval.locationId!==locationId||approval.fingerprint!==fingerprint||approval.expiresAt<=new Date()||!approval.approvedById)throw new PosError("La autorización no corresponde a este ticket, venció o ya fue utilizada. Solicita otra.");
 const user=await tx.user.findUnique({where:{id:approval.approvedById},include:{roles:{include:{role:{include:{permissions:true}}}},locations:true}});
 assertAccess(user?{id:user.id,active:user.active,permissions:user.roles.flatMap(r=>r.role.permissions.map(p=>p.permissionKey)),locationIds:user.locations.map(l=>l.locationId)}:null,"sales.approve",{locationId});
 return true;
}
