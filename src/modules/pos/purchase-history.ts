import {Prisma} from "@/generated/client-commercial/client";
import {db} from "@/infrastructure/database";
import type {Principal} from "@/modules/identity/policy";

function historyScope(actor:Principal){
  if(actor.permissions.includes("inventory.all"))return Prisma.empty;
  return actor.locationIds.length
    ?Prisma.sql`AND receipt."locationId" IN (${Prisma.join(actor.locationIds)})`
    :Prisma.sql`AND FALSE`;
}

export async function lastReceiptCosts(actor:Principal,productIds:string[]){
  if(!productIds.length)return new Map<string,string>();
  const rows=await db.$queryRaw<{productId:string;unitCost:Prisma.Decimal}[]>`
    SELECT DISTINCT ON (item."productId") item."productId",item."unitCost"
    FROM "GoodsReceiptItem" item JOIN "GoodsReceipt" receipt ON receipt.id=item."receiptId"
    WHERE item."productId" IN (${Prisma.join(productIds)}) ${historyScope(actor)}
    ORDER BY item."productId",receipt."createdAt" DESC,receipt.number DESC,item.id DESC
  `;
  return new Map(rows.map(row=>[row.productId,row.unitCost.toFixed(4)]));
}

export async function suggestedReceiptCosts(actor:Principal,products:{id:string;purchaseCost:Prisma.Decimal|null}[],locationId?:string){
  const ids=products.map(product=>product.id);
  const locationAllowed=locationId&&(actor.permissions.includes("inventory.all")||actor.locationIds.includes(locationId));
  const [latest,balances]=await Promise.all([
    lastReceiptCosts(actor,ids),
    ids.length?db.stockBalance.findMany({
      where:{productId:{in:ids},averageCost:{not:null},
        ...(actor.permissions.includes("inventory.all")?{}:{locationId:{in:actor.locationIds}})},
      select:{productId:true,locationId:true,averageCost:true},
    }):[],
  ]);
  const local=new Map<string,string>();
  const byProduct=new Map<string,Set<string>>();
  for(const balance of balances){
    if(balance.averageCost===null)continue;
    const cost=balance.averageCost.toFixed(4);
    if(locationAllowed&&balance.locationId===locationId)local.set(balance.productId,cost);
    const costs=byProduct.get(balance.productId)??new Set<string>();
    costs.add(cost);
    byProduct.set(balance.productId,costs);
  }
  return new Map(products.map(product=>{
    const costs=byProduct.get(product.id);
    const common=costs?.size===1?costs.values().next().value:undefined;
    return [product.id,latest.get(product.id)??local.get(product.id)??product.purchaseCost?.toFixed(4)??common];
  }));
}

export async function supplierCostHistory(actor:Principal,productId:string,supplier:string){
  const rows=await db.$queryRaw<{supplier:string;product:string;unitCost:Prisma.Decimal;createdAt:Date;sameSupplier:boolean}[]>`
    WITH latest_by_supplier AS (
      SELECT DISTINCT ON (catalog_product_name_key(receipt.supplier))
        receipt.supplier,item.name AS product,item."unitCost",receipt."createdAt",
        catalog_product_name_key(receipt.supplier)=catalog_product_name_key(${supplier}) AS "sameSupplier"
      FROM "GoodsReceiptItem" item JOIN "GoodsReceipt" receipt ON receipt.id=item."receiptId"
      WHERE item."productId"=${productId} ${historyScope(actor)}
      ORDER BY catalog_product_name_key(receipt.supplier),receipt."createdAt" DESC,receipt.number DESC,item.id DESC
    )
    SELECT * FROM latest_by_supplier ORDER BY "sameSupplier" DESC,"unitCost","createdAt" DESC,supplier LIMIT 2
  `;
  const serialize=(row:typeof rows[number])=>({supplier:row.supplier,product:row.product,cost:row.unitCost.toFixed(4),date:row.createdAt.toISOString()});
  const current=rows.find(row=>row.sameSupplier),alternative=rows.find(row=>!row.sameSupplier);
  return {previous:current?serialize(current):null,alternative:alternative?serialize(alternative):null};
}
