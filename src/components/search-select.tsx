"use client";
import {useEffect,useId,useRef,useState} from "react";

type Option={id:string;name:string;wholesale?:boolean};
type SearchType="brands"|"categories"|"customers"|"banks"|"inventory-products"|"route-products"|"route-customers"|"suppliers";

export function SearchSelect({name,type,initial=[],value="",label,required=false,onSelect}:{
 name?:string;type:SearchType;initial?:Option[];value?:string;label:string;required?:boolean;
 onSelect?:(id:string,option?:Option)=>void;
}){
 const id=useId(),input=useRef<HTMLInputElement>(null);
 const [chosen,setChosen]=useState<Option|undefined>(initial.find(option=>option.id===value));
 const [query,setQuery]=useState(""),[open,setOpen]=useState(false),[index,setIndex]=useState(-1);
 const [items,setItems]=useState(initial),[page,setPage]=useState(1),[pages,setPages]=useState(1);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  if(!open)return;
  const controller=new AbortController();
  const timer=setTimeout(async()=>{
   setBusy(true);setError("");
   try{
    const response=await fetch(`/api/admin/seleccion?${new URLSearchParams({type,q:query,page:String(page)})}`,{signal:controller.signal});
    if(!response.ok)throw Error();
    const data=await response.json();
    setItems(data.items);setPages(data.pages);setIndex(-1);
   }catch{if(!controller.signal.aborted)setError("No se pudo buscar. Intenta de nuevo.");}
   finally{if(!controller.signal.aborted)setBusy(false);}
  },170);
  return ()=>{clearTimeout(timer);controller.abort();};
 },[open,query,page,type]);
 useEffect(()=>{input.current?.setCustomValidity(required&&!chosen?"Selecciona una opción del listado.":"");},[required,chosen]);

 function choose(option?:Option){
  setChosen(option);setOpen(false);setQuery("");setPage(1);setIndex(-1);
  input.current?.setCustomValidity(required&&!option?"Selecciona una opción del listado.":"");
  onSelect?.(option?.id??"",option);
 }
 function show(){
  if(open)return;
  setQuery("");setPage(1);setIndex(-1);setOpen(true);setBusy(true);
 }
 return <div className="relative" onBlur={event=>{
  if(!event.currentTarget.contains(event.relatedTarget)){setOpen(false);setQuery("");}
 }}>
  {name&&<input type="hidden" name={name} value={chosen?.id??""}/>}
  <div className="relative">
   <input ref={input} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={open} aria-controls={id}
     aria-activedescendant={open&&index>=0? `${id}-${index}`:undefined} autoComplete="off" required={required}
     placeholder={`Buscar o seleccionar ${label}`} className="w-full pr-10"
     value={open?query:chosen?.name??""}
     onClick={show} onFocus={show} onChange={event=>{
      if(chosen)choose();
      setQuery(event.target.value);setItems([]);setPage(1);setIndex(-1);setOpen(true);setBusy(true);
     }}
     onKeyDown={event=>{
      if(event.key==="Escape"){setOpen(false);setQuery("");return;}
      if(event.key==="ArrowDown"||event.key==="ArrowUp"){
       event.preventDefault();
       if(!open){show();return;}
       const delta=event.key==="ArrowDown"?1:-1;
       if(items.length)setIndex(current=>current<0?(delta>0?0:items.length-1):(current+delta+items.length)%items.length);
      }
      if(event.key==="Enter"&&open){event.preventDefault();if(!busy&&items[index])choose(items[index]);}
     }}/>
   <button type="button" aria-label={open?"Cerrar opciones":"Mostrar opciones"} className="absolute inset-y-0 right-0 px-3 text-teal-800"
     onMouseDown={event=>event.preventDefault()} onClick={()=>{if(open){setOpen(false);setQuery("");}else{input.current?.focus();show();}}}>▾</button>
  </div>
  {open&&<div className="absolute inset-x-0 z-30 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
   <ul id={id} role="listbox" aria-label={label} aria-busy={busy} className="max-h-52 overflow-y-auto py-1">
    {items.map((option,i)=><li id={`${id}-${i}`} role="option" aria-selected={chosen?.id===option.id} key={option.id}
      className={`cursor-pointer px-3 py-2 text-sm hover:bg-teal-50 ${index===i?"bg-teal-100":""}`}
      onMouseDown={event=>event.preventDefault()} onClick={()=>{if(!busy)choose(option);}}>{option.name}{type==="customers"&&option.wholesale?" · Mayorista":""}</li>)}
   </ul>
   {(busy||error||!items.length)&&<p className="px-3 py-2 text-xs text-slate-600">{busy?"Buscando…":error||"Sin resultados"}</p>}
   {(pages>1||chosen)&&<div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs">
    {chosen&&<button type="button" className="text-teal-700" onClick={()=>choose()}>Quitar selección</button>}
    {pages>1&&<div className="flex gap-3"><button type="button" disabled={busy||page<=1} onClick={()=>{setBusy(true);setPage(page-1);}}>←</button><span>{page}/{pages}</span><button type="button" disabled={busy||page>=pages} onClick={()=>{setBusy(true);setPage(page+1);}}>→</button></div>}
   </div>}
  </div>}
 </div>;
}
