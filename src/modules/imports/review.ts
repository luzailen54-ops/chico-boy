export type ReviewField="sku"|"name"|"quantity"|"cost"|"price";
export type ImportIssue={level:"error"|"warning"|"info";field:ReviewField;message:string;suggestion:string};
export type ReviewPayload={autoCategory?:string;stockProvided?:boolean;newCatalog?:{active?:boolean;visible?:boolean;featured?:boolean;promotionalPrice?:string|null};catalogChanges?:{label:string;value:string}[];newPricing?:{retailPrice2?:string|null;minMarkupPercent?:string|null;maxRetailDiscountAmount?:string|null;maxWholesaleDiscountAmount?:string|null;wholesalePrice?:string|null;maxRetailDiscount?:string|null;maxWholesaleDiscount?:string|null;allowManualPrice?:boolean};existing?:boolean;currentQuantity?:number;finalQuantity?:number;stockMode?:string;name?:string;currentName?:string|null;newName?:string|null;originalQuantity?:string;originalCost?:string;originalPrice?:string|null;quantity:number;cost:string;value:string;currentPrice?:string|null;newPrice?:string|null;promotionalPrice?:string|null};
export type ReviewRow={id:string;rowNumber:number;sku:string|null;action:string;applied:boolean;payload:ReviewPayload;errors:string[]};
export function reviewIssues(row:ReviewRow):ImportIssue[]{
 const p=row.payload,issues:ImportIssue[]=[];
 for(const message of row.errors){
  let field:ReviewField="sku",suggestion="Corrige esta fila en el archivo y genera otra vista previa.";
  if(/historial|destino/i.test(message)){field="quantity";suggestion="Selecciona un almacén sin historial para esta migración; no reemplaces existencias ya operadas.";}
  else if(/negativa/i.test(message)){field="quantity";suggestion="Comprueba el conteo físico o elige explícitamente iniciar los negativos en cero.";}
  else if(/cantidad|unidades|fracciones/i.test(message)){field="quantity";suggestion="Indica unidades enteras; escribe 1000 para mil o 1.0 para una unidad, sin ambigüedad.";}
  else if(/costo/i.test(message)){field="cost";suggestion="Revisa el costo unitario en DOP, con hasta cuatro decimales.";}
  else if(/precio|promoción/i.test(message)){field="price";suggestion="Revisa el precio de venta y cualquier promoción vigente en Productos.";}
  else if(/descripción/i.test(message)){field="name";suggestion="Relaciona la descripción comercial y el precio para crear el producto; usa una descripción de 2 a 160 caracteres.";}
  else if(/repetido/i.test(message))suggestion="Unifica las filas del mismo código, revisando cantidad y costo; no dupliques el producto.";
  else if(/no encontrado/i.test(message))suggestion="Comprueba el código o activa Crear productos faltantes con descripción y precio.";
  else if(/historial|destino/i.test(message)){field="quantity";suggestion="Selecciona un almacén sin historial para esta migración; no reemplaces existencias ya operadas.";}
  issues.push({level:"error",field,message,suggestion});
 }
 const add=(level:ImportIssue["level"],field:ReviewField,message:string,suggestion:string)=>issues.push({level,field,message,suggestion});
 if(row.action!=="ERROR"){
  if(p.autoCategory)add("info","name","Categoría propuesta: "+p.autoCategory,"Se asignará al confirmar. Si no corresponde, indica otra categoría en el archivo o desactiva la organización automática y genera otra vista previa.");
  if(p.stockProvided===false)add("info","quantity","Se conserva la existencia y su costo actual.","No indicaste cantidad o elegiste conservar existencias. Los campos de catálogo indicados sí se aplicarán.");
  if(p.catalogChanges?.length)add("info","name","Configuración del producto que se aplicará.",p.catalogChanges.map(c=>`${c.label}: ${c.value}`).join(" · "));
  if(p.newPricing&&Object.keys(p.newPricing).length)add("info","price","Se actualizarán las reglas de precios y descuentos.",Object.entries(p.newPricing).map(([k,v])=>({retailPrice2:"Precio general 2",minMarkupPercent:"Mínimo sobre costo %",maxRetailDiscountAmount:"Máximo general RD$/unidad",maxWholesaleDiscountAmount:"Máximo mayorista RD$/unidad",wholesalePrice:"Precio al por mayor",maxRetailDiscount:"Máximo general %",maxWholesaleDiscount:"Máximo mayorista %",allowManualPrice:"Permitir precio manual"}[k]??k)+": "+(typeof v==="boolean"?(v?"Sí":"No"):v)).join(" · "));
  if(p.existing)add("warning","sku","Producto existe: se encontró el mismo código en el catálogo.",p.stockProvided===false||p.stockMode==="KEEP"?"Se conservará la existencia actual; se aplicarán los datos de catálogo indicados.":p.stockMode==="REPLACE"?"Se reemplazará la existencia actual por la cantidad del archivo. Revisa el resultado final y el costo.":"Se sumará la cantidad del archivo a la existencia actual. Revisa el resultado final.");
  if(row.action==="CREATE"||row.action==="SKIP")add("warning","sku","Producto no existe o el código no coincide con el catálogo.",row.action==="SKIP"?"Esta fila se omitirá. Activa Cargar también los productos no encontrados si quieres crearla.":"Se creará un producto nuevo. Verifica el código para evitar registrar como nuevo un artículo que ya existe con otro código.");
  if(p.originalQuantity?.trim().startsWith("-"))add("warning","quantity",`Existencia original ${p.originalQuantity}; se cargará 0.`,"Confirma con un conteo físico que corresponde iniciar este producto en cero.");
  if(p.quantity>0&&Number(p.cost)===0)add("warning","cost","Mercancía con costo cero.","Confirma que el costo real sea cero; de lo contrario, corrígelo para no subestimar el inventario y el costo de ventas.");
  const promo=p.newCatalog?.promotionalPrice===undefined?p.promotionalPrice:p.newCatalog.promotionalPrice;
  const price=promo??p.newPrice??p.currentPrice;
  if(price!=null&&Number(price)===0)add("warning","price","Precio de venta en cero.","Confirma si el producto se venderá sin cargo o establece su precio antes de importar.");
  else if(price!=null&&Number(price)<Number(p.cost))add("warning","price","El precio de venta es menor que el costo unitario.","Revisa precio y costo para evitar vender con pérdida. Puede ser intencional; no se modificará automáticamente.");
  if(p.newPrice!=null&&p.currentPrice!=null&&Number(p.currentPrice)>0&&Math.abs(Number(p.newPrice)-Number(p.currentPrice))/Number(p.currentPrice)>=0.5)add("warning","price",`El precio cambia de ${p.currentPrice} a ${p.newPrice} (50 % o más).`,"Comprueba decimales, moneda y precio por unidad; confirma que el cambio sea intencional.");
  if(p.newName&&p.currentName&&p.newName!==p.currentName)add("info","name","Se reemplazará la descripción comercial actual.","Verifica que el código corresponda al mismo producto antes de cambiar su descripción.");
  if(p.originalQuantity&&!p.originalQuantity.trim().startsWith("-")&&/[.,]/.test(p.originalQuantity))add("info","quantity",`Formato reconocido: ${p.originalQuantity} → ${p.quantity} unidades.`,"La cantidad representa unidades enteras; no se redondearon fracciones.");
  if(row.action==="CREATE")add("info","sku","Producto nuevo en el catálogo.","Se aplicarán los campos de catálogo indicados. Sin esos campos, se creará Sin marca / Sin clasificar, activo en POS y visible en el catálogo público.");
 }
 return issues;
}
