import {z} from "zod";
import {units,amount,PosError} from "./domain";
export const markupSchema=z.string().refine(v=>/^\d{1,4}(?:[.,]\d{1,2})?$/.test(v)&&Number(v.replace(",","."))>=0.01&&Number(v.replace(",","."))<=1000,"El mínimo sobre costo debe estar entre 0.01 y 1000 %, con hasta dos decimales.").transform(v=>v.replace(",","."));
export function minimumSalePrice(cost:unknown,companyMarkup:unknown,productMarkup?:unknown|null){
 if(cost==null)throw new PosError("Falta el costo del producto; define su valoración antes de vender.");
 const markup=Math.max(units(markupSchema.parse(String(companyMarkup))),productMarkup==null?0:units(markupSchema.parse(String(productMarkup))));
 const numerator=BigInt(units(cost,4))*BigInt(10000+markup),cents=Number((numerator+999999n)/1000000n);
 amount(cents);return {cents,price:amount(cents),markup:amount(markup)};
}
export function assertMinimumSale(total:number,quantity:number,cost:unknown,companyMarkup:unknown,productMarkup?:unknown|null,label="Producto",showAmounts=true){
 const minimum=minimumSalePrice(cost,companyMarkup,productMarkup),required=minimum.cents*quantity;amount(required);
 if(total<required)throw new PosError(showAmounts?`${label}: el precio final con descuentos queda por debajo del mínimo de RD$ ${minimum.price} por unidad (costo más ${minimum.markup} %).`:`${label}: el precio final queda por debajo del mínimo permitido.`);
 return minimum;
}

export function reviewedMinimum(total:number, quantity:number, cost:unknown, companyMarkup:unknown, productMarkup:unknown, label:string, approvedCost?:string,showAmounts=true) {
 const minimum=minimumSalePrice(cost,companyMarkup,productMarkup);
 const costUnits=units(cost,4);
 const required=minimum.cents*quantity;
 amount(required);
 if(BigInt(total)*100n<BigInt(costUnits)*BigInt(quantity))throw new PosError(`${label}: el precio está por debajo del costo. Corrige el importe antes de continuar.`);
 if(total<required && approvedCost!==amount(costUnits,4)) {
  const floor=showAmounts?`del mínimo de RD$ ${minimum.price} por unidad`:"del mínimo permitido";
  throw new PosError(`${label}: se requiere una autorización para vender por debajo ${floor}. Si el costo cambió, solicita una nueva autorización.`);
 }
 return minimum;
}
