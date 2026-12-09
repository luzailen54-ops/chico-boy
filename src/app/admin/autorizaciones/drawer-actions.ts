"use server";

import { z } from "zod";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { approveDrawerAtDevice, authorizeDrawerPrint, decideDrawerOpening, issueDrawerToken, requestDrawerOpening } from "@/modules/pos/drawer-opening";
import { PosError } from "@/modules/pos/domain";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const message=(error:unknown)=>error instanceof PosError?error.message:"No se pudo procesar la apertura. Revisa la caja y tus permisos.";

export async function requestDrawerAction(sessionId:string,recipient:string,reason:string){
  try{
    const actor=await requirePermission("sales.use","sales");
    const detail=z.string().trim().min(5).max(250).parse(reason);
    const request=await requestDrawerOpening(db,actor,z.uuid().parse(sessionId),z.uuid().parse(recipient),detail);
    revalidatePath("/admin/autorizaciones");
    return {...request,error:""};
  }catch(error){return {id:"",status:"",error:message(error)};}
}

export async function approveDrawerAtDeviceAction(id:string,password:string){
  try{
    const actor=await requirePermission("sales.use","sales");
    await approveDrawerAtDevice(db,actor,z.uuid().parse(id),z.string().min(1).max(128).parse(password));
    revalidatePath("/admin/autorizaciones");
    return {error:""};
  }catch(error){return {error:message(error)};}
}

export async function drawerStatusAction(id:string){
  const actor=await requirePermission("sales.use","sales");
  const parsed=z.uuid().safeParse(id);
  if(!parsed.success)return "MISSING";
  const request=await db.drawerOpeningRequest.findFirst({where:{id:parsed.data,requestedById:actor.id}});
  if(!request)return "MISSING";
  if((request.status==="PENDING"||request.status==="APPROVED")&&request.expiresAt<=new Date())return "EXPIRED";
  if(request.status==="SENDING"&&request.claimedAt&&Date.now()-request.claimedAt.getTime()>120000)return "UNKNOWN";
  return request.status;
}

export async function drawerTokenAction(id:string){
  try{
    const actor=await requirePermission("sales.use","sales");
    return {token:await issueDrawerToken(db,actor,z.uuid().parse(id)),error:""};
  }catch(error){return {token:"",error:message(error)};}
}

export async function drawerPrintAction(id:string){
  try{
    const actor=await requirePermission("sales.use","sales");
    await authorizeDrawerPrint(db,actor,z.uuid().parse(id));
    return {error:""};
  }catch(error){return {error:message(error)};}
}

export async function decideDrawerAction(form:FormData){
  let error="";
  try{
    const actor=await requirePermission("sales.approve","sales");
    const decision=z.enum(["approve","reject"]).parse(form.get("decision"));
    await decideDrawerOpening(db,actor,z.uuid().parse(form.get("id")),decision==="approve");
  }catch(cause){error=message(cause);}
  revalidatePath("/admin/autorizaciones");
  redirect(error?`/admin/autorizaciones?error=${encodeURIComponent(error)}`:"/admin/autorizaciones");
}
