/* NEVISTA statik vitrin önbelleği. Yönetim ekranı ve müşteri kişisel verileri önbelleğe alınmaz. */
const CACHE="nevista-public-v11";
const PRECACHE=["./","./index.html","./booking.html","./style.css","./config.js","./site.js","./booking-v2.js","./customer-favorites.js","./customer-service-plan.js","./customer-service-plan-ui.js","./advisor.js","./passport.html","./passport.js","./archive.html","./archive.js","./manifest.json","./icons/icon.svg"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(PRECACHE)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
const r=e.request,u=new URL(r.url);if(r.method!=="GET"||u.origin!==self.location.origin||u.pathname.endsWith("/admin.html")||u.pathname.endsWith("/app.js")||r.mode==="no-cors")return;
e.respondWith(fetch(r).then(resp=>{if(resp.ok&&["document","style","script","image"].includes(r.destination)){const copy=resp.clone();caches.open(CACHE).then(c=>c.put(r,copy)).catch(()=>{});}return resp;}).catch(()=>caches.match(r).then(c=>c||(r.mode==="navigate"?caches.match("./index.html"):Response.error()))));
});