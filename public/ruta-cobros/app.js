import {deviceVaultKey,listVaultIds,openVault,readVault,saveVault,unlockVault,vaultKey} from "./vault.js";

const byId=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const lastRouteKey="route-cash-last-route";
const activeUserKey="route-cash-active-user";
const routeId=query.get("route")||localStorage.getItem(lastRouteKey);
const api="/api/admin/rutas/cobros";
const money=new Intl.NumberFormat("es-DO",{style:"currency",currency:"DOP"});
const format=cents=>money.format(cents/100);
const form=byId("unlock");
const workspace=byId("workspace");
const status=message=>{byId("status").textContent=message;};
const debtList=byId("debts");
const receiptList=byId("receipts");
let db,record,key,vaultId,version,data,busy=false,legacyRecord,currentPage=1,retry;

async function json(url,options){
  const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(6000),...options});
  if(response.status===401||response.status===403){
    const error=new Error("Inicia sesión con un usuario autorizado para consultar esta ruta.");
    error.accessDenied=true;
    throw error;
  }
  const result=await response.json();
  if(!response.ok){
    const error=new Error(result.error??"No se pudo contactar el sistema.");
    error.transient=response.status>=500;
    throw error;
  }
  return result;
}

function message(error,fallback){
  return error instanceof Error&&!["TypeError","TimeoutError","AbortError"].includes(error.name)?error.message:fallback;
}

function element(tag,text,className){
  const node=document.createElement(tag);
  node.textContent=text;
  if(className)node.className=className;
  return node;
}

function pendingFor(id){
  return data.receipts.filter(receipt=>receipt.saleId===id&&receipt.status==="QUEUED").reduce((sum,receipt)=>sum+receipt.cents,0);
}

function connection(){
  byId("connection").textContent=navigator.onLine?"Conexión disponible":"Sin conexión · los cobros se guardan en este dispositivo";
}

function render(){
  connection();
  if(!data)return;
  byId("route").textContent=data.route.name;
  byId("snapshot").textContent="Deudas actualizadas el "+new Date(data.savedAt).toLocaleString("es-DO");
  byId("sync").disabled=busy||!navigator.onLine;
  const query=byId("search").value.trim().toLowerCase();
  const customerId=new URLSearchParams(location.search).get("customer");
  const matching=data.debts.filter(debt=>(!customerId||debt.customerId===customerId)&&
    `${debt.customerName} #${debt.number}`.toLowerCase().includes(query)&&debt.balance>pendingFor(debt.id));
  const pageCount=Math.max(1,Math.ceil(matching.length/20));
  currentPage=Math.min(currentPage,pageCount);
  byId("total").textContent=`Saldo pendiente ${format(matching.reduce((sum,debt)=>sum+debt.balance-pendingFor(debt.id),0))} · ${matching.length} facturas`;
  byId("pages").hidden=pageCount===1;
  byId("page-number").textContent=`Página ${currentPage} de ${pageCount}`;
  byId("previous").disabled=currentPage<=1;
  byId("next").disabled=currentPage>=pageCount;
  debtList.replaceChildren();
  for(const debt of matching.slice((currentPage-1)*20,currentPage*20)){
    const balance=debt.balance-pendingFor(debt.id);
    const item=element("li","");
    item.append(element("strong",`Ruta #${debt.number} · ${debt.customerName}`),element("p",`Pendiente ${format(balance)} · vence ${debt.dueDate}`));
    const group=document.createElement("details");
    const summary=element("summary","Registrar efectivo recibido");
    const payment=document.createElement("form");
    const label=element("label","Importe recibido");
    const input=document.createElement("input");
    input.type="text";
    input.inputMode="decimal";
    input.autocomplete="off";
    input.required=true;
    label.append(input);
    const submit=element("button","Guardar cobro");
    submit.disabled=busy;
    payment.append(label,submit);
    payment.addEventListener("submit",event=>{
      event.preventDefault();
      void recordCash(debt,input.value);
    });
    group.append(summary,payment);
    item.append(group);
    debtList.append(item);
  }
  if(!debtList.children.length)debtList.append(element("li","No hay deudas para esta búsqueda en la copia guardada."));
  receiptList.replaceChildren();
  const labels={QUEUED:"Pendiente de sincronizar",APPLIED:"Aplicado",REVIEW:"En revisión"};
  for(const receipt of [...data.receipts].reverse()){
    const item=element("li","");
    item.append(
      element("strong",`${format(receipt.cents)} · Factura #${receipt.number}`),
      element("p",`${labels[receipt.status]} · Ref. ${receipt.id}`,receipt.status==="REVIEW"?"review":undefined),
    );
    if(receipt.reason)item.append(element("p",receipt.reason,"review"));
    receiptList.append(item);
  }
  if(!receiptList.children.length)receiptList.append(element("li","Todavía no hay cobros en este dispositivo."));
}

