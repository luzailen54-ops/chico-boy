import {minimumSalePrice,reviewedMinimum} from "./price-floor";
import {verifyPassword} from "better-auth/crypto";
import {units,amount} from "./domain";
import type {PrismaClient,Prisma} from "@/generated/client-commercial/client";
import {createHash} from "node:crypto";
import {assertAccess,INVOICE_MANAGER_ROLES,type Principal} from "@/modules/identity/policy";
import {PosError,saleSchema} from "./domain";
import {priceLine} from "./pricing";
import {returnPlan} from "./cancellation-plan";
type Tx=Prisma.TransactionClient;
export async function pricingContext(tx:Tx,data:ReturnType<typeof saleSchema.parse>){
 await tx.$queryRaw`SELECT id FROM "Company" WHERE id='main' FOR SHARE`;
 const company=await tx.company.findUniqueOrThrow({where:{id:"main"}});
 if(data.customerId)await tx.$queryRaw`SELECT id FROM "Customer" WHERE id=${data.customerId} FOR SHARE`;
 for(const id of data.items.map(i=>i.productId).sort())await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${id} FOR SHARE`;
 const customer=data.customerId?await tx.customer.findUnique({where:{id:data.customerId}}):null;
 if(data.customerId&&!customer?.active)throw new PosError("Cliente inactivo o no disponible.");
 const products=await tx.product.findMany({where:{id:{in:data.items.map(i=>i.productId)}},orderBy:{id:"asc"}});
 const fingerprint=createHash("sha256").update(JSON.stringify({correctionOfId:data.correctionOfId??null,minimumMarkupPercent:company.minimumMarkupPercent.toFixed(2),sessionId:data.sessionId,key:data.key,customerId:data.customerId??null,customerName:data.customerName,wholesale:customer?.wholesale??false,discount:data.discount,shippingAmount:data.shippingAmount,repairAmount:data.repairAmount,items:[...data.items].sort((a,b)=>a.productId.localeCompare(b.productId)).map(i=>({productId:i.productId,quantity:i.quantity,priceMode:i.priceMode,discountPercent:i.discountPercent,discountType:i.discountType,discountAmount:i.discountAmount,manualPrice:i.manualPrice??null,finalUnitPrice:i.finalUnitPrice??null,...(i.complimentary?{complimentary:true}:{})})),products:products.map(p=>({id:p.id,updatedAt:p.updatedAt.toISOString()}))})).digest("hex");
 return {customer,products,fingerprint,company};
}
type SaleDraft=ReturnType<typeof saleSchema.parse>;
type ApprovalLine=SaleDraft["items"][number]&{
 name:string; sku:string; unitPrice:string; lineTotal:string; requestedUnitPrice:string;
 authorizedUnitPrice:string; minimumPrice:string; approvedCost?:string; issues:string[];
 discountRequestedOverride:boolean; configuredDiscountLimit:string;
};
export type PriceChanges={productId:string;price:string}[];
export type ApprovalPayload={customer:string; items:ApprovalLine[]; shippingAmount?:string; repairAmount?:string; draft?:SaleDraft; adjustments?:PriceChanges};

function approverWhere(locationId:string, excludedId?:string,adminOnly=false):Prisma.UserWhereInput {
 return {id:excludedId?{not:excludedId}:undefined,active:true,NOT:{blockedModules:{has:"sales"}},
  roles:{some:{role:{key:{in:adminOnly?["ADMIN","SUPERADMIN"]:INVOICE_MANAGER_ROLES},permissions:{some:{permissionKey:"sales.approve"}}}}},
  OR:[{locations:{some:{locationId}}},{roles:{some:{role:{permissions:{some:{permissionKey:"inventory.all"}}}}}}],
 };
}

export async function availableApprovers(db:PrismaClient,actor:Principal,sessionId:string,includeSelf=false,adminOnly=false) {
 const session=await db.cashSession.findFirst({where:{id:sessionId,closedAt:null,register:{active:true}},include:{register:true}});
 if(!session)throw new PosError("La caja no está disponible.");
 assertAccess(actor,"sales.use",{locationId:session.register.locationId});
 if(session.openedById!==actor.id)assertAccess(actor,"sales.cancel",{locationId:session.register.locationId});
 const users=await db.user.findMany({where:approverWhere(session.register.locationId,includeSelf?undefined:actor.id,adminOnly),select:{id:true,name:true,email:true},orderBy:[{name:"asc"},{id:"asc"}]});
 return users.map(user=>({...user,isSelf:user.id===actor.id}));
}

async function inspectDraft(tx:Tx,data:SaleDraft,locationId:string,context:Awaited<ReturnType<typeof pricingContext>>,requesterPermissions:string[]) {
 const balances=await tx.stockBalance.findMany({where:{locationId,productId:{in:data.items.map(line=>line.productId)}}});
 const original=data.correctionOfId?await tx.posSale.findFirst({where:{id:data.correctionOfId,cancellation:null,session:{register:{locationId}}},include:{items:true}}):null;
 const items:ApprovalLine[]=[];
 for(const line of data.items){
  const product=context.products.find(p=>p.id===line.productId);
  if(!product?.active||product.currency!=="DOP")throw new PosError("Producto no disponible.");
  const balance=balances.find(balance=>balance.productId===product.id);
  const returned=original?.items.find(item=>item.productId===product.id);
  const cost=returned
   ?returnPlan({quantity:balance?.onHand??0,cost:balance?.averageCost?.toFixed(4)??null},{quantity:returned.quantity,unitCost:returned.unitCost.toFixed(4)},true).cost
   :balance?.averageCost?.toFixed(4);
  if(cost==null)throw new PosError(product.sku+": falta el costo del producto.");
  const priced=priceLine(product,line,{wholesaleCustomer:context.customer?.wholesale??false,wholesaleOverride:true,manualAllowed:requesterPermissions.includes("sales.price.manual"),discountAllowed:true,discountOverride:true,allowComplimentary:true});
  const minimum=minimumSalePrice(cost,context.company.minimumMarkupPercent,product.minMarkupPercent);
  const below=priced.total<minimum.cents*line.quantity;
  if(!line.complimentary)reviewedMinimum(priced.total,line.quantity,cost,context.company.minimumMarkupPercent,product.minMarkupPercent,product.sku,cost);
  const issues:string[]=[];
  if(line.priceMode==="WHOLESALE"&&!context.customer?.wholesale&&!requesterPermissions.includes("sales.wholesale.override"))issues.push("Excepción mayorista");
  if(line.complimentary)issues.push("Producto bonificado al 100 %");
  else if(below)issues.push("Por debajo del mínimo");
  items.push({...line,name:product.name,sku:product.sku,unitPrice:priced.unitPrice,lineTotal:amount(priced.total),
   requestedUnitPrice:(priced.total/line.quantity/100).toFixed(2),
   authorizedUnitPrice:minimum.price,
   minimumPrice:minimum.price,approvedCost:below||line.complimentary?cost:undefined,issues,
   configuredDiscountLimit:amount(priced.configuredDiscountLimit),discountRequestedOverride:priced.discountOverrideUsed});
 }
 return {customer:context.customer?.name||data.customerName||"Consumidor",items,shippingAmount:data.shippingAmount,repairAmount:data.repairAmount};
}

function jsonPayload(value:ApprovalPayload):Prisma.InputJsonValue {
 return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

export async function requestPriceApproval(db:PrismaClient,actor:Principal,input:unknown,reason:string,assignedToId?:string){
 assertAccess(actor,"sales.use");const data=saleSchema.parse(input);
 if(reason.trim().length<5||reason.length>300)throw new PosError("Explica el motivo de la autorización (5 a 300 caracteres).");
 return db.$transaction(async tx=>{
  const session=await tx.cashSession.findUnique({where:{id:data.sessionId},include:{register:true}});
  if(!session||session.closedAt||!session.register.active)throw new PosError("La caja no está disponible.");
  const locationId=session.register.locationId;
  assertAccess(actor,"sales.use",{locationId,moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"sales"}}))?.enabled??false});
  if(session.openedById!==actor.id){
   if(!data.correctionOfId)throw new PosError("La caja pertenece a otro usuario.");
   assertAccess(actor,"sales.cancel",{locationId});
  }
  if(assignedToId&&!await tx.user.findFirst({where:{AND:[{id:assignedToId},approverWhere(locationId)]},select:{id:true}}))throw new PosError("Elige un supervisor o administrador habilitado en esta ubicación.");
  if(data.items.some(item=>item.complimentary)){
   if(!assignedToId)throw new PosError("Selecciona un administrador para autorizar la bonificación.");
   await requireBonusAdmin(tx,assignedToId);
  }
  const lock="sale:"+data.key;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))::text`;
  if(await tx.posSale.findUnique({where:{key:data.key},select:{id:true}}))throw new PosError("Ya se cobró esta venta.");
  const context=await pricingContext(tx,data), details=await inspectDraft(tx,data,locationId,context,actor.permissions);
  if(!details.items.some(item=>item.issues.length))throw new PosError("Este ticket no tiene precios que requieran autorización.");
  await tx.priceApproval.updateMany({where:{saleKey:data.key,requestedById:actor.id,status:{in:["PENDING","APPROVED","ADJUSTED"]},usedAt:null},data:{status:"SUPERSEDED"}});
  const {approvalId:_,...draft}=data;
  const request=await tx.priceApproval.create({data:{saleKey:data.key,requestedById:actor.id,assignedToId,locationId,fingerprint:context.fingerprint,payload:jsonPayload({...details,draft}),reason:reason.trim(),expiresAt:new Date(Date.now()+15*60*1000)}});
  await tx.auditEvent.create({data:{actorId:actor.id,action:"pricing.approval.request",entity:"PriceApproval",entityId:request.id,metadata:{assignedToId:assignedToId??null}}});
  return request;
 });
}

