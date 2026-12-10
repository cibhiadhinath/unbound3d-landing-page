const {chromium,devices}=require('playwright');
(async()=>{const [CH,S,tag]=process.argv.slice(2);const b=await chromium.launch({executablePath:CH});
const sizes={phone:{...devices['iPhone 13'],viewport:{width:390,height:700}},laptop:{viewport:{width:1280,height:600}}};
for(const [n,c] of Object.entries(sizes)){const p=await (await b.newContext(c)).newPage();
await p.goto('http://localhost:4173/',{waitUntil:'networkidle'});
const ids=await p.$$eval('main > section',s=>s.map(x=>x.id));
let k=0;
for(const id of ids){const pin=await p.$eval('#'+id,e=>e.classList.contains('nx-pin'));
 for(const f of (pin?[0.1,0.6]:[0])){await p.evaluate(([id,f])=>{const s=document.getElementById(id);scrollTo(0,s.offsetTop+f*Math.max(0,s.offsetHeight-innerHeight))},[id,f]);await p.waitForTimeout(700);await p.screenshot({path:`${S}/bl/${tag}-${n}-${String(k++).padStart(2,'0')}-${id}.png`});}
 // seam: half previous / half this
 await p.evaluate(id=>{const s=document.getElementById(id);scrollTo(0,s.offsetTop-innerHeight/2)},id);await p.waitForTimeout(500);await p.screenshot({path:`${S}/bl/${tag}-${n}-${String(k++).padStart(2,'0')}-seam-${id}.png`});
}}
await b.close()})()
