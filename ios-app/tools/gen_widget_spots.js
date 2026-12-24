const {chromium}=require('/opt/node-tools/node_modules/playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});const p=await b.newPage();
await p.route(/^(?!http:\/\/localhost)/,r=>r.abort());
await p.goto('http://localhost:8765/index.html');await p.waitForTimeout(1500);
const r=await p.evaluate(()=>{const EN=window.SPOTS_EN||{};return window.SPOTS.map(s=>({id:s.id,en:(EN[s.id]&&EN[s.id].n)||s.n,bg:s.n,lat:s.lat,lon:s.lon,c:s.c||'',r:s.r||'eu',...((window.CAMIMG||{})[s.id]?{cam:window.CAMIMG[s.id].u,ckm:window.CAMIMG[s.id].km}:{})}))});
fs.writeFileSync(process.argv[2],JSON.stringify(r));console.log(r.length,r.slice(0,2),r.filter(x=>/[а-я]/i.test(x.en)).length);await b.close()})();
