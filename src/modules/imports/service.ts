import "server-only";
import { db } from "@/infrastructure/database";
import { requirePermission } from "@/modules/identity/access";
import { productSchema } from "@/modules/catalog/validation";
import { parseImport, type ImportSource } from "./parser";
import { LABELS, mappingSchema, mappedValues, money, booleanValue, slugify, type ColumnMapping } from "./mapping";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Prisma } from "@/generated/client-commercial/client";
async function importer() { const actor=await requirePermission("imports.manage","imports"); await requirePermission("catalog.manage","catalog"); return actor; }
export async function uploadImport(file:File,delimiter:","|";"|"\t") {
  const actor=await importer();
  if(!file || typeof file.arrayBuffer!=="function") throw new Error("Selecciona un archivo.");
  if(file.size>5*1024*1024) throw new Error("Máximo 5 MB.");
  const source=await parseImport(Buffer.from(await file.arrayBuffer()),file.name,delimiter);
  const id=randomUUID(); const storageKey=`${id}.json`;
  await mkdir(join(process.cwd(),".local","imports"),{recursive:true});
  await writeFile(join(process.cwd(),".local","imports",storageKey),JSON.stringify(source),{flag:"wx"});
  return db.importJob.create({data:{id,storageKey,columnMap:{},createdById:actor.id}});
}
async function ownedJob(id:string) {
  const actor=await importer();
  const job=await db.importJob.findUniqueOrThrow({where:{id},include:{rows:{orderBy:{rowNumber:"asc"}}}});
  if((job.columnMap as {kind?:string}).kind==="STOCK") throw new Error("Esta carga es de inventario. Ábrela desde Importar inventario inicial.");
  if(job.createdById!==actor.id) throw new Error("Esta importación pertenece a otro usuario.");
  return {actor,job};
}
export async function getImport(id:string) {
  const {job}=await ownedJob(id);
  if(!/^[a-f0-9-]+\.json$/.test(job.storageKey)) throw new Error("Archivo no válido.");
  const source:ImportSource=JSON.parse(await readFile(join(process.cwd(),".local","imports",job.storageKey),"utf8"));
  return {job,source};
}
export async function previewImport(id:string,input:unknown) {
  const {job,source}=await getImport(id); const mapping=mappingSchema.parse(input);
  if(job.status!=="PREVIEW") throw new Error("La importación ya se ejecutó. Carga un archivo nuevo para otros cambios.");
  const sheet=source.sheets[mapping.sheet]; if(!sheet) throw new Error("Selecciona una hoja válida.");
  if(mapping.columns.sku===null || mapping.columns.sku===undefined) throw new Error("Relaciona la columna Código del producto.");
  if(Object.values(mapping.columns).some(i=>i!==null && i!==undefined && i>=sheet.headers.length)) throw new Error("Una columna seleccionada no existe.");
  const values=sheet.rows.map(row=>({row,values:mappedValues(row.cells,mapping)}));
  const skus=values.map(v=>v.values.sku?.toUpperCase() ?? ""); const duplicates=new Set(skus.filter((s,i)=>s && skus.indexOf(s)!==i));
  const [products,brands,categories]=await Promise.all([db.product.findMany({where:{sku:{in:skus}}}),db.brand.findMany(),db.category.findMany()]);
  const rows=values.map(({row,values},index)=>{
    const sku=skus[index]; const old=products.find(p=>p.sku===sku); const errors:string[]=[];
    const base={retailPrice2:old?.retailPrice2?.toString()??null,minMarkupPercent:old?.minMarkupPercent?.toString()??null, sku, name:old?.name ?? "", slug:old?.slug ?? "", brandId:old?.brandId ?? "", categoryId:old?.categoryId ?? "", price:old?.price.toString() ?? "", promotionalPrice:old?.promotionalPrice?.toString() ?? null, shortDescription:old?.shortDescription ?? "", description:old?.description ?? "", active:old?.active ?? true, visible:old?.visible ?? true, featured:old?.featured ?? false };
    if(duplicates.has(sku)) errors.push("Código del producto repetido dentro del archivo. Corrige todas las filas con ese Código del producto.");
    try {
      for(const field of ["retailPrice2","minMarkupPercent"] as const)if(values[field])base[field]=money(values[field]);
      if(values.name!==undefined) base.name=values.name;
      if(values.price!==undefined) base.price=money(values.price);
      if(values.promotionalPrice!==undefined) base.promotionalPrice=values.promotionalPrice ? money(values.promotionalPrice) : null;
      for(const field of ["shortDescription","description"] as const) if(values[field]!==undefined) base[field]=values[field];
      for(const field of ["active","visible","featured"] as const) if(values[field]) base[field]=booleanValue(values[field]);
      if(values.brand!==undefined) { const matches=brands.filter(b=>b.slug===values.brand?.toLowerCase() || b.name.toLowerCase()===values.brand?.toLowerCase()); if(matches.length!==1) throw new Error("Marca ausente o ambigua. Créala en el catálogo y usa su nombre o URL exacta."); base.brandId=matches[0].id; }
      if(values.category!==undefined) { const matches=categories.filter(c=>c.slug===values.category?.toLowerCase() || c.name.toLowerCase()===values.category?.toLowerCase()); if(matches.length!==1) throw new Error("Categoría ausente o ambigua. Créala en el catálogo y usa su nombre o URL exacta."); base.categoryId=matches[0].id; }
      base.slug=values.slug || base.slug || `${slugify(base.name).slice(0,100)}-${slugify(sku)}`;
    } catch(error) { errors.push(error instanceof Error ? error.message : "Datos inválidos."); }
    const validated=productSchema.safeParse(base);
    if(!validated.success) errors.push(...validated.error.issues.map(issue=>`${LABELS[String(issue.path[0]) as keyof typeof LABELS] ?? String(issue.path[0] ?? "Precio promocional")}: valor inválido o ausente.`));
    const changes=old ? Object.keys(base).filter(k=> {
      const field=k as keyof typeof base;
      if(field==="price") { try { return !old.price.eq(base.price); } catch { return true; } }
      if(field==="promotionalPrice") { if(old.promotionalPrice===null || base.promotionalPrice===null) return old.promotionalPrice!==null || base.promotionalPrice!==null;try{return !old.promotionalPrice.eq(base.promotionalPrice);}catch{return true;} }
      return String(old[field])!==String(base[field]);
    }) : Object.keys(base);
    return {jobId:id,rowNumber:row.number,sku:sku || null,action:errors.length ? "ERROR" : old ? changes.length ? "UPDATE" : "UNCHANGED" : "CREATE",payload:{values:base,productId:old?.id ?? null,expectedUpdatedAt:old?.updatedAt.toISOString() ?? null,changes},errors};
  });
  const slugs=rows.filter(r=>!r.errors.length).map(r=>(r.payload.values.slug));
  const conflicts=await db.product.findMany({where:{slug:{in:slugs}},select:{id:true,slug:true}});
  for(const row of rows) {
    if(row.errors.length)continue;
    if(rows.some(other=>other!==row && other.payload.values.slug===row.payload.values.slug) || conflicts.some(p=>p.slug===row.payload.values.slug && p.id!==row.payload.productId)) { row.errors.push("URL de producto repetida. Usa una URL única."); row.action="ERROR"; }
  }
  await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM "ImportJob" WHERE id=${id} FOR UPDATE`;
    const current=await tx.importJob.findUniqueOrThrow({where:{id}}); if(current.status!=="PREVIEW") throw new Error("La importación cambió de estado. Recarga la página.");
    await tx.importRow.deleteMany({where:{jobId:id}});
    await tx.importRow.createMany({data:rows});
    await tx.importJob.update({where:{id},data:{columnMap:mapping as Prisma.InputJsonValue}});
  },{timeout:30000});
}
export async function applyImport(id:string,expectedVersion:string) {
  const {actor,job}=await ownedJob(id);
  if(!job.rows.length || job.rows.some(r=>r.action==="ERROR")) throw new Error("Corrige los errores y genera una vista previa válida antes de importar.");
  const claimed=await db.importJob.updateMany({where:{id,createdById:actor.id,status:"PREVIEW",updatedAt:new Date(expectedVersion)},data:{status:"PROCESSING"}});
  if(claimed.count!==1) throw new Error("La vista previa cambió o ya está ejecutándose. Recarga la página.");
  let failures=0;
  for(const row of job.rows) {
    try { await db.$transaction(async tx=>{
      const payload=row.payload as unknown as { values: unknown; productId:string|null; expectedUpdatedAt:string|null };
      const data=productSchema.parse(payload.values);
      let productId=payload.productId;
      if(productId) {
        const current=await tx.product.findUniqueOrThrow({where:{id:productId}});
        if(current.updatedAt.toISOString()!==payload.expectedUpdatedAt) throw new Error("El producto cambió después de la vista previa. Vuelve a importar esta fila.");
        if(row.action==="UPDATE") {
          const updated=await tx.product.updateMany({where:{id:productId,updatedAt:current.updatedAt},data});
          if(updated.count!==1) throw new Error("Cambio concurrente en el producto. Vuelve a importar esta fila.");
        }
      } else productId=(await tx.product.create({data})).id;
      await tx.importRow.update({where:{id:row.id},data:{appliedAt:new Date(),errors:[]}});
      if(row.action!=="UNCHANGED") await tx.auditEvent.create({data:{actorId:actor.id,action:`imports.product.${row.action.toLowerCase()}`,entity:"Product",entityId:productId,metadata:{jobId:id,rowNumber:row.rowNumber}}});
    },{timeout:10000}); }
    catch(error) {
      failures++;
      const message=error instanceof Error && error.message.startsWith("El producto cambió") ? error.message : error instanceof Error && error.message.startsWith("Cambio concurrente") ? error.message : "No se aplicó esta fila: datos modificados, Código del producto/URL duplicado o referencia inválida. Corrige y carga un archivo nuevo.";
      await db.importRow.update({where:{id:row.id},data:{errors:[message]}});
    }
  }
  await db.$transaction(async tx=>{
    await tx.importJob.update({where:{id},data:{status:failures ? "FAILED" : "COMPLETED",finishedAt:new Date()}});
    await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.complete",entity:"ImportJob",entityId:id,metadata:{total:job.rows.length,failures}}});
  });
  return {total:job.rows.length,failures};
}
