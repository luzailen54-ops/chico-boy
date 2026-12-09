import { createHash, randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "@/generated/client-commercial/client";
import { assertAccess, type Principal } from "@/modules/identity/policy";
import { authorizedActor, verifyRegisterApproverPassword } from "./approvals";
import { PosError } from "./domain";

type Tx = Prisma.TransactionClient;
const hashToken = (token:string) => createHash("sha256").update(token).digest("hex");
const expiresIn = (seconds:number) => new Date(Date.now() + seconds * 1000);

async function lockRequest(tx:Tx,id:string) {
  await tx.$queryRaw`SELECT "id" FROM "DrawerOpeningRequest" WHERE "id"=${id} FOR UPDATE`;
  const request=await tx.drawerOpeningRequest.findUnique({where:{id}});
  if(!request)throw new PosError("Solicitud no disponible.");
  return request;
}

async function liveDrawerSession(tx:Tx,sessionId:string,requesterId:string) {
  await tx.$queryRaw`SELECT "id" FROM "CashSession" WHERE "id"=${sessionId} FOR SHARE`;
  const [session, module, requester]=await Promise.all([
    tx.cashSession.findFirst({where:{id:sessionId,openedById:requesterId,closedAt:null,register:{active:true}},include:{register:true}}),
    tx.moduleSetting.findUnique({where:{key:"sales"}}),
    tx.user.findFirst({where:{id:requesterId,active:true,roles:{some:{role:{permissions:{some:{permissionKey:"sales.use"}}}}}},select:{id:true}}),
  ]);
  if(!session||!module?.enabled||!requester)throw new PosError("La sesión de caja ya no está disponible.");
  return session;
}

export async function requestDrawerOpening(db:PrismaClient, actor:Principal, sessionId:string, recipient:string, reason:string) {
  return db.$transaction(async tx=>{
    const lock="drawer:"+sessionId;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))::text`;
    const session=await liveDrawerSession(tx,sessionId,actor.id);
    const locationId=session.register.locationId;
    assertAccess(actor,"sales.use",{locationId});
    await authorizedActor(tx,recipient,{assignedToId:recipient,requestedById:actor.id,locationId});
    if(await tx.drawerOpeningRequest.findFirst({where:{sessionId,requestedById:actor.id,createdAt:{gt:expiresIn(-5)}}})){
      throw new PosError("Espera unos segundos antes de enviar otra solicitud.");
    }
    await tx.drawerOpeningRequest.updateMany({
      where:{sessionId,requestedById:actor.id,status:{in:["PENDING","APPROVED"]}},data:{status:"SUPERSEDED",tokenHash:null,tokenExpiresAt:null},
    });
    const request=await tx.drawerOpeningRequest.create({data:{sessionId,locationId,requestedById:actor.id,assignedToId:recipient,reason,expiresAt:expiresIn(300)}});
    await tx.auditEvent.create({data:{actorId:actor.id,action:"drawer.request",entity:"DrawerOpeningRequest",entityId:request.id,metadata:{reason,recipient,sessionId}}});
    return {id:request.id,status:request.status};
  });
}

export async function decideDrawerOpening(db:PrismaClient,actor:Principal,id:string,approve:boolean,method:"remote"|"device"="remote") {
  await db.$transaction(async tx=>{
    const request=await lockRequest(tx,id);
    await authorizedActor(tx,actor.id,request);
    assertAccess(actor,"sales.approve",{locationId:request.locationId});
    if(request.status!=="PENDING"||request.expiresAt<=new Date())throw new PosError("La solicitud ya fue atendida o venció.");
    if(approve){
      const session=await liveDrawerSession(tx,request.sessionId,request.requestedById);
      if(session.register.locationId!==request.locationId)throw new PosError("Cambió la ubicación de la caja.");
    }
    await tx.drawerOpeningRequest.update({where:{id},data:{status:approve?"APPROVED":"REJECTED"}});
    await tx.auditEvent.create({data:{actorId:actor.id,action:approve?"drawer.approve":"drawer.reject",entity:"DrawerOpeningRequest",entityId:id,metadata:{method}}});
  });
}

export async function approveDrawerAtDevice(db:PrismaClient,requester:Principal,id:string,password:string){
  const request=await db.drawerOpeningRequest.findFirst({where:{id,requestedById:requester.id,status:"PENDING",expiresAt:{gt:new Date()}}});
  if(!request)throw new PosError("La solicitud ya fue atendida o venció.");
  assertAccess(requester,"sales.use",{locationId:request.locationId});
  const approver=await authorizedActor(db,request.assignedToId,request);
  await verifyRegisterApproverPassword(db,approver.id,password);
  await decideDrawerOpening(db,approver,id,true,"device");
}

export async function issueDrawerToken(db:PrismaClient,actor:Principal,id:string){
  const token=randomBytes(32).toString("base64url");
  return db.$transaction(async tx=>{
    const request=await lockRequest(tx,id);
    assertAccess(actor,"sales.use",{locationId:request.locationId});
    if(request.requestedById!==actor.id||request.status!=="APPROVED"||request.expiresAt<=new Date())throw new PosError("La autorización ya no está disponible.");
    await liveDrawerSession(tx,request.sessionId,actor.id);
    await tx.drawerOpeningRequest.update({where:{id},data:{tokenHash:hashToken(token),tokenExpiresAt:expiresIn(45)}});
    return token;
  });
}

export async function authorizeDrawerPrint(db:PrismaClient,actor:Principal,id:string){
  await db.$transaction(async tx=>{
    const request=await lockRequest(tx,id);
    assertAccess(actor,"sales.use",{locationId:request.locationId});
    if(request.requestedById!==actor.id||request.status!=="APPROVED"||request.expiresAt<=new Date())throw new PosError("La autorización ya no está disponible.");
    const session=await liveDrawerSession(tx,request.sessionId,actor.id);
    if(session.register.locationId!==request.locationId)throw new PosError("Cambió la ubicación de la caja.");
    await authorizedActor(tx,request.assignedToId,request);
    await tx.drawerOpeningRequest.update({where:{id},data:{status:"PRINT_REQUESTED",claimedAt:new Date(),tokenHash:null,tokenExpiresAt:null}});
    await tx.auditEvent.create({data:{
      actorId:actor.id,action:"drawer.print.request",entity:"DrawerOpeningRequest",entityId:id,
      metadata:{authorizedBy:request.assignedToId,sessionId:request.sessionId},
    }});
  });
}

export async function claimDrawerToken(db:PrismaClient,token:string){
  return db.$transaction(async tx=>{
    const tokenHash=hashToken(token);
    const match=await tx.drawerOpeningRequest.findUnique({where:{tokenHash},select:{id:true}});
    if(!match)throw new PosError("Orden de cajón no disponible.");
    const request=await lockRequest(tx,match.id);
    const now=new Date();
    if(request.tokenHash!==tokenHash||request.status!=="APPROVED"||!request.tokenExpiresAt||request.tokenExpiresAt<=now||request.expiresAt<=now){
      throw new PosError("Orden de cajón vencida o utilizada.");
    }
    const session=await liveDrawerSession(tx,request.sessionId,request.requestedById);
    if(session.register.locationId!==request.locationId)throw new PosError("Cambió la ubicación de la caja.");
    await authorizedActor(tx,request.assignedToId,request);
    await tx.drawerOpeningRequest.update({where:{id:request.id},data:{status:"SENDING",claimedAt:now}});
    await tx.auditEvent.create({data:{actorId:request.requestedById,action:"drawer.claim",entity:"DrawerOpeningRequest",entityId:request.id,metadata:{authorizedBy:request.assignedToId,sessionId:request.sessionId}}});
  });
}

export async function reportDrawerResult(db:PrismaClient,token:string,sent:boolean){
  await db.$transaction(async tx=>{
    const tokenHash=hashToken(token);
    const match=await tx.drawerOpeningRequest.findUnique({where:{tokenHash},select:{id:true}});
    if(!match)throw new PosError("Orden de cajón no disponible.");
    const request=await lockRequest(tx,match.id);
    if(request.tokenHash!==tokenHash||request.status!=="SENDING"||!request.claimedAt||request.claimedAt<expiresIn(-120)){
      throw new PosError("Orden de cajón ya atendida.");
    }
    await tx.drawerOpeningRequest.update({where:{id:request.id},data:{status:sent?"SENT":"FAILED",tokenHash:null,tokenExpiresAt:null}});
    await tx.auditEvent.create({data:{actorId:request.requestedById,action:sent?"drawer.sent":"drawer.failed",entity:"DrawerOpeningRequest",entityId:request.id,metadata:{authorizedBy:request.assignedToId}}});
  });
}
