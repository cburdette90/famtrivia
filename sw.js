const C="famtrivia-v11";
const FILES=["./","index.html","manifest.webmanifest","party.js","lib/peerjs.min.js","lib/qrcode.js","favicon.svg","icon-192.png","icon-512.png","bank/password.js","bank/pics.js","bank/christmas.js","bank/wv.js","bank/movies.js","bank/country.js","bank/adult.js","bank/map.js","bank/states.js","bank/math.js","bank/science.js","bank/tv.js","bank/slogans.js","bank/sayings.js"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting();});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim();});
// network first so updates show up right away; fall back to cache offline
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET") return;
  e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
