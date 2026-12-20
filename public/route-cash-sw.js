const CACHE="ruta-cobros-ui-v2";
const SHELL="/ruta-cobros/index.html";
const ASSETS=[SHELL,"/ruta-cobros/app.js","/ruta-cobros/vault.js","/ruta-cobros/app.css"];

self.addEventListener("install",event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()));
});

self.addEventListener("activate",event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("ruta-cobros-ui-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin)return;
  if(ASSETS.includes(url.pathname)){
    event.respondWith(caches.open(CACHE).then(async cache=>await cache.match(url.pathname)??fetch(event.request)));
  }else if(event.request.mode==="navigate"&&["/admin/rutas","/admin/rutas/deudas"].includes(url.pathname)){
    event.respondWith((async()=>{
      try{
        const response=await fetch(event.request,{signal:AbortSignal.timeout(4000)});
        if(response.status<500)return response;
      }catch{}
      return (await caches.match(SHELL,{cacheName:CACHE}))??Response.error();
    })());
  }
});
