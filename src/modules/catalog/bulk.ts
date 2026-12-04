import type {PrismaClient,Prisma} from "@/generated/client-commercial/client";
import {assertAccess,type Principal} from "@/modules/identity/policy";
import {PosError} from "@/modules/pos/domain";
import {suggestCategory,isUnclassified} from "./category-suggestions";
import {slugify} from "@/modules/imports/mapping";

export function catalogSearch(text:string):Prisma.ProductWhereInput{const q=text.trim().slice(0,150);if(!q)return {};const search={contains:q,mode:"insensitive" as const};return {OR:[{sku:search},{name:search},{brand:{name:search}},{category:{name:search}}]};}
export async function bulkCatalog(db:PrismaClient,actor:Principal,input:{operation:string;scope:string;ids:string[];q:string;categoryId?:string}){
 assertAccess(actor,"catalog.manage",{moduleEnabled:(await db.moduleSetting.findUnique({where:{key:"catalog"}}))?.enabled??false});
 if(!["SHOW","HIDE","AUTO_CATEGORY","SET_CATEGORY"].includes(input.operation)||!["SELECTED","FILTER","ALL"].includes(input.scope))throw new PosError("Selecciona una acción y su alcance.");
 if(input.scope==="SELECTED"&&(!input.ids.length||input.ids.length>1000))throw new PosError("Selecciona al menos un producto (máximo 1.000).");
 if(input.scope==="FILTER"&&!input.q.trim())throw new PosError("Escribe una búsqueda o selecciona Todos los productos.");
 const where=input.scope==="SELECTED"?{id:{in:[...new Set(input.ids)]}}:input.scope==="FILTER"?catalogSearch(input.q):{};
 return db.$transaction(async tx=>{
  const products=await tx.product.findMany({where,select:{id:true,name:true,visible:true,category:{select:{id:true,name:true,slug:true}}}});
  if(products.length>10000)throw new PosError("Esta operación admite hasta 10.000 productos. Reduce la búsqueda.");
  let category: {id:string}|null=null;
  if(input.operation==="SET_CATEGORY"){if(!input.categoryId)throw new PosError("Selecciona una categoría.");category=await tx.category.findUnique({where:{id:input.categoryId}});if(!category)throw new PosError("La categoría ya no existe.");}
  let changed=0;
  for(const product of products){
   let data:Prisma.ProductUpdateInput;
   if(input.operation==="SHOW"||input.operation==="HIDE"){const visible=input.operation==="SHOW";if(product.visible===visible)continue;data={visible};}
   else {
    let target=category;
    if(input.operation==="AUTO_CATEGORY"){
     if(!isUnclassified(product.category))continue;const name=suggestCategory(product.name);if(!name)continue;
     target=await tx.category.upsert({where:{slug:slugify(name)},create:{name,slug:slugify(name),active:true},update:{}});
    }
    if(!target||target.id===product.category.id)continue;data={category:{connect:{id:target.id}}};
   }
   await tx.product.update({where:{id:product.id},data});changed++;
   await tx.auditEvent.create({data:{actorId:actor.id,action:"catalog.bulk."+input.operation.toLowerCase(),entity:"Product",entityId:product.id,metadata:{previousVisible:product.visible,previousCategoryId:product.category.id,scope:input.scope,...(input.operation==="SHOW"||input.operation==="HIDE"?{visible:input.operation==="SHOW"}:{categoryId:(data.category as {connect:{id:string}}).connect.id})}}});
  }
  return {matched:products.length,changed};
 },{timeout:60000});
}
