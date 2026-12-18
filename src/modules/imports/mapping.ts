import { z } from "zod";
export const FIELDS = ["sku","name","brand","category","price","promotionalPrice","slug","shortDescription","description","active","visible","featured","retailPrice2","minMarkupPercent","brandName","categoryName"] as const;
export type Field = typeof FIELDS[number];
export const LABELS: Record<Field,string> = {retailPrice2:"Precio general 2",minMarkupPercent:"Mínimo sobre costo %",sku:"Código del producto (obligatorio)",name:"Descripción / nombre del producto",brand:"Marca (nombre o URL)",category:"Categoría (nombre o URL)",price:"Precio regular",promotionalPrice:"Precio promocional",slug:"URL corta",shortDescription:"Descripción corta",description:"Descripción detallada",active:"Activo",visible:"Visible en catálogo",featured:"Destacado",brandName:"Nombre de la marca",categoryName:"Nombre de la categoría"};
const choices=z.record(z.string().regex(/^[a-z0-9-]{1,180}$/),z.union([z.enum(["CREATE","SKIP","UNASSIGNED"]),z.uuid()]));
export const mappingSchema=z.object({
  sheet:z.number().int().min(0).max(9),
  columns:z.partialRecord(z.enum(FIELDS),z.number().int().min(0).max(39).nullable()),
  decisions:z.object({brand:choices,category:choices}).optional(),
});
export type ColumnMapping=z.infer<typeof mappingSchema>;
export function slugify(value:string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,180); }
export function money(value:string) {
  const trimmed=value.trim();
  if(!/^\d{1,12}(?:[.,]\d{1,2})?$/.test(trimmed)) throw new Error("Precio inválido: usa 1250.00 o 1250,00, sin separador de miles.");
  return trimmed.replace(",",".");
}
export function booleanValue(value:string) {
  const normalized=value.trim().toLowerCase();
  if(["sí","si","true","1","activo","yes"].includes(normalized)) return true;
  if(["no","false","0","inactivo"].includes(normalized)) return false;
  throw new Error("Estado inválido: usa sí/no, true/false o 1/0.");
}
export function mappedValues(cells:string[],mapping:ColumnMapping) {
  const values:Partial<Record<Field,string>>={};
  for(const field of FIELDS) { const index=mapping.columns[field]; if(index!==null && index!==undefined) values[field]=cells[index]?.trim() ?? ""; }
  return values;
}