async function persist(next){
  version=await saveVault(db,vaultId,key,version,next);
  data=next;
}

async function recordCash(debt,value){
  if(busy)return;
  const text=value.trim();
  if(!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(text)){status("Escribe el importe con hasta dos decimales.");return;}
  const [whole,decimals=""]=text.replace(",",".").split(".");
  const cents=Number(whole)*100+Number(decimals.padEnd(2,"0"));
  if(cents<1||cents>debt.balance-pendingFor(debt.id)){status("El importe debe ser positivo y no superar el saldo guardado.");return;}
  busy=true;
  try{
    const receipt={
      id:crypto.randomUUID(),saleId:debt.id,routeId,operatorId:data.operatorId,number:debt.number,
      cents,receivedAt:new Date().toISOString(),status:"QUEUED",
    };
    await persist({...data,receipts:[...data.receipts,receipt]});
    status(`Cobro de ${format(cents)} guardado. Ref. ${receipt.id}.`);
  }catch(error){status(message(error,"No se pudo guardar el cobro en este dispositivo."));}
  finally{busy=false;render();}
  if(navigator.onLine&&data.receipts.some(receipt=>receipt.status==="QUEUED"))void sync();
}

async function sync(){
  if(!data||busy||!navigator.onLine)return;
  clearTimeout(retry);
  busy=true;
  byId("sync").disabled=true;
  status("Sincronizando…");
  try{
    await sendQueued(data,persist);
    const snapshot=await download();
    if(snapshot.operatorId!==data.operatorId)throw new Error("Inicia sesión con el usuario que preparó esta ruta.");
    await persist({...snapshot,receipts:data.receipts});
    const otherPending=await syncOtherRoutes(snapshot.operatorId);
    status(otherPending?"Saldos actualizados. Hay cobros de otra ruta pendientes de sincronizar.":
      data.receipts.some(receipt=>receipt.status==="REVIEW")?"Sincronizado. Hay cobros en revisión.":"Cobros sincronizados y saldos actualizados.");
  }catch(error){
    if(error.accessDenied)hideSnapshot();
    else if(data&&(error.transient||["TypeError","TimeoutError","AbortError"].includes(error.name))){
      retry=setTimeout(()=>void sync(),10000);
    }
    status(message(error,"No se pudo sincronizar. Los cobros siguen guardados en este dispositivo."));
  }
  finally{busy=false;render();}
}

async function sendQueued(snapshot,save){
  let current=snapshot;
  for(const receipt of snapshot.receipts.filter(item=>item.status==="QUEUED")){
    const result=await json(api,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(receipt)});
    current={...current,
      debts:current.debts.map(debt=>debt.id===receipt.saleId?{...debt,balance:result.balance}:debt),
      receipts:current.receipts.map(item=>item.id===receipt.id?{...item,status:result.status,reason:result.reason}:item),
    };
    await save(current);
  }
}

async function syncOtherRoutes(operatorId){
  let pending=false;
  const ids=(await listVaultIds(db)).filter(id=>typeof id==="string"&&id!==vaultId&&id.startsWith(operatorId+":"));
  for(const id of ids){
    try{
      const other=await readVault(db,id);
      const saved=await unlockVault(other,other.deviceKey,id);
      let currentVersion=other.version;
      await sendQueued(saved,async next=>{
        currentVersion=await saveVault(db,id,other.deviceKey,currentVersion,next);
      });
    }catch{pending=true;}
  }
  return pending;
}

function download(){
  return json(`${api}?route=${encodeURIComponent(routeId)}`);
}

function hideSnapshot(){
  localStorage.removeItem(activeUserKey);
  data=undefined;
  key=undefined;
  workspace.hidden=true;
  debtList.replaceChildren();
  receiptList.replaceChildren();
}

