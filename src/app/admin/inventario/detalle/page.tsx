import {randomUUID} from "node:crypto";
import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {z} from "zod";
import {SearchSelect} from "@/components/search-select";
import {db} from "@/infrastructure/database";
import {requirePermission} from "@/modules/identity/access";
import {breakPack,registerLooseStock} from "@/modules/pos/break-pack";
import {PosError} from "@/modules/pos/domain";
import {AccessError} from "@/shared/errors";

async function convert(form:FormData){
  "use server";
  const actor=await requirePermission("inventory.manage","inventory");
  const source=String(form.get("sourceId")??"");
  const mode=form.get("operation")==="loose"?"loose":"pack";
  let message="";
  try{
    const result=await (mode==="loose"?registerLooseStock:breakPack)(db,actor,Object.fromEntries(form));
    message=result.reason;
  }catch(error){
    const q=new URLSearchParams({source,mode,error:error instanceof PosError||error instanceof AccessError?error.message:"No se pudo registrar. Revisa el almacén, el producto suelto, las cantidades y el precio."});
    for(const name of ["key","locationId","packages","unitsPerPackage","salePrice","quantity","unitCost"]){
      const value=form.get(name);
      if(typeof value==="string")q.set(name,value.slice(0,80));
    }
    redirect(`/admin/inventario/detalle?${q}`);
  }
  for(const path of ["/admin/inventario","/admin/pos","/admin/contabilidad","/catalogo","/producto"])revalidatePath(path,"layout");
  redirect(`/admin/inventario/detalle?${new URLSearchParams({source,mode,saved:message})}`);
}

