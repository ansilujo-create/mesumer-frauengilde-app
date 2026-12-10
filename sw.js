const CACHE="mesumer-frauengilde-v11";
const CORE=["./","./index.html","./styles.css","./app.js","./member.js","./mitgliedsantrag-original.pdf","./manifest.webmanifest","./install.html","./assets/logo.webp","./assets/icon-192.png","./assets/icon-512.png","./assets/apple-touch-icon.png"];
self.addEventListener("install", event => event.waitUntil((async()=>{const cache=await caches.open(CACHE); await cache.addAll(CORE); await self.skipWaiting();})()));
self.addEventListener("activate", event => event.waitUntil((async()=>{const keys=await caches.keys(); await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))); await self.clients.claim();})()));
self.addEventListener("fetch", event => {
  if(event.request.method!=="GET") return;
  const url=new URL(event.request.url);
  if(url.origin!==location.origin) return;
  if(event.request.mode==="navigate" || /\.(?:js|css)$/.test(url.pathname)){
    event.respondWith(fetch(event.request).then(response=>{const copy=response.clone(); caches.open(CACHE).then(cache=>cache.put(event.request,copy)); return response;}).catch(()=>caches.match(event.request)));
  } else {
    event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
  }
});
