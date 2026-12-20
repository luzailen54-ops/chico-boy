"use client";

import {useEffect,useRef,useState} from "react";

export function RouteCashWorkspace({routeId,customerId,background=false}:{routeId:string;customerId?:string;background?:boolean}){
  const frame=useRef<HTMLIFrameElement>(null);
  const [height,setHeight]=useState(600);
  const query=new URLSearchParams({route:routeId,embedded:"1",...(customerId?{customer:customerId}:{}),...(background?{background:"1"}:{})});
  useEffect(()=>{
    if(background)return;
    const resize=(event:MessageEvent)=>{
      if(event.origin!==location.origin||event.source!==frame.current?.contentWindow||event.data?.type!=="route-cash-height")return;
      const next=Number(event.data.height);
      if(Number.isFinite(next))setHeight(Math.max(260,Math.min(next,1500)));
    };
    window.addEventListener("message",resize);
    return ()=>window.removeEventListener("message",resize);
  },[background]);
  return <iframe ref={frame} title={background?"Sincronización de cobros de ruta":"Deudas y cobros de la ruta"} hidden={background} src={`/ruta-cobros/index.html?${query}`}
    className="my-4 w-full rounded-xl border bg-slate-100" style={{height}}/>;
}
