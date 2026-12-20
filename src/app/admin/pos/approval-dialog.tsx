"use client";

import { useEffect, useId, useRef, useState } from "react";
import { approverListAction } from "../autorizaciones/actions";

type Approver = { id:string; name:string; email:string; isSelf:boolean };
export function ApprovalDialog({ open, sessionId, lines, busy, message, onClose, onRequest, allowSelf=false, adminOnly=false, title="Este precio necesita autorización", description="Elige quién revisará el ticket." }: {
  open:boolean;
  sessionId:string;
  lines:{id:string;name:string;requested:string;minimum?:string|null}[];
  busy:boolean;
  message:string;
  allowSelf?:boolean;
  adminOnly?:boolean;
  title?:string;
  description?:string;
  onClose:()=>void;
  onRequest:(recipient:string,reason:string,password?:string)=>Promise<void>;
}) {
  const dialog=useRef<HTMLDialogElement>(null), password=useRef<HTMLInputElement>(null);
  const headingId=useId();
  const [users,setUsers]=useState<Approver[]>([]), [search,setSearch]=useState(""), [recipient,setRecipient]=useState("");
  const [reason,setReason]=useState(""), [local,setLocal]=useState(false), [listStatus,setListStatus]=useState("");
  useEffect(()=>{
    if(!open){dialog.current?.close();return;}
    if(!dialog.current?.open)dialog.current?.showModal();
    let active=true;
    setListStatus("Cargando autorizadores…");
    void approverListAction(sessionId,allowSelf,adminOnly).then(result=>{
      if(!active)return;
      setUsers(result);
      setRecipient(previous=>result.some(user=>user.id===previous)?previous:result.find(user=>user.isSelf)?.id??"");
      setListStatus(result.length?"":"No hay autorizadores disponibles para esta caja.");
    }).catch(()=>{if(active){setUsers([]);setRecipient("");setListStatus("No se pudo consultar a los autorizadores.");}});
    return ()=>{active=false;};
  },[open,sessionId,allowSelf,adminOnly]);
  const self=users.some(user=>user.id===recipient&&user.isSelf);
  const atDevice=local||self;
  const filtered=users.filter(user=>user.id===recipient||`${user.name} ${user.email}`.toLowerCase().includes(search.trim().toLowerCase()));
  const ready=!!recipient&&reason.trim().length>=5&&!busy&&!listStatus;
  function submit() {
    const value=atDevice?password.current?.value:"";
    if(atDevice&&!value){password.current?.focus();return;}
    if(password.current)password.current.value="";
    void onRequest(recipient,reason,atDevice?value:undefined);
  }
  return <dialog ref={dialog} onCancel={event=>{event.preventDefault();if(!busy)onClose();}}
    onKeyDown={event=>{if(event.key==="Enter"&&event.target instanceof HTMLInputElement)event.preventDefault();}}
    aria-labelledby={headingId}
    className="max-h-[90dvh] w-[min(94vw,36rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-900/55">
    <div className="flex items-start justify-between gap-3">
      <div><h2 id={headingId} className="text-xl font-bold">{title}</h2><p className="mt-1 text-sm text-slate-600">{description}</p></div>
      <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border px-3 py-1.5" aria-label="Cerrar solicitud">Cerrar</button>
    </div>
    {lines.length>0&&<ul className="my-4 max-h-36 overflow-y-auto rounded-lg bg-amber-50 px-4 py-2 text-sm">
      {lines.map(line=><li className="py-1" key={line.id}><strong>{line.name}</strong> · {line.requested}{line.minimum?` · Mín. RD$ ${line.minimum}`:""}</li>)}
    </ul>}
    <div className="mt-4 space-y-3">
      <label className="block text-sm">Buscar por nombre o correo<input type="search" autoComplete="off" className="mt-1 block w-full rounded-lg border p-2" value={search} onChange={event=>setSearch(event.target.value)} /></label>
      <label className="block text-sm">{adminOnly?"Administrador":"Supervisor o administrador"}<select className="mt-1 block w-full rounded-lg border p-2" value={recipient} onChange={event=>setRecipient(event.target.value)}>
        <option value="">Selecciona a una persona</option>
        {filtered.map(user=><option key={user.id} value={user.id}>{user.name} ({user.isSelf?"tú":user.email})</option>)}
      </select></label>
      {listStatus&&<p role="status" className="text-sm text-slate-600">{listStatus}</p>}
      <label className="block text-sm">Motivo<textarea maxLength={300} rows={2} className="mt-1 block w-full rounded-lg border p-2" value={reason} onChange={event=>setReason(event.target.value)} /></label>
      {!self&&<div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!local} className={`rounded-lg border px-3 py-2 text-sm ${!local?"border-teal-700 bg-teal-50 text-teal-800":""}`} onClick={()=>setLocal(false)}>A distancia</button>
        <button type="button" aria-pressed={local} className={`rounded-lg border px-3 py-2 text-sm ${local?"border-teal-700 bg-teal-50 text-teal-800":""}`} onClick={()=>setLocal(true)}>En este dispositivo</button>
      </div>}
      {atDevice&&<label className="block text-sm">{self?"Tu contraseña":"Contraseña del autorizador"}<input ref={password} type="password" autoComplete="off" maxLength={128} className="mt-1 block w-full rounded-lg border p-2" /></label>}
      {message&&<p role="status" className="text-sm text-slate-700">{message}</p>}
      <button type="button" onClick={submit} disabled={!ready} className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-40">{busy?"Procesando…":self?"Confirmar y autorizar":atDevice?"Autorizar en caja":"Enviar solicitud"}</button>
    </div>
  </dialog>;
}
