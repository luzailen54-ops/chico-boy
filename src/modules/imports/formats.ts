import { PosError } from "@/modules/pos/domain";

// Preserve decimal meaning; never round a fractional physical quantity.
export function importNumber(value: string): string {
  let s=value.trim().replace(/^(?:RD\$|DOP|\$)\s*/i,"").replace(/\s*(?:DOP)$/i,"").trim();
  if (/^\d{1,3}(?:[ \u00a0]\d{3})+(?:[.,]\d+)?$/.test(s)) s=s.replace(/[ \u00a0]/g,"");
  if (s.includes(",")&&s.includes(".")) {
    if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(s)) s=s.replace(/,/g,"");
    else if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(s)) s=s.replace(/\./g,"").replace(",",".");
    else throw new PosError("Número inválido. Revisa los separadores decimales y de miles.");
  } else s=s.replace(",",".");
  if(!/^\d+(?:\.\d+)?$/.test(s))throw new PosError("Número inválido; usa un valor positivo o cero.");
  return s.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/,"");
}

export const stockAliases={
 active:["activo","activoenpos","active"],visible:["disponibleencatalogo","visibleencatalogo","visible","publicado"],featured:["destacado","featured"],brand:["marca","brand"],category:["categoria","category"],promotionalPrice:["preciopromocional","promotionalprice","preciooferta"],shortDescription:["descripcioncorta","shortdescription"],description:["descripciondetallada","longdescription"],slug:["urlcorta","url","slug"],
 sku:["sku","codigo","codigoproducto","codigodelproducto","itemcode","referencia","ref","cod","code","barcode","codigodebarras"],
 name:["descripciondelproducto","descripcionproducto","descripcion","nombre","producto","name","productname","articulo","detalle","description"],
 quantity:["cantidad","existencia","existencias","stock","quantity","fisico","qty","saldo","unidades","inventario","cantidadfisica"],
 cost:["costo","costounitario","cost","unitcost","costopromedio","costodecompra","preciocosto","costounitariodop"],
 retailPrice2:["preciogeneral2","precio2","retailprice2","segundoprecio"],
 minMarkupPercent:["minimosobrecosto","minimosobreelcosto","margenminimosobrecosto","minmarkuppercent"],
 wholesalePrice:["preciomayorista","precioalpormayor","preciopormayor","wholesaleprice"],
 maxRetailDiscountAmount:["descuentomaximogeneralrdunidad","descuentomaximogeneralrd","descuentogeneralmonto","maxretaildiscountamount"],
 maxWholesaleDiscountAmount:["descuentomaximomayoristardunidad","descuentomaximomayoristard","descuentomayoristamonto","maxwholesalediscountamount"],
 maxRetailDiscount:["descuentomaximogeneral","descuentogeneral","descuentomaximo","maxretaildiscount"],
 maxWholesaleDiscount:["descuentomaximomayorista","descuentomayorista","maxwholesalediscount"],
 allowManualPrice:["permitirpreciomanual","preciomanual","allowmanualprice"],
 price:["preciogeneral1","precio1","precioregular","precio","precioventa","preciodeventa","saleprice","price","pvp","preciounitario","preciodeventadop"]
};
export function guessStockColumns(headers:string[]){
 const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
 const used=new Set<number>();
 return Object.fromEntries(Object.entries(stockAliases).map(([key,aliases])=>{const i=headers.findIndex((h,i)=>!used.has(i)&&aliases.includes(normalize(h)));if(i>=0)used.add(i);return [key,i<0?null:i];})) as Record<keyof typeof stockAliases,number|null>;
}
