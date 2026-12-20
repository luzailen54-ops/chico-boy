import "server-only";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import {COST_READ} from "@/modules/identity/module-access";
import { classificationSchema, productFormSchema } from "./validation";
import { slugify } from "@/modules/imports/mapping";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
export async function saveClassification(kind: "brand" | "category", input: unknown) {
  const actor = await requirePermission("catalog.manage", "catalog");
  const data = classificationSchema.parse(input); const { id, ...values } = data;
  const base=slugify(values.name)||(kind==="brand"?"marca":"categoria");
  for(let attempt=0;;attempt++){
    try{
      return await db.$transaction(async tx => {
        let slug=base;
        if(!id){
          const lock=`catalog:classification:${kind}:${base}`;
          await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))::text`;
          const where={OR:[{slug:base},{slug:{startsWith:`${base}-`}}]};
          const records=kind==="brand"?await tx.brand.findMany({where,select:{slug:true}}):await tx.category.findMany({where,select:{slug:true}});
          const occupied=new Set(records.map(record=>record.slug));
          for(let suffix=2;occupied.has(slug);suffix++)slug=`${base}-${suffix}`;
        }
        const record=kind==="brand"
          ?id?await tx.brand.update({where:{id},data:values}):await tx.brand.create({data:{...values,slug}})
          :id?await tx.category.update({where:{id},data:values}):await tx.category.create({data:{...values,slug}});
        await tx.auditEvent.create({data:{actorId:actor.id,action:id?"catalog.update":"catalog.create",entity:kind,entityId:record.id}});
        return record;
      });
    }catch(error){
      if(id||attempt>=2||!(error instanceof Error)||!("code" in error)||error.code!=="P2002")throw error;
    }
  }
}
export class ProductConflict extends Error {}

export async function saveProduct(input: unknown, image?: File) {
  const actor = await requirePermission("catalog.manage", "catalog");
  const { id, ...data } = productFormSchema.parse(input);
  if(!actor.permissions.includes(COST_READ))delete data.purchaseCost;
  let upload: { storageKey: string; mimeType: string; sizeBytes: number } | undefined;
  if (image && image.size) {
    if(image.size > 5 * 1024 * 1024) throw new Error("La imagen debe pesar menos de 5 MB.");
    const bytes = Buffer.from(await image.arrayBuffer());
    const png = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const webp = bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP";
    if(!png && !jpg && !webp) throw new Error("Usa una fotografía PNG, JPG o WebP.");
    const storageKey = `${randomUUID()}.${png ? "png" : jpg ? "jpg" : "webp"}`;
    await mkdir(join(process.cwd(), ".local", "media"), { recursive: true });
    await writeFile(join(process.cwd(), ".local", "media", storageKey), bytes, { flag: "wx" });
    upload = { storageKey, mimeType: png ? "image/png" : jpg ? "image/jpeg" : "image/webp", sizeBytes: bytes.length };
  }
  try { return await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('catalog:product-identity',0))::text`;
    await tx.brand.findUniqueOrThrow({ where: { id: data.brandId } });
    await tx.category.findUniqueOrThrow({ where: { id: data.categoryId } });
    const original=id?await tx.product.findUniqueOrThrow({where:{id},select:{name:true,sku:true,slug:true}}):null;
    const [duplicate]=await tx.$queryRaw<{nameTaken:boolean;skuTaken:boolean}[]>`
      SELECT
        (${original?.name??null}::text IS NULL OR catalog_product_name_key(${original?.name??null}::text)<>catalog_product_name_key(${data.name}))
          AND EXISTS(SELECT 1 FROM "Product" WHERE id<>COALESCE(${id??null}::text,'') AND catalog_product_name_key(name)=catalog_product_name_key(${data.name})) AS "nameTaken",
        (${original?.sku??null}::text IS NULL OR upper(btrim(${original?.sku??null}::text))<>upper(btrim(${data.sku})))
          AND EXISTS(SELECT 1 FROM "Product" WHERE id<>COALESCE(${id??null}::text,'') AND upper(btrim(sku))=upper(btrim(${data.sku}))) AS "skuTaken"
    `;
    if(duplicate.skuTaken)throw new ProductConflict("Ya existe un producto con ese código. Usa un código distinto.");
    if(duplicate.nameTaken)throw new ProductConflict("Ya existe un producto con ese nombre. Especifica la variante, modelo o presentación.");
    let slug=original?.slug;
    if(!slug){
      const base=slugify(data.name)||slugify(data.sku)||"producto";
      const occupied=new Set((await tx.product.findMany({
        where:{OR:[{slug:base},{slug:{startsWith:`${base}-`}}]},select:{slug:true},
      })).map(product=>product.slug));
      slug=base;
      for(let number=2;occupied.has(slug);number++)slug=`${base}-${number}`;
    }
    const product = id ? await tx.product.update({ where: { id }, data }) : await tx.product.create({ data:{...data,slug} });
    if (upload) {
      const asset = await tx.mediaAsset.create({ data: { ...upload, alt: product.name } });
      const count = await tx.productImage.count({ where: { productId: product.id } });
      await tx.productImage.updateMany({ where: { productId: product.id }, data: { primary: false } });
      await tx.productImage.create({ data: { productId: product.id, assetId: asset.id, position: count, primary: true } });
    }
    await tx.auditEvent.create({ data: { actorId: actor.id, action: id ? "catalog.product.update" : "catalog.product.create", entity: "Product", entityId: product.id } });
    return product;
  }); } catch (error) { if(upload) await unlink(join(process.cwd(), ".local", "media", upload.storageKey)).catch(() => {}); throw error; }
}
export const publicProductWhere = { active: true, visible: true, brand: { active: true }, category: { active: true } } as const;
export const publicProductInclude = { brand: true, category: true, images: { where: { primary: true }, include: { asset: true } }, balances: { where: { location: { active: true, fulfillsCatalog: true } } } } as const;
export function available(balances: { onHand: number; reserved: number }[]) { return balances.reduce((n,b) => n + b.onHand - b.reserved, 0); }
