import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {ROUTES_MODULE,ROUTES_USE} from "@/modules/identity/policy";
import {PosError,units} from "@/modules/pos/domain";
import {outstandingDebts,synchronizeCashCollection} from "@/modules/routes/collections";
import {routeScope} from "@/modules/routes/sales";
import {AccessError} from "@/shared/errors";

const headers={"Cache-Control":"private, no-store"};
function failure(error:unknown){
  const expected=error instanceof AccessError||error instanceof PosError;
  return Response.json({error:expected?error.message:"No se pudo completar la operación."},
    {status:error instanceof AccessError?error.status:error instanceof PosError?400:503,headers});
}

export async function GET(request:Request){
  try{
    const actor=await requirePermission(ROUTES_USE,ROUTES_MODULE);
    const id=new URL(request.url).searchParams.get("route")??"";
    const route=await db.salesRoute.findFirst({where:{id,...routeScope(actor)},select:{id:true,name:true}});
    if(!route)throw new AccessError(403,"Tu usuario no tiene acceso a esta ruta.");
    const debts=await outstandingDebts(db,route.id);
    if(debts.length>5000)throw new PosError("La ruta supera el límite de 5000 facturas pendientes para descargar.");
    return Response.json({
      route,operatorId:actor.id,savedAt:new Date().toISOString(),
      debts:debts.map(debt=>({...debt,dueDate:debt.dueDate.toISOString().slice(0,10),balance:units(debt.balance)})),
    },{headers});
  }catch(error){return failure(error);}
}

export async function POST(request:Request){
  try{
    const site=request.headers.get("sec-fetch-site");
    if(site&&site!=="same-origin")throw new AccessError(403,"Origen de solicitud no permitido.");
    if(!request.headers.get("content-type")?.startsWith("application/json"))throw new PosError("La solicitud debe contener un cobro.");
    const actor=await requirePermission(ROUTES_USE,ROUTES_MODULE);
    return Response.json(await synchronizeCashCollection(db,actor,await request.json()),{headers});
  }catch(error){return failure(error);}
}
