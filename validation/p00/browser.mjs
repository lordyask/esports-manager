// Local fixed origins and a fresh Playwright context. A and B are generated in this run.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {enrollEconomy} from '../../scripts/enroll-browser.mjs';
const {chromium}=await import(process.env.NEXUS_PLAYWRIGHT??'playwright');
const browser=await chromium.launch({executablePath:process.env.NEXUS_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
const stable='esports-manager-beta-1.1',exp='ttt-p00.'+stable;
const context=await browser.newContext(),home=p=>p.getByRole('heading',{name:'Central de comando',exact:true});
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');

async function inspect(p,name){
 return p.evaluate(async name=>{
  if(!(await indexedDB.databases()).some(x=>x.name===name))return null;
  const req=indexedDB.open(name),db=await new Promise((ok,no)=>{req.onsuccess=()=>ok(req.result);req.onerror=no});
  try{
   const stores={};for(const n of db.objectStoreNames){
    const s=db.transaction(n).objectStore(n),keys=s.getAllKeys(),vals=s.getAll();
    await new Promise((ok,no)=>{s.transaction.oncomplete=ok;s.transaction.onabort=no;});
    stores[n]=Object.fromEntries(keys.result.map((k,i)=>[k,vals.result[i]]));
   }
   return {version:db.version,stores};
  }finally{db.close();}
 },name);
}
async function roundTrip(p,prefix,foreign){
 const name=prefix+stable;
 const download=p.waitForEvent('download');await p.getByRole('button',{name:'Exportar progresso',exact:true}).click();
 const file=await download,raw=await readFile(await file.path(),'utf8');
 assert.ok(file.suggestedFilename().startsWith(prefix+'nexus-beta-'));
 const original=JSON.parse(raw),save=prefix?original.payload:original;
 const upload=text=>p.locator('input[type=file]').setInputFiles({name:'qa.json',mimeType:'application/json',buffer:Buffer.from(text)});
 for(const bad of ['{',JSON.stringify(prefix?{...original,payload:{...save,schema:999}}:{...save,schema:999}),foreign].filter(Boolean)){
  const before=await inspect(p,name);
  await upload(bad);await p.getByRole('alert').filter({hasText:'Precisamos da sua atenção'}).waitFor();
  assert.deepEqual(await inspect(p,name),before);
  await p.reload();await home(p).waitFor();
 }
 const before=await inspect(p,name);
 p.once('dialog',d=>d.accept());await upload(raw);
 await p.getByText('Salvamento importado.',{exact:true}).waitFor();
 const after=await inspect(p,name);
 assert.equal(after.stores.workspace.active.revision,before.stores.workspace.active.revision+1);
 assert.deepEqual(JSON.parse(after.stores.workspace.active.text),save);
 await p.reload();await home(p).waitFor();
 return raw;
}
try{
 const a=await context.newPage(),b=await context.newPage();
 await a.goto('http://127.0.0.1:8731/esports-manager/');await enrollEconomy(a);
 const rawA=await roundTrip(a,'');
 const A=await inspect(a,stable);
 // Plant a stable sentinel plus an untouched version-1 legacy writer at B's origin.
 // Open a neutral page there before executing the experimental bundle.
 await b.goto('http://127.0.0.1:8732/esports-manager/manifest.webmanifest');
 await b.evaluate(async({stable,A})=>{
  for(const name of [stable,'esports-manager-beta']){
   const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('workspace');
   const db=await new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=no});
   const tx=db.transaction('workspace','readwrite');tx.objectStore('workspace').put(A.stores.workspace.active,'active');
   await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=no});db.close();
  }
  localStorage.setItem('nexus.ui.motion','system');
 },{stable,A});
 const guard=await inspect(b,stable),legacy=await inspect(b,'esports-manager-beta');
 await b.setViewportSize({width:390,height:844});await b.goto('http://127.0.0.1:8732/esports-manager/');
 await enrollEconomy(b);
 await b.getByRole('button',{name:'Abrir preferências'}).click();await b.getByLabel('Sempre reduzir movimentos').check();
 await b.getByRole('button',{name:'Fechar preferências'}).click();
 const rawB=await roundTrip(b,'ttt-p00.',rawA);
 assert.notEqual(JSON.parse(rawB).payload.data.career.id,JSON.parse(rawA).data.career.id);
 await roundTrip(a,'',rawB);
 const aAfterOwnImport=await inspect(a,stable);
 for(const p of [a,b]){
  await p.locator('.arena-areas').getByRole('button',{name:/^Equipe/}).click();
  await p.getByRole('button',{name:/^Agentes /}).click();
  await p.locator('.category-tabs [aria-current=page]').filter({hasText:'Agentes'}).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  assert.deepEqual(await p.evaluate(async()=>[(await caches.keys()).length,(await navigator.serviceWorker.getRegistrations()).length,document.cookie]),[0,0,'']);
 }
 // Recreate the pre-rollout condition only in B's synthetic namespace.
 await b.evaluate(async name=>{
  const r=indexedDB.open(name);const db=await new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=no});
  const tx=db.transaction('rollouts','readwrite');tx.objectStore('rollouts').delete('general-progress-reset-2026-11');
  await new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=no});db.close();
 },exp);
 await b.reload();await b.getByRole('button',{name:'Entendi, iniciar nova carreira'}).click();
 await b.getByRole('button',{name:/Iniciar carreira/}).waitFor();
 assert.deepEqual((await inspect(b,exp)).stores.workspace,{});
 assert.deepEqual(await inspect(b,stable),guard);assert.deepEqual(await inspect(b,'esports-manager-beta'),legacy);
 assert.deepEqual(await inspect(a,stable),aAfterOwnImport);assert.equal(await inspect(a,exp),null);
 assert.deepEqual(await b.evaluate(()=>[localStorage.getItem('nexus.ui.motion'),localStorage.getItem('ttt-p00.nexus.ui.motion')]),['system','reduce']);
 console.log('T06/T07/T08 Chromium',browser.version(),'stable/experimental roundtrips; invalid, unknown and foreign files rejected; desktop/mobile navigation; experimental reset');
 console.log('stable sentinel before/after',hash(guard),hash(await inspect(b,stable)),'legacy version',legacy.version);
}finally{await browser.close();}
