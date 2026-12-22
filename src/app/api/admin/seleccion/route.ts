import {minimumSalePrice} from "@/modules/pos/price-floor";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {assertAccess,ROUTES_MANAGE,ROUTES_MODULE,ROUTES_USE} from "@/modules/identity/policy";
import {AccessError} from "@/shared/errors";
import {COST_READ} from "@/modules/identity/module-access";
import {pageNumber,pageWindow} from "@/shared/pagination";
import {suggestedReceiptCosts,supplierCostHistory} from "@/modules/pos/purchase-history";
export async function GET(request:Request){
 try{const q=new URL(request.url).searchParams,type=q.get("type"),text=(q.get("q")??"").trim().slice(0,150),requested=pageNumber(q.get("page")??undefined),search={contains:text,mode:"insensitive" as const};
  if(type==="writeoff-products"){
   const actor=await requirePermission("inventory.writeoff","inventory"),locationId=q.get("locationId")??"";assertAccess(actor,"inventory.writeoff",{locationId:locationId||"__missing__"});
   if(!await db.location.findFirst({where:{id:locationId,active:true}}))return Response.json({error:"Almacén no disponible."},{status:400});
   const where={balances:{some:{locationId,onHand:{gt:0}}},...(text?{OR:[{sku:search},{name:search}]}:{})},total=await db.product.count({where}),window=pageWindow(total,requested),products=await db.product.findMany({where,include:{balances:{where:{locationId}}},orderBy:[{name:"asc"},{id:"asc"}],skip:window.skip,take:window.take});
   return Response.json({items:products.map(p=>({id:p.id,sku:p.sku,name:p.name,onHand:p.balances[0]?.onHand??0})),total,page:window.page,pages:window.pages},{headers:{"Cache-Control":"no-store"}});
  }
  if(type==="receipt-cost-history"){
   const actor=await requirePermission("inventory.manage","inventory"),productId=q.get("productId"),supplier=(q.get("supplier")??"").trim().slice(0,150);
   if(!productId||!supplier)return Response.json({previous:null,alternative:null});
   return Response.json(await supplierCostHistory(actor,productId,supplier),{headers:{"Cache-Control":"no-store"}});
  }
  if(type==="products"){
   const receipt=q.get("receipt")==="1",actor=await requirePermission(receipt?"inventory.manage":"sales.use",receipt?"inventory":"sales"),locationId=q.get("locationId")??"";
   if(receipt&&locationId)assertAccess(actor,"inventory.manage",{locationId});
   if(!receipt)assertAccess(actor,"sales.use",{locationId:locationId||"__missing__"});
   if(!receipt&&!await db.location.findFirst({where:{id:locationId,active:true}}))return Response.json({error:"Ubicación no disponible."},{status:400});
   const category=q.get("category")??"",where={active:true,...(text?q.get("exact")==="1"?{sku:{equals:text,mode:"insensitive" as const}}:{OR:[{sku:search},{name:search}]}:{}),...(category?{category:{name:category}}:{})},total=await db.product.count({where}),window=pageWindow(total,requested),products=await db.product.findMany({where,include:{category:true,balances:{where:{locationId}},images:{where:{primary:true},select:{assetId:true},take:1}},orderBy:[{name:"asc"},{id:"asc"}],skip:window.skip,take:window.take});
   const company=await db.company.findUniqueOrThrow({where:{id:"main"}});
   const lastCosts=receipt?await suggestedReceiptCosts(actor,products,locationId):null;
   return Response.json({items:products.map(p=>({id:p.id,sku:p.sku,name:p.name,purchaseCost:receipt?(lastCosts?.get(p.id)??p.purchaseCost?.toFixed(4)):undefined,retailPrice2:p.retailPrice2?.toFixed(2),hasCost:!receipt&&p.balances[0]?.averageCost!=null,minimumPrice:!receipt&&actor.permissions.includes(COST_READ)&&p.balances[0]?.averageCost!=null?minimumSalePrice(p.balances[0].averageCost,company.minimumMarkupPercent,p.minMarkupPercent).price:null,regularPrice:p.price.toFixed(2),price:(p.promotionalPrice??p.price).toFixed(2),wholesalePrice:p.wholesalePrice?.toFixed(2),maxRetailDiscount:p.maxRetailDiscount?.toFixed(2),maxWholesaleDiscount:p.maxWholesaleDiscount?.toFixed(2),maxRetailDiscountAmount:p.maxRetailDiscountAmount?.toFixed(2),maxWholesaleDiscountAmount:p.maxWholesaleDiscountAmount?.toFixed(2),allowManualPrice:p.allowManualPrice,category:p.category.name,image:p.images[0]?`/api/media/${p.images[0].assetId}`:undefined,available:p.balances.reduce((n,b)=>n+b.onHand-b.reserved,0)})),total,page:window.page,pages:window.pages},{headers:{"Cache-Control":"no-store"}});
  }
  if(type==="inventory-products"||type==="route-products"){
   const forRoute=type==="route-products";
   await requirePermission(forRoute?ROUTES_MANAGE:"inventory.manage",forRoute?ROUTES_MODULE:"inventory");
   const where={active:true,currency:"DOP",...(forRoute?{}:{detailedFromId:null}),...(text?{OR:[{sku:search},{name:search}]}:{})};
   const total=await db.product.count({where}),window=pageWindow(total,requested);
   const products=await db.product.findMany({where,select:{id:true,name:true,sku:true},orderBy:[{name:"asc"},{id:"asc"}],skip:window.skip,take:window.take});
   return Response.json({items:products.map(product=>({id:product.id,name:`${product.name} · ${product.sku}`})),total,page:window.page,pages:window.pages},{headers:{"Cache-Control":"no-store"}});
  }
  if(type==="customers"){
   await requirePermission("sales.use","sales");const where={active:true,...(text?{OR:[{name:search},{phone:search},{email:search}]}:{})},total=await db.customer.count({where}),window=pageWindow(total,requested),items=await db.customer.findMany({where,select:{id:true,name:true,wholesale:true},orderBy:[{name:"asc"},{id:"asc"}],skip:window.skip,take:window.take});
   return Response.json({items,total,page:window.page,pages:window.pages},{headers:{"Cache-Control":"no-store"}});
  }
  if(type==="route-customers"){
   const actor=await requirePermission(ROUTES_USE,ROUTES_MODULE);
   if(!actor.permissions.includes(ROUTES_MANAGE)&&!await db.salesRouteAccess.findFirst({where:{userId:actor.id,route:{active:true}},select:{routeId:true}})){
    throw new AccessError(403,"Tu usuario no tiene rutas asignadas.");
   }
   const document=text.replace(/[\s.-]/g,"").toUpperCase();
   const where={active:true,...(text?{OR:[{name:search},{phone:search},...(document?[{documentNumber:document}]:[])]}:{})};
   const total=await db.customer.count({where}),window=pageWindow(total,requested);
   const items=await db.customer.findMany({where,select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}],skip:window.skip,take:window.take});
   return Response.json({items,total,page:window.page,pages:window.pages},{headers:{"Cache-Control":"no-store"}});
  }
  if(type==="suppliers"){
   await requirePermission("inventory.manage","inventory");
   const where=text?{OR:[{name:search},{rnc:search}]}:{};
   const total=await db.supplier.count({where}),window=pageWindow(total,requested);
   const items=await db.supplier.findMany({where,select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}],skip:window.skip,take:window.take});
   return Response.json({items,total,page:window.page,pages:window.pages},{headers:{"Cache-Control":"no-store"}});
  }
  if(type==="banks"){await requirePermission("sales.use","sales");const where={active:true,kind:"BANK",...(text?{name:search}:{})},total=await db.treasuryAccount.count({where}),window=pageWindow(total,requested),items=await db.treasuryAccount.findMany({where,select:{id:true,name:true},orderBy:{name:"asc"},skip:window.skip,take:window.take});return Response.json({items,total,page:window.page,pages:window.pages},{headers:{"Cache-Control":"no-store"}});}
  if(type!=="brands"&&type!=="categories")return Response.json({error:"Tipo inválido."},{status:400});
  await requirePermission("catalog.read","catalog");const where=text?{OR:[{name:search},{slug:search}]}:{},total=type==="brands"?await db.brand.count({where}):await db.category.count({where}),window=pageWindow(total,requested),args={where,select:{id:true,name:true},orderBy:[{name:"asc" as const},{id:"asc" as const}],skip:window.skip,take:window.take},items=type==="brands"?await db.brand.findMany(args):await db.category.findMany(args);
  return Response.json({items,total,page:window.page,pages:window.pages},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return Response.json({error:e instanceof AccessError?e.message:"No se pudo buscar."},{status:e instanceof AccessError?e.status:503});}
}
