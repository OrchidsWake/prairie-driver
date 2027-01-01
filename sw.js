/* Keeps the app working with weak or no signal. Map tiles you've already seen are kept too. */
const V="pd-v34",SHELL=["./","index.html","config.js","cloud.js","runs.js","nav.js","tts.js","manifest.webmanifest","icon-192.png","icon-512.png","https://unpkg.com/leaflet@1.9.4/dist/leaflet.css","https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(x=>new Request(x,{cache:"reload"})))).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V&&x!=="pd-tiles"&&x!=="pd-tts2"&&x!=="transformers-cache"&&x!=="kokoro-voices").map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET")return;
  if(/router\.project-osrm\.org|nominatim\.openstreetmap\.org/.test(u.host))return; // always live
  if(u.origin===location.origin&&/\/tts2\//.test(u.pathname)){e.respondWith(caches.open("pd-tts2").then(async c=>{const hit=await c.match(e.request);if(hit)return hit;const r=await fetch(e.request);if(r.ok)c.put(e.request,r.clone());return r}));return}
  if(/huggingface\.co|hf\.co/.test(u.host))return; // voice pack: the app keeps its own copy
  if(u.host==="tile.openstreetmap.org"){e.respondWith(caches.open("pd-tiles").then(async c=>{const hit=await c.match(e.request);const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>hit);return hit||net}));return}
  e.respondWith(fetch(e.request,u.origin===location.origin?{cache:"no-cache"}:{}).then(r=>{if(r.ok&&(u.origin===location.origin||u.host==="unpkg.com")){const cl=r.clone();caches.open(V).then(c=>c.put(e.request,cl))}return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match("index.html"))))});
