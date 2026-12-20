const encoder=new TextEncoder();
const decoder=new TextDecoder();

export function openVault(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("route-cash-vault",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("routes");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}

export function readVault(db,id){
  return new Promise((resolve,reject)=>{
    const request=db.transaction("routes").objectStore("routes").get(id);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}

export function listVaultIds(db){
  return new Promise((resolve,reject)=>{
    const request=db.transaction("routes").objectStore("routes").getAllKeys();
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}

export async function vaultKey(password,salt){
  const secret=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},secret,
    {name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}

export async function unlockVault(record,key,id){
  const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:record.iv,additionalData:encoder.encode(id)},key,record.encrypted);
  return JSON.parse(decoder.decode(bytes));
}

export function deviceVaultKey(){
  return crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}

export async function saveVault(db,id,key,previousVersion,value){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:encoder.encode(id)},key,encoder.encode(JSON.stringify(value)));
  const version=previousVersion+1;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("routes","readwrite");
    const store=tx.objectStore("routes");
    const current=store.get(id);
    let stale=false;
    current.onsuccess=()=>{
      if((current.result?.version??0)!==previousVersion){stale=true;tx.abort();return;}
      store.put({deviceKey:key,iv,encrypted,version},id);
    };
    tx.oncomplete=()=>resolve(version);
    tx.onabort=()=>reject(stale?new Error("La ruta se actualizó en otra pestaña. Recarga y abre de nuevo la copia guardada."):tx.error);
    tx.onerror=()=>reject(tx.error);
  });
}
