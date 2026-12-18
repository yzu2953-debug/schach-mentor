// Download a complete release before switching. Never clear another app's data.
const prefix='mentor-training-standalone-'+self.registration.scope+'-';
const version=prefix+'1';
const assets=['./','./index.html','./manifest.webmanifest','./apple-touch-icon.png',
  './icon-192.png','./icon-512.png','./icon-mask.png','./presets.js','./trainer.js',
  './trainer.css','./puzzles.json','./board.js','./practice.js','./rating.js',
  './lines.js','./chess.js','./chess.LICENSE.txt','./games.js'];
const urls=assets.map(path=>new URL(path,self.registration.scope).href);
const files=new Set(urls);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(version);
    await cache.addAll(urls.map(url=>new Request(url,{cache:'reload',redirect:'error'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(k=>k!==version&&k.startsWith(prefix)).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('message',event=>{
  if(event.data!=='offline-status'||!event.ports[0])return;
  event.waitUntil((async()=>{
    const cached=new Set((await (await caches.open(version)).keys()).map(r=>r.url));
    event.ports[0].postMessage(urls.every(url=>cached.has(url)));
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request,u=new URL(req.url);
  u.search='';u.hash='';
  if(req.method!=='GET'||!files.has(u.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(version);
    return await cache.match(u.href,{ignoreVary:true})||fetch(req);
  })());
});
