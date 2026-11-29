// Browser QA uses only generated synthetic fixtures and a local static export.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import {extname,join,resolve} from 'node:path';
import {cashCents,clubFinance} from '../lib/club-finance.ts';
import {opponentFor} from '../lib/opponents.ts';

const {chromium}=await import(process.env.NEXUS_PLAYWRIGHT??'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const root=resolve('out'),fixtures=resolve(process.env.NEXUS_ARENA_FIXTURES??'/tmp/nexus-arena-command-fixtures'),output=process.env.NEXUS_ARENA_OUTPUT??'validation/arena-premium';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon','.ttf':'font/ttf','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(!path.startsWith('/esports-manager/')){res.writeHead(404).end();return;}
  let file=resolve(root,`.${path.slice('/esports-manager'.length)}`);if(!file.startsWith(root+'/')&&file!==root)throw Error('invalid path');
  if((await stat(file)).isDirectory())file=join(file,'index.html');
  res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'});createReadStream(file).pipe(res);
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`,url=`${origin}/esports-manager/`;
await mkdir(`${output}/screenshots`,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.NEXUS_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
const results=[];
async function open(width,height,fixture){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<=430,hasTouch:width<=430}),page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(`page: ${e.message}`));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 await page.goto(url,{waitUntil:'networkidle'});
 let raw;
 if(fixture){raw=await readFile(`${fixtures}/${fixture}.json`,'utf8');await page.evaluate(value=>new Promise((resolve,reject)=>{const q=indexedDB.open('esports-manager-beta-1.1');q.onerror=()=>reject(q.error);q.onsuccess=()=>{const db=q.result,t=db.transaction('workspace','readwrite');t.objectStore('workspace').put({revision:1,text:value},'active');t.oncomplete=()=>{db.close();resolve();};t.onerror=()=>reject(t.error);};}),raw);await page.reload({waitUntil:'networkidle'});}
 await page.getByRole('heading',{name:'Central de comando',exact:true}).waitFor();await page.evaluate(()=>document.fonts.ready);
 return {context,page,errors,raw,state:raw?JSON.parse(raw).data:null};
}
async function geometry(page){return page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,panels:[...document.querySelectorAll('.arena-panel')].map(n=>({label:n.querySelector('h2')?.textContent,stage:n.classList.contains('arena-stage'),clientWidth:n.clientWidth,scrollWidth:n.scrollWidth,clientHeight:n.clientHeight,scrollHeight:n.scrollHeight}))}));}
async function checkLayout(page,errors){
 const g=await geometry(page);assert.ok(g.scrollWidth<=g.width+1,JSON.stringify(g));
 for(const p of g.panels)assert.ok((p.stage||p.scrollWidth<=p.clientWidth+2)&&p.scrollHeight<=p.clientHeight+2,JSON.stringify(p));
 const stageOverflow=await page.evaluate(()=>{const stage=document.querySelector('.arena-stage'),box=stage.getBoundingClientRect();return [...stage.querySelectorAll('.arena-title h2,.arena-versus,.arena-map,.arena-intro h2,.arena-intro p,.arena-next')].filter(n=>{const r=n.getBoundingClientRect();return r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1;}).map(n=>n.textContent);});
 assert.deepEqual(stageOverflow,[]);
 for(const img of await page.locator('.arena-home img, .category-brand img').all()){
  assert.ok((await img.getAttribute('src')).startsWith('/esports-manager/'));assert.equal(await img.evaluate(el=>el.complete&&el.naturalWidth>0),true);
 }
 const assets=await page.evaluate(async()=>Promise.all(['/esports-manager/brand/arena-dock.webp','/esports-manager/brand/tactical-stage.webp','/esports-manager/brand/nexus-monogram.png'].map(async p=>({path:p,status:(await fetch(p)).status}))));
 const fonts=await page.evaluate(()=>[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family));
 assert.ok(fonts.includes('exo')&&fonts.includes('orbitron'),JSON.stringify(fonts));
 assert.ok(assets.every(a=>a.status===200),JSON.stringify(assets));assert.deepEqual(errors,[]);return g;
}
async function stored(page){return page.evaluate(()=>new Promise((resolve,reject)=>{const q=indexedDB.open('esports-manager-beta-1.1');q.onerror=()=>reject(q.error);q.onsuccess=()=>{const db=q.result,r=db.transaction('workspace').objectStore('workspace').get('active');r.onsuccess=()=>{db.close();resolve(r.result?.text??null);};r.onerror=()=>reject(r.error);};}));}

try{
 for(const [width,height] of [[320,640],[1920,1080],[1366,768],[1280,900],[768,900],[390,844],[360,800]]){
  const {context,page,errors,raw,state}=await open(width,height,'career');
  const cash=cashCents(state.career.circuit.finance);
  assert.equal(await page.locator('.arena-cash').innerText(),(cash/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+' cr.');
  assert.equal(await page.locator('.arena-agent,.arena-player').count(),0);
  assert.equal(await page.locator('.arena-recent li').count(),1);
  const expected=clubFinance(state.career.roster,28).ledger.filter(e=>e.day>state.career.circuit.finance.closedThrough && ['operation','salary'].includes(e.kind));
  const format=n=>(n/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+' cr.';
  assert.ok((await page.locator('.arena-obligation').last().innerText()).includes(format(expected.reduce((sum,e)=>sum+e.cents,cash))));
  const layout=await checkLayout(page,errors);assert.equal(await stored(page),raw);
  if(width===1920||width===1366||width===390)await page.screenshot({path:`${output}/screenshots/central-${width}.png`,fullPage:true,animations:'disabled'});
  results.push({viewport:`${width}x${height}`,fixture:'career',layout,realData:'matched synthetic save',assets:'loaded',save:'unchanged'});await context.close();
 }
 {
  const {context,page,errors,raw}=await open(390,844,'registered');
  assert.equal(await page.locator('.arena-recent li').count(),0);
  assert.ok(await page.getByText('Os resultados oficiais aparecem após a estreia da organização.').isVisible());
  assert.ok(await page.getByRole('button',{name:'Treinar hoje',exact:true}).isEnabled());
  await checkLayout(page,errors);assert.equal(await stored(page),raw);
  results.push({fixture:'registered',results:0});await context.close();
 }
 {
  const {context,page,errors}=await open(390,844,'long');
  await checkLayout(page,errors);await context.close();
 }
 for(const fixture of ['closed','summary']){
  const {context,page,errors,raw,state}=await open(1366,768,fixture);
  const games=state.career.circuit.matches.filter(m=>m.a==='user').reverse().slice(0,5);
  await checkLayout(page,errors);
  assert.equal(await page.locator('.arena-obligation').count(),0);
  assert.equal(await page.locator('.arena-recent li').count(),5);
  for(const [index,match] of games.entries()){
   const row=page.locator('.arena-recent button').nth(index),name=opponentFor(match.b).name;
   const content=await row.innerText();
   for(const value of [name,'Dia '+match.day,'Doca V2',match.result.score.A+' × '+match.result.score.B,
    match.result.winner===null?'Empate':match.result.winner==='A'?'Vitória':'Derrota'])assert.ok(content.includes(value),content);
   await row.focus();await row.press('Enter');
   await page.getByRole('heading',{name:name+' · Dia '+match.day,exact:true}).waitFor();
   const report=page.getByRole('region',{name:'Relatório do confronto oficial'});
   assert.ok((await report.innerText()).includes('Código '+match.seed));
   if(fixture==='summary'&&index>1)assert.ok(await report.getByText(/O histórico detalhado desta partida está indisponível/).isVisible());
   await report.getByRole('button',{name:'Voltar à Central'}).click();
  }
  assert.equal(await stored(page),raw);assert.deepEqual(errors,[]);
  results.push({fixture,reports:5,save:'unchanged'});await context.close();
 }
 {
  const {context,page,errors}=await open(1280,900,'career');
  await page.locator('.arena-area').nth(1).click();
  await page.locator('.category-card').filter({has:page.getByText('Elenco',{exact:true})}).click();
  await page.getByRole('button',{name:'Agentes',exact:true}).click();
  await page.getByRole('heading',{name:'Conheça sua composição.',exact:true}).waitFor();
  assert.deepEqual(errors,[]);await context.close();
 }
 {
  const {context,page,errors}=await open(1280,900,'career');await page.getByRole('button',{name:'Treinar hoje',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Treinamento',exact:true}).getAttribute('aria-current'),'page');assert.deepEqual(errors,[]);await context.close();
 }
 {
  const {context,page,errors}=await open(1280,900,'career');await page.locator('.arena-finance').getByRole('button',{name:/Consultar/}).click();
  assert.equal(await page.getByRole('button',{name:'Finanças',exact:true}).getAttribute('aria-current'),'page');assert.deepEqual(errors,[]);await context.close();
 }
 {
  const {context,page,errors}=await open(1280,900,'career');await page.getByRole('button',{name:'Abrir calendário',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Calendário',exact:true}).getAttribute('aria-current'),'page');assert.deepEqual(errors,[]);await context.close();
 }
 {
  const {context,page,errors}=await open(1280,900,'career');await page.getByRole('button',{name:/Preparar confronto/}).click();
  await page.getByRole('button',{name:'Preparação',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Preparação',exact:true}).getAttribute('aria-current'),'page');assert.deepEqual(errors,[]);await context.close();
 }
 {
  const {context,page,errors}=await open(1280,900,'trained');assert.equal(await page.getByRole('button',{name:'Treinar hoje',exact:true}).isDisabled(),true);
  assert.ok(await page.getByText('Treino de hoje encerrado',{exact:true}).isVisible());assert.deepEqual(errors,[]);await context.close();
 }
 {
  const {context,page,errors}=await open(1280,900,'active');assert.equal(await page.getByRole('button',{name:'Treinar hoje',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:/Continuar partida/}).click();assert.equal(await page.getByRole('button',{name:'Partida',exact:true}).getAttribute('aria-current'),'page');assert.deepEqual(errors,[]);await context.close();
 }
 {
  const {context,page,errors}=await open(1280,900,'processing');assert.ok(await page.getByRole('heading',{name:'Fechamento da rodada',exact:true}).isVisible());
  assert.ok(await page.getByRole('heading',{name:'Conclua a rodada.',exact:true}).isVisible());assert.equal(await page.getByRole('button',{name:'Treinar hoje',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:/Concluir rodada/}).click();await page.getByRole('heading',{name:'Resultados pendentes da rodada',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Avançar um dia',exact:true}).isDisabled(),true);assert.deepEqual(errors,[]);await context.close();
 }
 results.push({fixtures:['career','trained','active','processing'],navigation:['training','finances','preparation','match','calendar processing'],locks:'preserved'});
 await writeFile(`${output}/browser-results.json`,JSON.stringify({scope:'Synthetic local fixtures, Chromium; no user save or public deployment.',basePath:'/esports-manager',results},null,2)+'\n');
 console.log(JSON.stringify({status:'passed',scenarios:results.length,output}));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