export async function authorizedActor(tx:Tx,id:string,request:{requestedById:string;assignedToId:string|null;locationId:string},allowSelf=false) {
 const selfAllowed=allowSelf&&request.assignedToId===id;
 const user=await tx.user.findFirst({where:{AND:[{id},approverWhere(request.locationId,selfAllowed?undefined:request.requestedById)]},
  include:{roles:{include:{role:{include:{permissions:true}}}},locations:true}});
 if(!user||(request.assignedToId&&request.assignedToId!==id))throw new PosError("No tienes permiso para atender esta solicitud en esta ubicación.");
 return {id:user.id,active:user.active,permissions:user.roles.flatMap(r=>r.role.permissions.map(p=>p.permissionKey)),locationIds:user.locations.map(l=>l.locationId)};
}

export async function decidePriceApproval(db:PrismaClient,actor:Principal,id:string,approve:boolean,adjustments:PriceChanges=[],method:"remote"|"device"="remote"){
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "PriceApproval" WHERE id=${id} FOR UPDATE`;
  const request=await tx.priceApproval.findUniqueOrThrow({where:{id}});
  assertAccess(actor,"sales.approve",{locationId:request.locationId,moduleEnabled:(await tx.moduleSetting.findUnique({where:{key:"sales"}}))?.enabled??false});
  await authorizedActor(tx,actor.id,request,method==="device");
  if(request.status!=="PENDING"||request.expiresAt<=new Date())throw new PosError("La solicitud ya fue atendida o venció.");
  const payload=request.payload as unknown as ApprovalPayload;
  let fingerprint=request.fingerprint, updated:Prisma.InputJsonValue|undefined;
  if(approve){
   if(!payload.draft)throw new PosError("Solicita de nuevo este ticket para verificar los precios vigentes.");
   const draft=saleSchema.parse(payload.draft);
   const session=await tx.cashSession.findFirst({where:{id:draft.sessionId,...(draft.correctionOfId?{}:{openedById:request.requestedById}),closedAt:null,register:{active:true,locationId:request.locationId}}});
   if(!session)throw new PosError("La caja de este ticket ya no está disponible.");
   const original=await pricingContext(tx,draft);
   if(original.fingerprint!==fingerprint)throw new PosError("Cambió el precio o la configuración del ticket. Pide una nueva solicitud.");
   if(adjustments.some(change=>!payload.items.some(item=>item.productId===change.productId&&item.issues.length)))throw new PosError("Solo puedes ajustar las líneas resaltadas.");
   const updatedDraft=adjustDraftPrices(draft,adjustments);
   if(draft.items.some(item=>item.complimentary))await requireBonusAdmin(tx,actor.id);
   const context=adjustments.length?await pricingContext(tx,updatedDraft):original;
   const requester=await tx.user.findUniqueOrThrow({where:{id:request.requestedById},include:{roles:{include:{role:{include:{permissions:true}}}}}});
   if(!requester.active)throw new PosError("El usuario que solicitó la autorización está inactivo.");
   const details=await inspectDraft(tx,updatedDraft,request.locationId,context,requester.roles.flatMap(r=>r.role.permissions.map(p=>p.permissionKey)));
   fingerprint=context.fingerprint;
   updated=jsonPayload({...details,draft:updatedDraft,adjustments});
  }
  const status=approve?(adjustments.length?"ADJUSTED":"APPROVED"):"REJECTED";
  await tx.priceApproval.update({where:{id},data:{approvedById:actor.id,status,fingerprint,payload:updated}});
  await tx.auditEvent.create({data:{actorId:actor.id,action:approve?"pricing.approval.approve":"pricing.approval.reject",entity:"PriceApproval",entityId:id,metadata:{method,selfAuthorized:actor.id===request.requestedById,adjustments}}});
 });
}

export function adjustDraftPrices(draft:SaleDraft,adjustments:PriceChanges):SaleDraft {
 if(new Set(adjustments.map(row=>row.productId)).size!==adjustments.length)throw new PosError("Hay productos ajustados más de una vez.");
 const prices=new Map(adjustments.map(row=>[row.productId,amount(units(row.price))]));
 return {...draft,items:draft.items.map(item=>{
  const price=prices.get(item.productId);
  if(price===undefined)return item;
  if(item.priceMode==="MANUAL")return {...item,manualPrice:price,discountPercent:"0",discountAmount:"0",finalUnitPrice:undefined};
  return {...item,complimentary:undefined,discountPercent:"0",discountAmount:"0",discountType:"AMOUNT",finalUnitPrice:price};
 })};
}

export async function approveAtRegister(db:PrismaClient,requester:Principal,id:string,password:string){
 const request=await db.priceApproval.findFirst({where:{id,requestedById:requester.id,status:"PENDING",expiresAt:{gt:new Date()}}});
 if(!request?.assignedToId)throw new PosError("Selecciona un autorizador y solicita la aprobación primero.");
 const approver=await authorizedActor(db,request.assignedToId,request,true);
 await verifyRegisterApproverPassword(db,approver.id,password);
 await decidePriceApproval(db,approver,id,true,[],"device");
}

export async function verifyRegisterApproverPassword(db:PrismaClient,approverId:string,password:string){
 const key="price-approval-password:"+approverId;
 const allowed=await db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key},0))::text`;
  const now=Date.now(), rate=await tx.rateLimit.findUnique({where:{key}});
  const count=rate&&now-Number(rate.lastRequest)<60000?rate.count:0;
  if(count>=5)return false;
  await tx.rateLimit.upsert({where:{key},create:{key,count:1,lastRequest:BigInt(now)},update:{count:count+1,lastRequest:BigInt(now)}});
  return true;
 });
 if(!allowed)throw new PosError("Demasiados intentos. Espera un minuto o solicita una respuesta a distancia.");
 const account=await db.account.findUnique({where:{providerId_accountId:{providerId:"credential",accountId:approverId}},select:{password:true}});
 if(!account?.password||!await verifyPassword({hash:account.password,password}))throw new PosError("La contraseña del autorizador no coincide.");
}

export async function validateApproval(tx:Tx,actor:Principal,id:string|undefined,fingerprint:string,locationId:string){
 if(!id)return null;
 await tx.$queryRaw`SELECT id FROM "PriceApproval" WHERE id=${id} FOR UPDATE`;
 const approval=await tx.priceApproval.findUnique({where:{id}});
 if(!approval||!["APPROVED","ADJUSTED"].includes(approval.status)||approval.usedAt||approval.requestedById!==actor.id||approval.locationId!==locationId||approval.fingerprint!==fingerprint||approval.expiresAt<=new Date()||!approval.approvedById)throw new PosError("La autorización no corresponde a este ticket, venció o ya fue utilizada. Solicita otra.");
 await authorizedActor(tx,approval.approvedById,approval,true);
 const payload=approval.payload as unknown as ApprovalPayload;
 if(payload.items.some(item=>item.complimentary))await requireBonusAdmin(tx,approval.approvedById);
 return payload;
}

async function requireBonusAdmin(tx:Tx,id:string){
 if(!await tx.userRole.count({where:{userId:id,role:{key:{in:["ADMIN","SUPERADMIN"]}}}}))throw new PosError("Solo un administrador puede autorizar productos bonificados.");
}
