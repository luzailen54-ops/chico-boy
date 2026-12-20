import {markupSchema} from "./price-floor";
import {z} from "zod";
import {amount,PosError,units} from "./domain";
export const percentSchema=z.string().refine(v=>/^\d{1,3}(?:[.,]\d{1,2})?$/.test(v)&&Number(v.replace(",","."))<=100,"El descuento debe estar entre 0 y 100 %, con hasta dos decimales.");
export const moneySchema=z.string().refine(v=>{try{units(v);return true;}catch{return false;}},"Monto inválido: usa un importe no negativo con hasta dos decimales.");
export const productPricingSchema=z.object({retailPrice2:moneySchema.nullable().optional(),minMarkupPercent:markupSchema.nullable().optional(),wholesalePrice:moneySchema.nullable().optional(),maxRetailDiscount:percentSchema.nullable().optional(),maxWholesaleDiscount:percentSchema.nullable().optional(),maxRetailDiscountAmount:moneySchema.nullable().optional(),maxWholesaleDiscountAmount:moneySchema.nullable().optional(),allowManualPrice:z.boolean().optional()});
export type PricingProduct={retailPrice2?:unknown|null;price:unknown;promotionalPrice:unknown|null;wholesalePrice:unknown|null;maxRetailDiscount:unknown|null;maxWholesaleDiscount:unknown|null;maxRetailDiscountAmount?:unknown|null;maxWholesaleDiscountAmount?:unknown|null;allowManualPrice:boolean};
export function priceLine(product:PricingProduct,line:{quantity:number;priceMode:string;discountPercent:string;discountType?:string;discountAmount?:string;manualPrice?:string|null;finalUnitPrice?:string;complimentary?:boolean},access:{wholesaleCustomer:boolean;wholesaleOverride:boolean;manualAllowed:boolean;discountOverride?:boolean;discountAllowed?:boolean;allowComplimentary?:boolean}){
 if(line.complimentary){
  if(!access.allowComplimentary)throw new PosError("La bonificación se registra desde el punto de venta.");
  const regular=units(product.price),subtotal=regular*line.quantity;
  if(regular<=0)throw new PosError("La bonificación requiere un precio regular mayor que cero.");
  return {discountOverrideUsed:true,configuredDiscountLimit:0,unitPrice:amount(regular),subtotal,discount:subtotal,total:0,
   discountPercent:"0.00",discountType:"AMOUNT",discountUnitAmount:amount(regular),priceMode:"RETAIL"};
 }
 if(!["RETAIL","RETAIL2","WHOLESALE","MANUAL"].includes(line.priceMode))throw new PosError("Tarifa no válida.");
 if(line.priceMode==="RETAIL2"&&product.retailPrice2==null)throw new PosError("Este producto no tiene precio general 2 configurado.");
 const wholesale=line.priceMode==="WHOLESALE";
 if(wholesale&&!access.wholesaleCustomer&&!access.wholesaleOverride)throw new PosError("El cliente no está registrado como mayorista. Selecciona un cliente mayorista o solicita autorización.");
 if(wholesale&&product.wholesalePrice===null)throw new PosError("Este producto no tiene precio mayorista configurado.");
 const manual=line.manualPrice!==null&&line.manualPrice!==undefined&&line.manualPrice!=="";
 if(line.priceMode==="MANUAL"&&!manual)throw new PosError("Indica el precio manual autorizado.");
 if(manual&&(!product.allowManualPrice||!access.manualAllowed))throw new PosError(product.allowManualPrice?"El precio manual requiere permiso directo del usuario.":"Este producto no permite precio manual.");
 const final=line.finalUnitPrice!==undefined;
 if(final&&!access.discountOverride)throw new PosError("El precio final requiere permiso de ajuste de precios del usuario.");
 if(final&&(manual||units(line.discountPercent)>0||units(line.discountAmount??"0")>0))throw new PosError("Escribe el precio final sin acumular otro descuento o precio manual.");
 const percent=units(percentSchema.parse(line.discountPercent)),unitAmount=units(line.discountAmount??"0"),kind=line.discountType??"PERCENT";
 if(kind!=="PERCENT"&&kind!=="AMOUNT")throw new PosError("Tipo de descuento inválido.");
 if(kind==="PERCENT"&&unitAmount>0||kind==="AMOUNT"&&percent>0)throw new PosError("Elige porcentaje o monto; no se acumulan ambos descuentos.");
 if(manual&&(percent>0||unitAmount>0))throw new PosError("Usa el precio manual autorizado sin añadir otro descuento.");
 const tariff=units(manual?line.manualPrice:wholesale?product.wholesalePrice:line.priceMode==="RETAIL2"?product.retailPrice2:product.promotionalPrice??product.price);
 const requested=final?units(moneySchema.parse(line.finalUnitPrice)):null;
 if(requested!==null&&requested<=0)throw new PosError("El precio final debe ser mayor que cero.");
 const price=Math.max(tariff,requested??tariff);
 const subtotal=price*line.quantity;amount(subtotal);
 const percentCap=units((wholesale?product.maxWholesaleDiscount:product.maxRetailDiscount)??"0"),amountCap=units((wholesale?product.maxWholesaleDiscountAmount:product.maxRetailDiscountAmount)??"0");
 const caps=[...(percentCap>0?[Number(BigInt(subtotal)*BigInt(percentCap)/10000n)]:[]),...(amountCap>0?[amountCap*line.quantity]:[])],limit=caps.length?Math.min(subtotal,...caps):0;
 const effectiveUnitAmount=requested!==null?price-requested:unitAmount,effectiveKind=final?"AMOUNT":kind;
 const discount=effectiveKind==="AMOUNT"?effectiveUnitAmount*line.quantity:Number(BigInt(subtotal)*BigInt(percent)/10000n),total=subtotal-discount;
 amount(discount);
 if(discount>0&&access.discountAllowed===false)throw new PosError("Solo los usuarios con permiso pueden ajustar precios o aplicar descuentos. Selecciona General 1, General 2 o Mayorista.");
 if(discount>limit&&!access.discountOverride)throw new PosError(`El descuento supera el máximo aprobado de RD$ ${amount(limit)} para esta línea.`);
 if(total<=0)throw new PosError("El precio y descuento deben dejar un importe mayor que cero.");
 return {discountOverrideUsed:discount>limit,configuredDiscountLimit:limit,unitPrice:amount(price),subtotal,discount,total,discountPercent:amount(percent),discountType:effectiveKind,discountUnitAmount:amount(effectiveUnitAmount),priceMode:manual?"MANUAL":line.priceMode};
}
