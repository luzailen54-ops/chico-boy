import {amount,averageCost,extendedCost,PosError,units} from "@/modules/pos/domain";
export type StockMode="OPENING"|"KEEP"|"ADD"|"REPLACE";
export function stockPlan(current:{quantity:number;reserved:number;cost:string|null},incoming:{quantity:number;cost:string},mode:StockMode){
 if(mode==="KEEP")return {quantity:current.quantity,cost:current.cost,delta:0,valueDelta:0};
 const quantity=mode==="ADD"?current.quantity+incoming.quantity:incoming.quantity;
 if(quantity<current.reserved)throw new PosError("La cantidad final no puede ser menor que las unidades reservadas.");
 if(quantity<0||quantity>1000000)throw new PosError("La cantidad final debe estar entre 0 y 1.000.000.");
 if(current.quantity>0&&current.cost===null)throw new PosError("Falta el costo actual del inventario. Define su valoración antes de modificar existencias.");
 const oldCost=units(current.cost??"0",4),incomingCost=units(incoming.cost,4);
 const cost=mode==="ADD"?(incoming.quantity===0?current.cost:amount(averageCost(current.quantity,oldCost,incoming.quantity,incomingCost),4)):incoming.cost;
 const valueDelta=extendedCost(units(cost??"0",4),quantity)-extendedCost(oldCost,current.quantity);
 amount(valueDelta);
 return {quantity,cost,delta:quantity-current.quantity,valueDelta};
}
