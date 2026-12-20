import type {Prisma} from "@/generated/client-commercial/client";
import type {Principal} from "@/modules/identity/policy";

export function invoiceOwnerScope(actor:Principal):Prisma.PosSaleWhereInput {
  const owner={
    createdById:actor.id,
    ...(actor.permissions.includes("inventory.all")?{}:{session:{register:{locationId:{in:actor.locationIds}}}}),
  };
  return {OR:[{...owner,correctionOfId:null},{correctionRoot:{original:owner}}]};
}

export function invoiceVisibility(actor:Principal):Prisma.PosSaleWhereInput {
  const allLocations=actor.permissions.includes("inventory.all");
  const canReadAll=actor.permissions.includes("sales.read")||actor.permissions.includes("sales.cancel");
  if(allLocations&&canReadAll)return {};
  const scope=allLocations?{}:{session:{register:{locationId:{in:actor.locationIds}}}};
  return {OR:[
    {...scope,...(canReadAll?{}:{createdById:actor.id})},
    {correctionRoot:{original:{...scope,createdById:actor.id}}},
  ]};
}

export function invoiceStatus(sale:{cancellation?:{kind:string}|null;correctionOfId?:string|null}){
  if(sale.cancellation?.kind==="CORRECTION")return "Factura fue corregida";
  if(sale.cancellation)return "Factura anulada";
  if(sale.correctionOfId)return "Corregida vigente";
  return "Vigente";
}
