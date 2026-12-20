"use server";

import {z} from "zod";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ROUTES_MANAGE,ROUTES_MODULE,ROUTES_USE} from "@/modules/identity/policy";
import {amount,PosError,units} from "@/modules/pos/domain";
import {issueRouteSale,routeScope} from "@/modules/routes/sales";
import {customerFields} from "@/modules/customers/fields";
import {AccessError} from "@/shared/errors";

export async function setRoutesEnabled(form:FormData){
  const actor=await requirePermission("settings.manage");
  const enabled=form.get("enabled")==="1";
  await db.$transaction(async tx=>{
    await tx.moduleSetting.upsert({where:{key:"routes"},create:{key:"routes",enabled},update:{enabled}});
    await tx.auditEvent.create({data:{actorId:actor.id,action:"routes.settings",entity:"ModuleSetting",entityId:"routes",metadata:{enabled}}});
  });
  revalidatePath("/admin","layout");
  redirect("/admin/configuracion?saved=1");
}

export async function createRoute(form:FormData){
  const actor=await requirePermission(ROUTES_MANAGE,ROUTES_MODULE);
  let id:string;
  try{
    const data=z.object({name:z.string().trim().min(2).max(100),markup:z.string()}).parse(Object.fromEntries(form));
    const markup=units(data.markup);
    if(markup>100000)throw new PosError("El recargo máximo es 1000 %.");
    id=await db.$transaction(async tx=>{
      const route=await tx.salesRoute.create({data:{name:data.name,markupPercent:amount(markup)}});
      await tx.auditEvent.create({data:{actorId:actor.id,action:"routes.create",entity:"SalesRoute",entityId:route.id}});
      return route.id;
    });
  }catch(error){
    redirect(`/admin/rutas/inventario?${new URLSearchParams({error:error instanceof PosError?error.message:"Revisa el nombre y el recargo. El nombre de la ruta debe ser único."})}`);
  }
  redirect(`/admin/rutas/inventario?route=${id}`);
}

export async function countRouteProduct(form:FormData){
  const actor=await requirePermission(ROUTES_MANAGE,ROUTES_MODULE);
  const routeId=String(form.get("routeId")??"");
  try{
    const input=z.object({
      routeId:z.uuid(),productId:z.uuid(),quantity:z.string().regex(/^\d{1,7}$/).transform(Number),
      price:z.string(),reason:z.string().trim().max(150).default(""),
    }).parse(Object.fromEntries(form));
    const cents=input.price.trim()?units(input.price):null;
    if(cents===0)throw new PosError("El precio de ruta debe ser mayor que cero.");
    const useMarkup=form.get("useMarkup")==="on";
    if(useMarkup&&cents!==null)throw new PosError("Elige un precio fijo o el recargo de la ruta.");
    await db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT id FROM "SalesRoute" WHERE id=${input.routeId} FOR UPDATE`;
      if(!await tx.salesRoute.findFirst({where:{id:input.routeId,active:true}}))throw new PosError("Selecciona una ruta activa.");
      if(!await tx.product.findFirst({where:{id:input.productId,active:true,currency:"DOP"}}))throw new PosError("Selecciona un producto activo.");
      const where={routeId_productId:{routeId:input.routeId,productId:input.productId}};
      const previous=await tx.routeProduct.findUnique({where});
      const routePrice=cents!==null?amount(cents):useMarkup?null:previous?.routePrice??null;
      await tx.routeProduct.upsert({
        where,create:{routeId:input.routeId,productId:input.productId,quantity:input.quantity,routePrice},
        update:{quantity:input.quantity,routePrice},
      });
      await tx.auditEvent.create({data:{actorId:actor.id,action:"routes.stock.count",entity:"SalesRoute",entityId:input.routeId,
        metadata:{productId:input.productId,previous:previous?.quantity??0,quantity:input.quantity,reason:input.reason||null,routePrice:routePrice?.toString()??null},
      }});
    });
  }catch(error){
    redirect(`/admin/rutas/inventario?${new URLSearchParams({route:routeId,error:error instanceof PosError?error.message:"Revisa el producto, la cantidad, el precio y el motivo."})}`);
  }
  redirect(`/admin/rutas/inventario?${new URLSearchParams({route:routeId,saved:"1"})}`);
}

export async function registerRouteCustomer(
  _state:{error?:string;customer?:{id:string;name:string}},form:FormData,
):Promise<{error?:string;customer?:{id:string;name:string}}>{
  try{
    const actor=await requirePermission(ROUTES_USE,ROUTES_MODULE);
    const routeId=z.uuid().parse(form.get("routeId"));
    const input=customerFields.safeParse(Object.fromEntries(form));
    if(!input.success)return {error:"Revisa el nombre, el documento, el correo y el RNC opcional."};
    const customer=await db.$transaction(async tx=>{
      if(!await tx.salesRoute.findFirst({where:{id:routeId,...routeScope(actor)},select:{id:true}}))throw new PosError("Selecciona una ruta asignada.");
      const {email,rnc,...fields}=input.data;
      const created=await tx.customer.create({data:{...fields,email:email||null,rnc:rnc||null},select:{id:true,name:true}});
      await tx.salesRouteCustomer.create({data:{routeId,customerId:created.id}});
      await tx.auditEvent.create({data:{actorId:actor.id,action:"routes.customer.create",entity:"Customer",entityId:created.id,metadata:{routeId}}});
      return created;
    });
    revalidatePath("/admin/clientes");
    revalidatePath("/admin/rutas/clientes");
    return {customer};
  }catch(error){
    if(error&&typeof error==="object"&&"code" in error&&error.code==="P2002")return {error:"Ese documento ya está registrado. Busca al cliente para usar su ficha."};
    return {error:error instanceof PosError||error instanceof AccessError?error.message:"No se pudo registrar el cliente."};
  }
}

export async function issueRouteSaleAction(_state:{error?:string},form:FormData):Promise<{error?:string}>{
  let id:string;
  try{
    const actor=await requirePermission(ROUTES_USE,ROUTES_MODULE);
    const invoice=await issueRouteSale(db,actor,{...Object.fromEntries(form),items:JSON.parse(String(form.get("items")??"[]"))});
    id=invoice.id;
  }catch(error){
    return {error:error instanceof PosError||error instanceof AccessError?error.message:"No se pudo registrar la factura. Verifica los datos y reintenta."};
  }
  revalidatePath("/admin/rutas","layout");
  redirect(`/admin/rutas/facturas/${id}`);
}