export default async function BreakPackPage({searchParams}:{searchParams:Promise<{
  source?:string;error?:string;saved?:string;key?:string;locationId?:string;packages?:string;unitsPerPackage?:string;salePrice?:string;mode?:string;quantity?:string;unitCost?:string;
}>}){
  const actor=await requirePermission("inventory.manage","inventory");
  const q=await searchParams;
  const loose=q.mode==="loose";
  if(!q.source&&!loose)redirect("/admin/inventario");
  const scope=actor.permissions.includes("inventory.all")?{}:{id:{in:actor.locationIds}};
  const [source,choices,locations]=await Promise.all([
    q.source?db.product.findFirst({where:{id:q.source,active:true,currency:"DOP",detailedFromId:null},select:{id:true,name:true,sku:true,detailedProduct:{select:{name:true,sku:true,price:true}}}}):null,
    !loose&&q.source?db.stockBalance.findMany({where:{productId:q.source,onHand:{gt:0},location:{active:true,...scope}},include:{location:true},orderBy:{location:{name:"asc"}}}):[],
    loose?db.location.findMany({where:{active:true,...scope},orderBy:{name:"asc"}}):[],
  ]);
  if(!loose&&!source)notFound();
  const balances=choices.filter(row=>row.onHand>row.reserved);
  const field="mt-2 block w-full rounded-lg border border-slate-300 bg-white p-3";
  return <>
    <Link href="/admin/inventario" className="text-teal-700">← Volver a inventario</Link>
    <h1 className="my-4 text-3xl font-bold">{loose?"Registrar unidades ya abiertas":"Pasar a venta al detalle"}</h1>
    {source&&!loose&&<p className="my-3">{source.name} · {source.sku}</p>}
    {!loose&&<Link href={`/admin/inventario/detalle?mode=loose&source=${encodeURIComponent(q.source??"")}`} className="text-teal-700 underline">Registrar unidades ya abiertas</Link>}
    {q.error&&<p role="alert" className="my-3 text-red-700">{q.error}</p>}
    {q.saved&&<p role="status" className="my-3 text-emerald-700">Operación registrada. {q.saved}</p>}
    {loose?<form action={convert} className="my-5 grid max-w-4xl gap-4 rounded-xl border p-5 md:grid-cols-2">
      <input type="hidden" name="operation" value="loose"/>
      <input type="hidden" name="key" value={z.uuid().safeParse(q.key).success?q.key:randomUUID()}/>
      <label>Almacén<select name="locationId" className={field} defaultValue={q.locationId} required>
        {locations.map(location=><option key={location.id} value={location.id}>{location.name}</option>)}
      </select></label>
      <div>Producto entero<SearchSelect name="sourceId" type="inventory-products" label="producto entero" initial={source?[{id:source.id,name:`${source.name} · ${source.sku}`}]:[]} value={source?.id} required/>
        <p className="text-sm text-slate-600">Las unidades se registran en la ficha Detallado del producto elegido.</p>
      </div>
      <label>Unidades sueltas que tienes<input name="quantity" type="number" min={1} max={1_000_000} step={1} defaultValue={q.quantity} className={field} required/></label>
      <label>Costo por unidad (RD$)<input name="unitCost" type="number" min="0" step="0.0001" defaultValue={q.unitCost} className={field} required/></label>
      {(actor.permissions.includes("catalog.manage")||actor.permissions.includes("pricing.manage"))&&<label>Precio de venta por unidad (RD$)
        <input name="salePrice" type="number" min="0.01" step="0.01" defaultValue={q.salePrice} className={field} placeholder="Necesario si es su primera entrada"/>
      </label>}
      <label className="md:col-span-2"><input type="checkbox" name="confirmed" required/> Confirmo que estas unidades todavía no están registradas en inventario.</label>
      <button disabled={!locations.length} className="justify-self-start rounded-lg bg-teal-700 px-4 py-3 font-bold text-white disabled:opacity-50">Agregar unidades sueltas</button>
    </form>:source&&balances.length>0?<form action={convert} className="my-5 grid max-w-4xl gap-4 rounded-xl border p-5 md:grid-cols-2">
      <input type="hidden" name="sourceId" value={source.id}/>
      <input type="hidden" name="key" value={z.uuid().safeParse(q.key).success?q.key:randomUUID()}/>
      <label>Almacén<select name="locationId" className={field} defaultValue={q.locationId} required>
        {balances.map(row=><option key={row.locationId} value={row.locationId}>{row.location.name} · {row.onHand-row.reserved} libres · {row.averageCost===null?"Costo pendiente":`RD$ ${row.averageCost.toFixed(4)} por paquete`}</option>)}
      </select></label>
      <p className="self-center">Producto suelto: <strong>{source.detailedProduct?.name??`${source.name} Detallado`}</strong></p>
      <label>Paquetes que vas a abrir<input name="packages" type="number" min={1} max={1_000_000} step={1} defaultValue={q.packages??"1"} className={field} required/></label>
      <label>Unidades que trae cada paquete<input name="unitsPerPackage" type="number" min={1} max={1_000_000} step={1} defaultValue={q.unitsPerPackage} className={field} required/></label>
      {(actor.permissions.includes("catalog.manage")||actor.permissions.includes("pricing.manage"))&&<label>Precio de venta por unidad (RD$)
        <input name="salePrice" type="number" min="0.01" step="0.01" defaultValue={q.salePrice} className={field} placeholder={source.detailedProduct?"Conservar el precio actual":"Necesario para crear Detallado"} required={!source.detailedProduct}/>
        <small className="mt-1 block text-slate-600">Actualiza el precio general del producto suelto. Si tiene una promoción vigente, se sigue aplicando.</small>
      </label>}
      <p className="text-sm text-slate-600 md:col-span-2">El sistema descuenta los paquetes y agrega las unidades sueltas al mismo almacén con su parte del costo.</p>
      <button className="justify-self-start rounded-lg bg-teal-700 px-4 py-3 font-bold text-white">Registrar apertura de paquetes</button>
    </form>:<p className="my-5 text-slate-600">No hay paquetes libres en tus almacenes.</p>}
  </>;
}
