import {classificationAction} from "../actions";
import type {ColumnMapping} from "@/modules/imports/mapping";

type Kind="brand"|"category";
type Classification={slug:string;name:string};
export type ClassificationRow={
  missing?:Partial<Record<Kind,Classification>>;
  values:{brandId?:string;categoryId?:string};
};
type Destination={id:string;name:string};

export function ClassificationReview({id,version,rows,decisions,destinations}:{
  id:string;
  version:string;
  rows:ClassificationRow[];
  decisions:ColumnMapping["decisions"];
  destinations:Record<Kind,Destination[]>;
}){
  const groups=(["brand","category"] as const).map(kind=>{
    const missing=new Map<string,Classification&{count:number}>();
    const matched=new Set<string>();
    for(const row of rows){
      const candidate=row.missing?.[kind];
      if(candidate){
        const previous=missing.get(candidate.slug);
        missing.set(candidate.slug,{...candidate,count:(previous?.count??0)+1});
      }else{
        const destination=row.values[kind==="brand"?"brandId":"categoryId"];
        if(destination)matched.add(destination);
      }
    }
    return {kind,missing:[...missing.values()].sort((a,b)=>a.name.localeCompare(b.name,"es")),matched};
  });
  const hasMissing=groups.some(group=>group.missing.length>0);
  return <form action={classificationAction} className="my-6 space-y-4 rounded-xl border border-slate-200 bg-white p-5">
    <h3 className="text-lg font-semibold">Marcas y categorías del archivo</h3>
    <input type="hidden" name="id" value={id}/>
    <input type="hidden" name="version" value={version}/>
    <div className="grid gap-4 lg:grid-cols-2">
      {groups.map(({kind,missing,matched})=>{
        const label=kind==="brand"?"Marcas":"Categorías";
        const fallback=kind==="brand"?"Sin marca":"Sin categoría";
        return <section key={kind} className="min-w-0 space-y-2">
          <h4 className="font-semibold">{label}</h4>
          <p className="text-sm text-slate-600">{matched.size} encontradas · {missing.length} faltantes en destino</p>
          {matched.size>0&&<details className="text-sm">
            <summary className="cursor-pointer text-teal-700">Ver coincidencias</summary>
            <ul className="mt-2 list-disc pl-5">{destinations[kind].filter(item=>matched.has(item.id)).map(item=><li key={item.id}>{item.name}</li>)}</ul>
          </details>}
          {missing.map(item=><label key={item.slug} className="block rounded-lg border p-3">
            <span className="font-medium">{item.name}</span>
            <span className="ml-2 text-sm text-slate-600">· {item.count} {item.count===1?"producto":"productos"}</span>
            <select name={`${kind}:${item.slug}`} defaultValue={decisions?.[kind][item.slug]??""} className="mt-2 w-full rounded-md border p-2">
              <option value="">Selecciona qué hacer</option>
              <option value="CREATE">Crear en el catálogo de destino</option>
              <option value="UNASSIGNED">Cargar como «{fallback}»</option>
              <option value="SKIP">Omitir los productos asociados</option>
              {destinations[kind].length>0&&<optgroup label="Usar una existente">
                {destinations[kind].map(destination=><option key={destination.id} value={destination.id}>{destination.name}</option>)}
              </optgroup>}
            </select>
          </label>)}
        </section>;
      })}
    </div>
    {hasMissing&&<div className="flex flex-wrap gap-3">
      <button className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Actualizar vista previa</button>
      <button name="bulk" value="CREATE" className="rounded-lg border px-4 py-2 font-semibold text-teal-700">Marcar todas para crear</button>
    </div>}
  </form>;
}
