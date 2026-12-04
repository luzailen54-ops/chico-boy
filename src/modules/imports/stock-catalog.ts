import {z} from "zod";
import {booleanValue} from "./mapping";
import {importNumber} from "./formats";
import {amount,units,PosError} from "@/modules/pos/domain";

export const STOCK_CATALOG_LABELS={active:"Activo en POS",visible:"Disponible en catálogo",featured:"Destacado",brand:"Marca",category:"Categoría",promotionalPrice:"Precio promocional",shortDescription:"Descripción corta",description:"Descripción detallada",slug:"URL corta"};
export const stockCatalogSchema=z.object({active:z.boolean().optional(),visible:z.boolean().optional(),featured:z.boolean().optional(),brandId:z.string().min(1).optional(),categoryId:z.string().min(1).optional(),promotionalPrice:z.string().regex(/^\d+\.\d{2}$/).nullable().optional(),shortDescription:z.string().max(300).optional(),description:z.string().max(10000).optional(),slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(180).optional()});
type Classification={id:string;name:string;slug:string};
export function stockCatalog(cells:string[],columns:Partial<Record<keyof typeof STOCK_CATALOG_LABELS,number|null>>,brands:Classification[],categories:Classification[]){
 const data:Record<string,unknown>={};
 for(const field of Object.keys(STOCK_CATALOG_LABELS) as (keyof typeof STOCK_CATALOG_LABELS)[]){
  const index=columns[field],value=index==null?"":(cells[index]??"").trim();if(!value)continue;
  try{
   if(field==="active"||field==="visible"||field==="featured")data[field]=booleanValue(value);
   else if(field==="brand"||field==="category"){
    const matches=(field==="brand"?brands:categories).filter(c=>c.name.toLocaleLowerCase()===value.toLocaleLowerCase()||c.slug===value.toLowerCase());
    if(matches.length!==1)throw new Error("No existe o es ambiguo. Créalo primero en Marcas y categorías y utiliza su nombre o URL exacta.");
    data[field+"Id"]=matches[0].id;
   }else if(field==="promotionalPrice")data[field]=/^quitar$/i.test(value)?null:amount(units(importNumber(value)));
   else data[field]=value;
  }catch(e){throw new PosError(`${STOCK_CATALOG_LABELS[field]}: ${e instanceof Error?e.message:"Dato inválido"}`);}
 }
 const parsed=stockCatalogSchema.safeParse(data);
 if(!parsed.success)throw new PosError(parsed.error.issues.map(i=>`${STOCK_CATALOG_LABELS[i.path[0] as keyof typeof STOCK_CATALOG_LABELS]??i.path[0]}: formato o longitud inválidos.`).join(" "));
 return parsed.data;
}
