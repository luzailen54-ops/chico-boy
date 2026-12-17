import {z} from "zod";
import {amount,units,averageCost,extendedCost,PosError} from "./domain";
export const cancellationRequestSchema=z.object({
  key:z.uuid(),saleId:z.uuid(),sessionId:z.uuid(),reason:z.string().trim().min(5).max(300),restock:z.boolean(),confirmed:z.literal(true),
  refunds:z.array(z.object({paymentId:z.uuid(),reference:z.string().trim().max(100)})).max(10),
  creditDisposition:z.enum(["REFUND","CUSTOMER_CREDIT"]).optional(),
  creditTreasuryAccountId:z.uuid().optional(),
  creditReference:z.string().trim().max(120).default(""),
  cashRefundAccountId:z.uuid().optional(),
});
export const cancellationSchema=cancellationRequestSchema.extend({refunds:cancellationRequestSchema.shape.refunds.min(1)});
export function returnPlan(current:{quantity:number;cost:string|null},item:{quantity:number;unitCost:string},restock:boolean){
 if(!restock)return {quantity:current.quantity,cost:current.cost,delta:0};
 const quantity=current.quantity+item.quantity;if(quantity>1000000||current.quantity<0)throw new PosError("La devolución excede la existencia máxima. Revisa el inventario.");
 if(current.quantity>0&&current.cost===null)throw new PosError("Define el costo de la existencia actual antes de reintegrar esta mercancía.");
 const previous=extendedCost(units(current.cost??"0",4),current.quantity),cost=amount(averageCost(current.quantity,units(current.cost??"0",4),item.quantity,units(item.unitCost,4)),4);
 return {quantity,cost,delta:extendedCost(units(cost,4),quantity)-previous};
}
