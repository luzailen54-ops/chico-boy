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
type Classification = {slug:string;name:string};
type ClassificationKind = "brand"|"category";
type ClassificationPlan = Partial<Record<ClassificationKind,Classification>>;
function resolveClassification(value:string, name:string, existing:(Classification&{id:string})[], label:string) {
  const key=value.toLowerCase();
  const bySlug=existing.find(item=>item.slug===key);
  if(bySlug)return {id:bySlug.id};
  const nameKey=(name||value).toLowerCase();
  const byName=existing.filter(item=>item.name.toLowerCase()===nameKey);
  if(byName.length===1)return {id:byName[0].id};
  const slug=slugify(value);
  if(byName.length===0 && slug && (name||value).length>=2 && (name||value).length<=100){
    const current=existing.find(item=>item.slug===slug);
    if(current)return {id:current.id};
    const displayName=name || (value===slug?value.replaceAll("-"," ").replace(/^./,letter=>letter.toUpperCase()):value);
    return {missing:{slug,name:displayName}};
  }
  throw new Error(`${label} ausente o ambigua. Usa su nombre o URL exacta.`);
}
export async function uploadImport(file:File,delimiter:","|";"|"\t") {
  const actor=await importer();
  if(!file || typeof file.arrayBuffer!=="function") throw new Error("Selecciona un archivo.");
  if(file.size>5*1024*1024) throw new Error("Máximo 5 MB.");
  const source=await parseImport(Buffer.from(await file.arrayBuffer()),file.name,delimiter,10000);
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
export async function previewImport(id:string,input:unknown,expectedVersion?:string) {
  const {job,source}=await getImport(id); const mapping=mappingSchema.parse(input);
  if(job.status!=="PREVIEW") throw new Error("La importación ya se ejecutó. Carga un archivo nuevo para otros cambios.");
  const sheet=source.sheets[mapping.sheet]; if(!sheet) throw new Error("Selecciona una hoja válida.");
  const versionColumn=sheet.headers.indexOf("Versión de catálogo");
  if(versionColumn>=0&&sheet.rows.some(row=>row.cells[versionColumn]!=="1"))throw new Error("Esta versión del catálogo no es compatible con el importador.");
  if(mapping.columns.sku===null || mapping.columns.sku===undefined) throw new Error("Relaciona la columna Código del producto.");
  if(Object.values(mapping.columns).some(i=>i!==null && i!==undefined && i>=sheet.headers.length)) throw new Error("Una columna seleccionada no existe.");
  const values=sheet.rows.map(row=>({row,values:mappedValues(row.cells,mapping)}));
  const skus=values.map(v=>v.values.sku?.toUpperCase() ?? "");
  const duplicates=repeatedValues(skus.filter(Boolean));
  const [products,brands,categories]=await Promise.all([db.product.findMany({where:{sku:{in:skus}}}),db.brand.findMany(),db.category.findMany()]);
  const bySku=new Map(products.map(product=>[product.sku,product]));
  const rows=values.map(({row,values},index)=>{
    const sku=skus[index]; const old=bySku.get(sku); const errors:string[]=[];
    const classifications:ClassificationPlan={};
    const missing:ClassificationPlan={};
    let skip=false;
    let pending=false;
    const base={retailPrice2:old?.retailPrice2?.toString()??null,minMarkupPercent:old?.minMarkupPercent?.toString()??null, sku, name:old?.name ?? "", slug:old?.slug ?? "", brandId:old?.brandId ?? "", categoryId:old?.categoryId ?? "", price:old?.price.toString() ?? "", promotionalPrice:old?.promotionalPrice?.toString() ?? null, shortDescription:old?.shortDescription ?? "", description:old?.description ?? "", active:old?.active ?? true, visible:old?.visible ?? true, featured:old?.featured ?? false };
    if(duplicates.has(sku)) errors.push("Código del producto repetido dentro del archivo. Corrige todas las filas con ese Código del producto.");
    try {
      for(const field of ["retailPrice2","minMarkupPercent"] as const)if(values[field])base[field]=money(values[field]);
      if(values.name!==undefined) base.name=values.name;
      if(values.price!==undefined) base.price=money(values.price);
      if(values.promotionalPrice!==undefined) base.promotionalPrice=values.promotionalPrice ? money(values.promotionalPrice) : null;
      for(const field of ["shortDescription","description"] as const) if(values[field]!==undefined) base[field]=values[field];
      for(const field of ["active","visible","featured"] as const) if(values[field]) base[field]=booleanValue(values[field]);
      base.slug=values.slug || base.slug || `${slugify(base.name).slice(0,100)}-${slugify(sku)}`;
    } catch(error) { errors.push(error instanceof Error ? error.message : "Datos inválidos."); }
    for(const [field,label,existing] of [["brand","Marca",brands],["category","Categoría",categories]] as const){
      const key=field==="brand"?"brandId":"categoryId";
      if(!values[field]&&base[key])continue;
      try{
        const resolved=resolveClassification(values[field]??"",values[field==="brand"?"brandName":"categoryName"]??"",existing,label);
        if(resolved.id){
          base[key]=resolved.id;
          continue;
        }
        const item=resolved.missing!;
        missing[field]=item;
        const decision=mapping.decisions?.[field][item.slug];
        if(decision==="SKIP"){
          skip=true;
        }else if(decision==="CREATE"||decision==="UNASSIGNED"){
          const fallback=field==="brand"?{slug:"sin-marca",name:"Sin marca"}:{slug:"sin-categoria",name:"Sin categoría"};
          classifications[field]=decision==="CREATE"?item:fallback;
        }else if(decision){
          const target=existing.find(entry=>entry.id===decision);
          if(!target)throw new Error(`${label}: la clasificación seleccionada ya no existe.`);
          base[key]=target.id;
          continue;
        }else{
          pending=true;
        }
        base[key]=classifications[field]?.slug??item.slug;
      }catch(error){
        errors.push(error instanceof Error?error.message:`${label} inválida.`);
      }
    }
    const validated=productSchema.safeParse(base);
    if(!validated.success) errors.push(...validated.error.issues.filter(issue=>issue.path[0]!=="brandId"&&issue.path[0]!=="categoryId").map(issue=>`${LABELS[String(issue.path[0]) as keyof typeof LABELS] ?? String(issue.path[0] ?? "Precio promocional")}: valor inválido o ausente.`));
    const changes=old ? Object.keys(base).filter(k=> {
      const field=k as keyof typeof base;
      if(field==="price") { try { return !old.price.eq(base.price); } catch { return true; } }
      if(field==="promotionalPrice") { if(old.promotionalPrice===null || base.promotionalPrice===null) return old.promotionalPrice!==null || base.promotionalPrice!==null;try{return !old.promotionalPrice.eq(base.promotionalPrice);}catch{return true;} }
      return String(old[field])!==String(base[field]);
    }) : Object.keys(base);
    const action=skip?"SKIP":errors.length?"ERROR":pending?"PENDING":old?(changes.length?"UPDATE":"UNCHANGED"):"CREATE";
    return {jobId:id,rowNumber:row.number,sku:sku || null,action,payload:{values:base,productId:old?.id ?? null,expectedUpdatedAt:old?.updatedAt.toISOString() ?? null,changes,classifications,missing},errors:skip?[]:errors};
  });
  const applicable=rows.filter(row=>row.action!=="SKIP"&&row.action!=="PENDING"&&row.action!=="ERROR");
  const slugs=applicable.map(row=>row.payload.values.slug);
  const conflicts=await db.product.findMany({where:{slug:{in:slugs}},select:{id:true,slug:true}});
  const repeatedSlugs=repeatedValues(slugs);
  const bySlug=new Map(conflicts.map(product=>[product.slug,product.id]));
  for(const row of applicable) {
    const slug=row.payload.values.slug;
    if(repeatedSlugs.has(slug) || (bySlug.has(slug)&&bySlug.get(slug)!==row.payload.productId)) { row.errors.push("URL de producto repetida. Usa una URL única."); row.action="ERROR"; }
  }
  await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM "ImportJob" WHERE id=${id} FOR UPDATE`;
    const current=await tx.importJob.findUniqueOrThrow({where:{id}}); if(current.status!=="PREVIEW") throw new Error("La importación cambió de estado. Recarga la página.");
    if(expectedVersion&&current.updatedAt.toISOString()!==expectedVersion)throw new Error("La vista previa cambió. Recarga y vuelve a elegir.");
    await tx.importRow.deleteMany({where:{jobId:id}});
    await tx.importRow.createMany({data:rows});
    await tx.importJob.update({where:{id},data:{columnMap:mapping as Prisma.InputJsonValue}});
  },{timeout:30000});
}
function repeatedValues(values:string[]){
  const seen=new Set<string>();
  const repeated=new Set<string>();
  for(const value of values){
    if(seen.has(value))repeated.add(value);
    seen.add(value);
  }
  return repeated;
}
export async function applyImport(id:string,expectedVersion:string) {
  const {actor,job}=await ownedJob(id);
  const rows=job.rows.filter(row=>row.action!=="SKIP");
  if(!rows.length || rows.some(r=>r.action==="ERROR"||r.action==="PENDING")) throw new Error("Resuelve las marcas y categorías pendientes y verifica la vista previa antes de importar.");
  const claimed=await db.importJob.updateMany({where:{id,createdById:actor.id,status:"PREVIEW",updatedAt:new Date(expectedVersion)},data:{status:"PROCESSING"}});
  if(claimed.count!==1) throw new Error("La vista previa cambió o ya está ejecutándose. Recarga la página.");
  let failures=0;
  for(const row of rows) {
    try { await db.$transaction(async tx=>{
      const payload=row.payload as unknown as { values: unknown; productId:string|null; expectedUpdatedAt:string|null;classifications?:{brand?:Classification;category?:Classification} };
      const data=productSchema.parse(payload.values);
      const {brand,category}=payload.classifications??{};
      if(brand)data.brandId=(await tx.brand.upsert({where:{slug:brand.slug},create:brand,update:{}})).id;
      if(category)data.categoryId=(await tx.category.upsert({where:{slug:category.slug},create:category,update:{}})).id;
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
    await tx.auditEvent.create({data:{actorId:actor.id,action:"imports.complete",entity:"ImportJob",entityId:id,metadata:{total:rows.length,skipped:job.rows.length-rows.length,failures}}});
  });
  return {total:rows.length,failures};
}

export async function updateClassificationDecisions(id:string,version:string,decisions:unknown){
  const {job}=await ownedJob(id);
  await previewImport(id,{...mappingSchema.parse(job.columnMap),decisions},version);
}
