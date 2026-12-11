"use client";

import {useEffect,useState} from "react";

type CostRecord={supplier:string;product:string;cost:string;date:string};
type History={previous:CostRecord|null;alternative:CostRecord|null};
const costLabel=(value:number)=>new Intl.NumberFormat("es-DO",{style:"currency",currency:"DOP",maximumFractionDigits:4}).format(value);
const dateLabel=(value:string)=>new Date(value).toLocaleDateString("es-DO",{timeZone:"America/Santo_Domingo"});

export function ReceiptCostHistory({productId,supplier,cost}:{productId:string;supplier:string;cost:string}){
  const name=supplier.trim();
  const [result,setResult]=useState<{key:string;history:History}|null>(null);
  const key=`${productId}:${name}`;
  useEffect(()=>{
    if(!name)return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const query=new URLSearchParams({type:"receipt-cost-history",productId,supplier:name});
        const response=await fetch(`/api/admin/seleccion?${query}`,{signal:controller.signal});
        if(!response.ok)return;
        const history:History=await response.json();
        if(!controller.signal.aborted)setResult({key,history});
      }catch{/* The receipt can still be entered when history is unavailable. */}
    },300);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[productId,name,key]);
  if(result?.key!==key||cost===""||!Number.isFinite(Number(cost)))return null;
  const {previous,alternative}=result.history;
  const difference=previous?Number(cost)-Number(previous.cost):0;
  const cheaper=alternative&&Number(alternative.cost)<Number(cost);
  if(!difference&&!cheaper)return null;
  return <div className="mt-1 space-y-1 text-xs text-slate-600">
    {difference!==0&&previous&&<p className={difference>0?"text-amber-800":"text-teal-800"}>
      {difference>0?"Subió":"Bajó"} {costLabel(Math.abs(difference))} frente a la última compra a este proveedor ({costLabel(Number(previous.cost))} · {dateLabel(previous.date)}).
    </p>}
    {cheaper&&<details>
      <summary className="cursor-pointer text-teal-800">Otro proveedor tiene un costo previo menor</summary>
      <p className="mt-1">{alternative.supplier} · {dateLabel(alternative.date)} · {alternative.product} · {costLabel(Number(alternative.cost))} por unidad.</p>
    </details>}
  </div>;
}
