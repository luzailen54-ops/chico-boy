"use client";

import {useEffect,useState} from "react";
import {ApprovalDialog} from "./approval-dialog";
import {approveDrawerAtDeviceAction,drawerPrintAction,drawerStatusAction,drawerTokenAction,requestDrawerAction} from "../autorizaciones/drawer-actions";
import {drawerPrintSlip} from "./drawer-print-slip";

const messages:Record<string,string>={
  PENDING:"Esperando respuesta del autorizador.",
  APPROVED:"Apertura autorizada.",
  SENDING:"El conector está enviando la orden a la impresora.",
  SENT:"Orden enviada a la impresora. Comprueba el cajón.",
  PRINT_REQUESTED:"Usa la 2Connect en el diálogo de impresión y comprueba el cajón.",
  FAILED:"El conector no pudo completar el envío. Revisa el cajón y la conexión antes de solicitar otra apertura.",
  UNKNOWN:"El conector no confirmó el resultado. Revisa el cajón antes de solicitar otra apertura.",
  REJECTED:"Se rechazó la apertura.",
  EXPIRED:"La autorización o solicitud venció.",
  SUPERSEDED:"La solicitud fue sustituida.",
  MISSING:"La solicitud ya no está disponible.",
};

export function DrawerButton({sessionId,initial}:{sessionId:string;initial:{id:string;status:string}|null}){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [request,setRequest]=useState(initial);
  const [command,setCommand]=useState<{token:string;expires:number}|null>(null);
  const [attempted,setAttempted]=useState(false);
  const requestId=request?.id, status=request?.status;

  useEffect(()=>{
    if(!requestId||!["PENDING","APPROVED","SENDING"].includes(status??""))return;
    let active=true,checking=false;
    async function check(){
      if(checking||document.hidden||!requestId)return;
      checking=true;
      try{
        const result=await drawerStatusAction(requestId);
        if(active)setRequest(current=>current?.id===requestId?{id:requestId,status:result}:current);
      }catch{}finally{checking=false;}
    }
    const timer=setInterval(()=>{void check();},2500);
    return ()=>{active=false;clearInterval(timer);};
  },[requestId,status]);

  useEffect(()=>{
    if(!command)return;
    const timer=setTimeout(()=>{
      setCommand(null);
      setMessage("Si el conector no se abrió, comprueba que esté instalado en esta PC.");
    },Math.max(0,command.expires-Date.now()));
    return ()=>clearTimeout(timer);
  },[command]);

  useEffect(()=>{
    if(status==="SENDING"||status==="SENT"||status==="FAILED"||status==="PRINT_REQUESTED"){
      setMessage("");
      setCommand(null);
      setAttempted(false);
    }
  },[status]);

  useEffect(()=>{
    if(!attempted||status!=="APPROVED")return;
    const timer=setTimeout(()=>{
      setMessage("Chico Boy no recibió respuesta del conector. En esta PC ejecuta VERIFICAR-CAJON-USB.cmd y comprueba que su URL coincida con la del navegador.");
    },9000);
    return ()=>clearTimeout(timer);
  },[attempted,status,command]);

  async function ask(recipient:string,reason:string,password?:string){
    setBusy(true);setMessage("");setCommand(null);setAttempted(false);
    try{
      const result=await requestDrawerAction(sessionId,recipient,reason);
      if(result.error){setMessage(result.error);return;}
      setRequest({id:result.id,status:result.status});
      if(password!==undefined){
        const local=await approveDrawerAtDeviceAction(result.id,password);
        if(local.error){setMessage(local.error+" La solicitud sigue pendiente.");return;}
        setRequest({id:result.id,status:"APPROVED"});
      }
      setOpen(false);
    }catch{setMessage("No se pudo conectar. Intenta nuevamente.");}
    finally{setBusy(false);}
  }

  async function prepare(){
    if(!requestId)return;
    setBusy(true);setMessage("");setAttempted(false);
    try{
      const result=await drawerTokenAction(requestId);
      if(result.error){setMessage(result.error);return;}
      setCommand({token:result.token,expires:Date.now()+40000});
    }catch{setMessage("No se pudo preparar la orden.");}
    finally{setBusy(false);}
  }

  async function printLine(){
    if(!requestId||busy)return;
    const preview=window.open("about:blank","_blank","popup,width=480,height=300");
    if(!preview){setMessage("Permite las ventanas emergentes de Chico Boy y vuelve a intentarlo.");return;}
    preview.opener=null;
    setBusy(true);setMessage("");
    try{
      const result=await drawerPrintAction(requestId);
      if(result.error){preview.close();setMessage(result.error);return;}
      setRequest({id:requestId,status:"PRINT_REQUESTED"});
      if(!preview.closed){
        preview.document.open();
        preview.document.write(drawerPrintSlip);
        preview.document.close();
        preview.addEventListener("afterprint",()=>preview.close(),{once:true});
        preview.focus();
        preview.print();
      }
    }catch{preview.close();setMessage("No se pudo abrir el diálogo de impresión. Comprueba el cajón antes de solicitar otra apertura.");}
    finally{setBusy(false);}
  }

  const button="rounded-lg border border-teal-600 px-3 py-2 text-xs font-semibold text-teal-800";
  return <div className="flex flex-wrap items-center gap-2">
    {status==="APPROVED"?<>
      <button type="button" className="rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white" disabled={busy} onClick={()=>void printLine()}>Abrir con impresión mínima</button>
      {command
       ?<a className={button} href={busy?undefined:`chicoboy-drawer://open/${command.token}`} aria-disabled={busy} onClick={()=>{setAttempted(true);setMessage("Esperando al conector de Windows…");}}>Abrir cajón USB</a>
       :<button type="button" className={button} disabled={busy} onClick={()=>void prepare()}>Usar conector USB</button>}
    </>:status==="SENDING"?null:
      <button type="button" className={button} disabled={busy} onClick={()=>{setMessage("");setOpen(true);}}>
        {status==="PENDING"?"Solicitar a otro autorizador":"Abrir cajón sin venta"}
      </button>}
    {(status||message)&&!open&&<p role="status" className="text-xs text-slate-700">{status?messages[status]:null} {message}</p>}
    <ApprovalDialog open={open} sessionId={sessionId} lines={[]} busy={busy} message={message} title="Autorizar apertura del cajón"
      description="Elige un encargado e indica el motivo de la apertura sin venta."
      onClose={()=>setOpen(false)} onRequest={ask}/>
  </div>;
}
