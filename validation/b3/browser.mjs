// Browser check of the Beta 3 organization flow against a static LAB build (out/ with PAGES_BASE_PATH=/3t-labs).
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve('out'),base='/3t-labs';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.ttf':'font/ttf','.woff2':'font/woff2','.webp':'image/webp','.ico':'image/x-icon'};
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(!p.startsWith(base)){r.writeHead(404).end();return;}p=p.slice(base.length)||'/';if(p.endsWith('/'))p+='index.html';
 const f=path.join(root,p);if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404).end();return;}r.writeHead(200,{'content-type':types[path.extname(f)]??'application/octet-stream'}).end(fs.readFileSync(f));});
await new Promise(r=>server.listen(0,r));const url=`http://localhost:${server.address().port}${base}/`;
const browser=await chromium.launch();const log=[];
async function run(label,viewport){
 const ctx=await browser.newContext({viewport,serviceWorkers:'block'}),page=await ctx.newPage(),errors=[];
 page.on('console',m=>{if(m.type()==='error'&&!/accounts\.google|ERR_(TUNNEL|PROXY|CONNECTION)|Failed to load resource/.test(m.text()))errors.push(m.text());});page.on('pageerror',e=>errors.push(String(e)));
 const overflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),`${label}: horizontal overflow`);
 await page.goto(url);await page.getByRole('heading',{name:'Conferência e país'}).waitFor();
 assert.match(await page.locator('.lab-banner').innerText(),/TTT LAB/);assert.match(await page.title(),/^TTT LAB/);
 assert.equal(await page.getByRole('radio',{name:/North/}).count(),1);await overflow();
 await page.getByRole('radio',{name:/North/}).click();assert.equal(await page.locator('.b3-countries [role=radio]').count(),23);
 await page.getByRole('radio',{name:/South/}).click();assert.equal(await page.locator('.b3-countries [role=radio]').count(),12);
 assert.ok(await page.getByRole('button',{name:'Continuar'}).isDisabled());
 await page.getByRole('radio',{name:/Brasil/}).click();await page.getByRole('button',{name:'Continuar'}).click();
 await page.getByRole('heading',{name:'Nome e TAG'}).waitFor();
 await page.getByRole('textbox',{name:'Nome da organização'}).fill('nightfall');await page.getByRole('textbox',{name:'TAG'}).fill('ntf');
 assert.match(await page.locator('#name-msg').innerText(),/já pertence/);assert.match(await page.locator('#tag-msg').innerText(),/já pertence/);assert.ok(await page.getByRole('button',{name:'Continuar'}).isDisabled());
 await page.getByRole('textbox',{name:'Nome da organização'}).fill('ab');assert.match(await page.locator('#name-msg').innerText(),/pelo menos 3/);
 await page.getByRole('textbox',{name:'TAG'}).fill('b-lx!');assert.equal(await page.getByRole('textbox',{name:'TAG'}).inputValue(),'BLX');
 await page.getByRole('textbox',{name:'Nome da organização'}).fill('Black Lynx');await page.getByRole('button',{name:'Continuar'}).click();
 await page.getByRole('heading',{name:'Emblem Studio'}).waitFor();await overflow();
 await page.getByRole('radio',{name:/Hexágono/}).click();await page.getByRole('radio',{name:/Coroa/}).click();
 await page.getByRole('button',{name:'Cor primária #b9344b'}).click();await page.getByRole('button',{name:'Cor secundária #d8dee9'}).click();
 const stage=page.locator('.b3-stage svg path').first();assert.equal(await stage.getAttribute('fill'),'#b9344b');
 await page.waitForTimeout(300);
 await page.reload();await page.getByRole('heading',{name:'Emblem Studio'}).waitFor();// draft recovery
 assert.equal(await page.locator('.b3-stage svg path').first().getAttribute('fill'),'#b9344b');assert.equal(await page.getByRole('radio',{name:/Hexágono/}).getAttribute('aria-checked'),'true');
 await page.getByRole('button',{name:'Restaurar padrão'}).click();assert.equal(await page.locator('.b3-stage svg path').first().getAttribute('fill'),'#7856cf');
 await page.getByRole('radio',{name:/Lobo/}).click();await page.getByRole('button',{name:'Continuar'}).click();
 await page.getByRole('heading',{name:'Revisão'}).waitFor();await overflow();
 await page.getByRole('button',{name:'Confirmar organização'}).click();await page.getByRole('heading',{name:/Black Lynx/}).waitFor();
 assert.match(await page.locator('.b3-command').innerText(),/South[\s\S]*Brasil[\s\S]*Tier 3[\s\S]*S-T3-01/);await overflow();
 await page.reload();await page.getByRole('heading',{name:/Black Lynx/}).waitFor();// persistence
 const dbs=(await page.evaluate(()=>indexedDB.databases())).map(d=>d.name);assert.deepEqual(dbs,['ttt-p00.ttt-beta3']);
 const caches=await page.evaluate(async()=>({c:(await caches.keys()).length,sw:(await navigator.serviceWorker.getRegistrations()).length,ck:document.cookie}));assert.deepEqual(caches,{c:0,sw:0,ck:''});
 await page.getByRole('button',{name:'Apagar carreira e recomeçar'}).click();await page.getByRole('button',{name:'Sim, apagar'}).click();await page.getByRole('heading',{name:'Conferência e país'}).waitFor();
 // old-schema save → informed reset
 await page.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('ttt-p00.ttt-beta3',1);r.onsuccess=()=>{const t=r.result.transaction('save','readwrite');t.objectStore('save').put({revision:3,text:'{"format":"esports-manager-beta","schema":6}'},'active');t.oncomplete=()=>{r.result.close();res();};t.onerror=()=>rej(t.error);};}));
 await page.reload();await page.locator('.b3-note').waitFor();assert.match(await page.locator('.b3-note').innerText(),/reiniciado/);await page.getByRole('heading',{name:'Conferência e país'}).waitFor();
 await page.screenshot({path:`validation/b3/${label}.png`});
 assert.deepEqual(errors,[],`${label}: console errors`);await ctx.close();log.push(`${label} ok`);
}
try{await run('mobile-390',{width:390,height:844});await run('desktop-1366',{width:1366,height:768});console.log(log.join('\n'),'\nBrowser',browser.version());}
finally{await browser.close();server.close();}
