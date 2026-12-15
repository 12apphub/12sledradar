// 12 SledRadar – service worker: офлайн обвивка + фонова проверка за сняг (Android Chrome, periodic sync).
const SHELL='sr-shell-v42';
const TILES='sr-tiles-v1',TILE_HOSTS=/(^|\.)(tile\.opentopomap\.org|basemaps\.cartocdn\.com|server\.arcgisonline\.com)$/,TILE_MAX=3000;
let tileN=0;
async function trimTiles(){const c=await caches.open(TILES);const ks=await c.keys();for(let i=0;i<ks.length-TILE_MAX;i++)await c.delete(ks[i])}
const FILES=['./','index.html','lib/pmtiles.js','lib/protomaps-leaflet.js','lib/maplibre-gl.js','lib/maplibre-gl.css','lib/leaflet-maplibre-gl.js','lib/maplibre-contour.js','manifest.json','icon-192.png','icon-512.png','apple-touch-icon.png','favicon-32.png'];

self.addEventListener('install',e=>{e.waitUntil(caches.open(SHELL).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('sr-shell')&&k!==SHELL).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});

// Собствените файлове: първо мрежата, при липса – кеша. Чуждите (карти, времето) минават директно.
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  // Плочките на картата, които човек е разглеждал, се пазят, за да работят без интернет (най-много TILE_MAX).
  if(e.request.method==='GET'&&TILE_HOSTS.test(u.hostname)){e.respondWith(caches.open(TILES).then(c=>c.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{if(r.ok||r.type==='opaque'){c.put(e.request,r.clone());if(++tileN%200===0)trimTiles()}return r}))));return}
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const cp=r.clone();caches.open(SHELL).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('index.html'))));
});

async function snowCheck(){
  const c=await caches.open('sr-settings');const r=await c.match('settings.json');if(!r)return;
  const {A,spots,lang,app}=await r.json();if(!spots||!spots.length)return;
  const q=new URLSearchParams({latitude:spots.map(s=>s.lat).join(','),longitude:spots.map(s=>s.lon).join(','),elevation:spots.map(s=>s.el).join(','),
    daily:'snowfall_sum,wind_gusts_10m_max,temperature_2m_max',forecast_days:'3',timezone:'auto'});
  const res=await fetch('https://api.open-meteo.com/v1/forecast?'+q);if(!res.ok)return;
  let js=await res.json();if(!Array.isArray(js))js=[js];
  const hits=[];
  const txt=lang==='bg'?(n=>n+' см нов сняг до 3 дни'):(n=>n+' cm of new snow within 3 days');
  js.forEach((d,k)=>{const snow=(d.daily.snowfall_sum||[]).reduce((s,v)=>s+(v||0),0);if(snow>=A.snow)hits.push(spots[k].n.split(' – ')[0]+': '+txt(Math.round(snow)))});
  if(hits.length)await self.registration.showNotification(app||'12 SledRadar',{body:hits.slice(0,4).join('\n'),icon:'icon-192.png',tag:'snow'});
}
self.addEventListener('periodicsync',e=>{if(e.tag==='snow-check')e.waitUntil(snowCheck())});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(ws=>ws.length?ws[0].focus():self.clients.openWindow('./#alerts')))});