async function openFor(operatorId,snapshot){
  vaultId=`${operatorId}:${routeId}`;
  record=await readVault(db,vaultId);
  if(record){
    key=record.deviceKey;
    version=record.version;
    data=await unlockVault(record,key,vaultId);
  }else if(snapshot){
    legacyRecord=await readVault(db,routeId);
    if(legacyRecord){
      if(query.get("background")!=="1")form.hidden=false;
      return;
    }
    key=await deviceVaultKey();
    version=0;
    await persist({...snapshot,receipts:[]});
  }else{
    status("Abre Deudas con conexión para guardar esta ruta en el dispositivo.");
    return;
  }
  workspace.hidden=false;
  render();
  if(snapshot){
    if(data.receipts.some(receipt=>receipt.status==="QUEUED")){await sync();return;}
    await persist({...snapshot,receipts:data.receipts});
    render();
    const otherPending=await syncOtherRoutes(snapshot.operatorId);
    status(otherPending?"Deudas actualizadas. Hay cobros de otra ruta pendientes de sincronizar.":
      "Deudas actualizadas. Los cobros están disponibles sin conexión en este dispositivo.");
  }else status("Mostrando los últimos saldos guardados. Los cobros se enviarán al reconectar.");
}

async function start(){
  if(!routeId||!window.isSecureContext||!navigator.serviceWorker||!window.indexedDB){
    status("Abre esta pantalla desde Deudas de una ruta usando un navegador con HTTPS.");
    return;
  }
  byId("back").hidden=query.get("embedded")==="1";
  byId("back").href="/admin/rutas/deudas?"+new URLSearchParams({route:routeId});
  db=await openVault();
  if(navigator.onLine){
    const legacy=await navigator.serviceWorker.getRegistration("/ruta-cobros/");
    if(legacy?.scope.endsWith("/ruta-cobros/"))await legacy.unregister();
    await navigator.serviceWorker.register("/route-cash-sw.js");
    await navigator.serviceWorker.ready;
  }
  connection();
  if(navigator.onLine){
    let snapshot;
    try{snapshot=await download();}
    catch(error){
      if(error.accessDenied){hideSnapshot();status(error.message);return;}
    }
    if(snapshot){
      localStorage.setItem(activeUserKey,snapshot.operatorId);
      localStorage.setItem(lastRouteKey,routeId);
      await openFor(snapshot.operatorId,snapshot);
      return;
    }
  }
  const operatorId=localStorage.getItem(activeUserKey);
  if(operatorId)await openFor(operatorId);
  else status("Inicia sesión con conexión y abre Deudas para guardar la ruta en este dispositivo.");
}

form.addEventListener("submit",async event=>{
  event.preventDefault();
  const submit=byId("unlock-button");
  submit.disabled=true;
  const password=byId("password").value;
  try{
    const snapshot=await download();
    const oldKey=await vaultKey(password,legacyRecord.salt);
    let restored;
    try{restored=await unlockVault(legacyRecord,oldKey,routeId);}catch{throw new Error("La clave anterior no coincide.");}
    if(restored.operatorId!==snapshot.operatorId)throw new Error("Usa la cuenta que guardó esos cobros.");
    key=await deviceVaultKey();
    version=0;
    await persist(restored);
    byId("password").value="";
    workspace.hidden=false;
    form.hidden=true;
    status("Copia recuperada. La ruta se actualizará automáticamente.");
    render();
    if(data.receipts.some(receipt=>receipt.status==="QUEUED"))void sync();
  }catch(error){status(message(error,"Conéctate para descargar la ruta por primera vez."));}
  finally{submit.disabled=false;}
});

byId("search").addEventListener("input",()=>{currentPage=1;render();});
byId("previous").addEventListener("click",()=>{currentPage--;render();});
byId("next").addEventListener("click",()=>{currentPage++;render();});
byId("sync").addEventListener("click",()=>void sync());
window.addEventListener("online",()=>{render();if(data)void sync();else if(!busy)void start().catch(error=>status(error.message));});
window.addEventListener("offline",render);
window.addEventListener("storage",event=>{
  if(event.key===activeUserKey&&(!event.newValue||data?.operatorId!==event.newValue)){
    data=undefined;
    key=undefined;
    workspace.hidden=true;
    debtList.replaceChildren();
    receiptList.replaceChildren();
  }
});
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState==="visible"&&data&&navigator.onLine)void sync();
});
setInterval(()=>{if(document.visibilityState==="visible"&&data&&navigator.onLine)void sync();},60000);
if(window.parent!==window){
  new ResizeObserver(()=>window.parent.postMessage({type:"route-cash-height",height:document.querySelector("main").offsetHeight+4},location.origin))
    .observe(document.querySelector("main"));
}
void start().catch(error=>status(message(error,"No se pudo preparar el almacenamiento sin conexión.")));
