import { chromium } from 'playwright';
import fs from 'fs';
const P=[
 ['revelstoke','51.03,-118.12',11.6,68,40,'metric'],
 ['togwotee','43.76,-110.07',12,65,-30,'imperial'],
 ['westyellowstone','44.66,-111.1',10.5,55,0,'imperial'],
 ['vermont-trails','44.81,-71.88',13,0,0,'imperial'],
 ['vermont-3d','44.81,-71.88',12.5,60,20,'imperial'],
];
fs.mkdirSync('preview/out',{recursive:true});
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ctx=await b.newContext({viewport:{width:430,height:860},deviceScaleFactor:2});
const pg=await ctx.newPage();
pg.on('console',m=>console.log('console',m.text()));
for(const [n,c,z,p,be,u] of P){
  await pg.goto(`http://localhost:8765/preview/free3d.html?c=${c}&z=${z}&p=${p}&b=${be}&u=${u}`);
  try{await pg.waitForFunction(()=>window.READY,null,{timeout:90000})}catch(e){console.log('timeout',n)}
  await pg.waitForTimeout(4000);
  try{await pg.screenshot({path:`preview/out/A-${n}.png`,timeout:120000})}catch(e){console.log('shot fail',n,e.message)}
}
// MapTiler Outdoor – their public map viewer (desktop size, the phone view hides the map)
await pg.setViewportSize({width:1440,height:900});
const M=[
 ['revelstoke','11.6/51.03/-118.12/40/68'],
 ['togwotee','12/43.76/-110.07/-30/65'],
 ['westyellowstone','10.5/44.66/-111.1/0/55'],
 ['vermont-trails','13/44.81/-71.88'],
 ['winter','12/51.03/-118.12'],
];
for(const [n,pos] of M){
  const style=n==='winter'?'winter':'outdoor';
  const url=`https://www.maptiler.com/maps/#style=${style}&lang=auto&mode=${pos.split('/').length>3?'3d':'2d'}&position=${pos}`;
  await pg.goto(url);await pg.waitForTimeout(15000);
  for(const t of ['Accept all','Accept','Allow all','Reject all','Decline']){const x=pg.getByRole('button',{name:t});if(await x.count()){await x.first().click().catch(()=>{});break}}
  await pg.waitForTimeout(6000);
  try{await pg.screenshot({path:`preview/out/B-${n}.png`,timeout:120000})}catch(e){console.log('shot fail',n,e.message)}
}
await b.close();
