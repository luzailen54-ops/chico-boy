import { db } from "@/infrastructure/database";
import type { Principal } from "@/modules/identity/policy";
import { decideDrawerAction } from "./drawer-actions";

export async function DrawerRequests({actor}:{actor:Principal}){
  if(!actor.permissions.includes("sales.approve"))return null;
  const requests=await db.drawerOpeningRequest.findMany({
    where:{assignedToId:actor.id,status:"PENDING",expiresAt:{gt:new Date()},...(actor.permissions.includes("inventory.all")?{}:{locationId:{in:actor.locationIds}})},
    orderBy:{createdAt:"desc"},take:20,
  });
  if(!requests.length)return null;
  const [users,sessions]=await Promise.all([
    db.user.findMany({where:{id:{in:requests.map(row=>row.requestedById)}},select:{id:true,name:true}}),
    db.cashSession.findMany({where:{id:{in:requests.map(row=>row.sessionId)}},select:{id:true,register:{select:{name:true,branch:{select:{name:true}}}}}}),
  ]);
  return <section className="my-6 space-y-3" aria-label="Solicitudes de apertura de cajón">
    <h2 className="text-xl font-bold">Aperturas de cajón pendientes</h2>
    {requests.map(request=>{
      const register=sessions.find(row=>row.id===request.sessionId)?.register;
      return <article key={request.id} className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="font-semibold">{register?`${register.branch.name} · ${register.name}`:"Caja"}</p>
        <p className="my-2 text-sm">{users.find(user=>user.id===request.requestedById)?.name??"Usuario"} solicita abrir el cajón sin venta.</p>
        <p className="text-sm"><strong>Motivo</strong> {request.reason}</p>
        <form action={decideDrawerAction} className="mt-3 flex flex-wrap gap-3">
          <input type="hidden" name="id" value={request.id}/>
          <button name="decision" value="approve" className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Autorizar apertura</button>
          <button name="decision" value="reject" className="rounded-lg border border-red-300 px-4 py-2 text-red-700">Rechazar</button>
        </form>
      </article>;
    })}
  </section>;
}
