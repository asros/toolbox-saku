const V='toolbox-v15';
const CORE=['./','./index.html','./manifest.webmanifest',
  './assets/css/base.css','./assets/css/status-card.css','./assets/css/journal.css','./assets/css/news.css',
  './assets/js/core.js','./assets/js/status-card.js','./assets/js/journal.js','./assets/js/drive-sync.js','./assets/js/ai.js','./assets/js/news.js','./assets/data/books.json','./assets/data/lessons.json','./assets/js/app.js',
  './assets/icons/favicon.png','./assets/icons/icon-192.png','./assets/icons/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET')return;
  // own files: network first so updates arrive, cache as fallback (offline)
  if(u.origin===location.origin){
    /* always ask the server first (skip the browser cache) so files never mix versions */
    const req=e.request.mode==='navigate'?e.request:new Request(e.request.url,{cache:'no-cache',credentials:'same-origin'});
    e.respondWith(fetch(req).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));
    return;
  }
  // Google Fonts: cache first, so fonts work offline after first use
  if(/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){
    e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(n=>{const c=n.clone();caches.open(V).then(x=>x.put(e.request,c));return n})));
  }
});
