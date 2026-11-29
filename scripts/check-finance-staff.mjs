// Serve the Pages export locally and generate fixtures with scripts/arena-command-fixtures.ts.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {financeOutlook} from '../lib/club-finance.ts';
const {chromium}=await import(process.env.NEXUS_PLAYWRIGHT??'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const url=process.env.NEXUS_QA_URL??'http://127.0.0.1:18435/esports-manager/';
const fixtures=process.env.NEXUS_ARENA_FIXTURES??'/tmp/nexus-arena-command-fixtures',out=process.env.NEXUS_QA_OUTPUT;
const browser=await chromium.launch({headless:true,executablePath:process.env.NEXUS_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
const money=n=>(n/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+' cr.';
async function slot(p,text){return p.evaluate(text=>new Promise((ok,fail)=>{
 const r=indexedDB.open('esports-manager-beta-1.1');r.onsuccess=()=>{const t=r.result.transaction('workspace',text?'readwrite':'readonly'),s=t.objectStore('workspace');
 const q=text?s.put({revision:1,text},'active'):s.get('active');t.oncomplete=()=>{r.result.close();ok(q.result)};t.onerror=()=>fail(t.error)};
}),text);}
async function home(p){await p.reload();await p.getByRole('heading',{name:'Central de comando',exact:true}).waitFor();}
async function staff(p,group,action){
 await home(p);await p.locator('.arena-areas').getByRole('button',{name:new RegExp('^'+group)}).click();
 const card=p.locator('.category-card').filter({has:p.getByText('Staff',{exact:true})});
 assert.ok((await card.innerText()).includes(action));await card.click();
 assert.equal(await p.locator('.category-breadcrumbs button').nth(1).innerText(),group);
}
async function finance(p,plan){
 await home(p);assert.equal(await p.locator('.arena-cash').innerText(),money(plan.cash));
 await p.getByRole('button',{name:/Consultar finanças/i}).click();
 assert.equal(await p.locator('.finance-value').innerText(),money(plan.cash));assert.equal(await p.getByTestId('projected-cash').innerText(),money(plan.projected));
}
try{
 if(out)await mkdir(out,{recursive:true});
 for(const fixture of ['registered','career','closed']){
 const ctx=await browser.newContext({viewport:{width:1366,height:800}}),p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.goto(url);await p.getByRole('button',{name:/Iniciar carreira/}).waitFor();
 const raw=await readFile(join(fixtures,fixture+'.json'),'utf8');await slot(p,raw);const c=JSON.parse(raw).data.career;
 const initial=financeOutlook(c.roster,c.circuit.finance);await finance(p,initial);
 if(fixture==='registered'){await staff(p,'Resultados e gestão','A vaga de Analista de Desempenho abre após sua primeira partida oficial.');}
 if(fixture==='closed')assert.equal(initial.projected,initial.cash);
 if(fixture==='career'){
 await staff(p,'Resultados e gestão','Comparar analistas');
 await p.getByRole('button',{name:'Negociar · Helena Duarte'}).click();await p.getByLabel('Sua oferta em créditos').fill('4500');
 await p.getByRole('button',{name:'Enviar oferta'}).click();await p.getByRole('button',{name:'Confirmar contratação'}).evaluate(e=>{e.click();e.click()});
 await p.getByText('Rounds que sustentam a observação').waitFor();
 const updated=JSON.parse((await slot(p)).text).data.career;const plan=financeOutlook(updated.roster,updated.circuit.finance);
 assert.equal(updated.circuit.sponsor,undefined);assert.equal(updated.circuit.staff.hire.id,'helena');assert.equal(initial.cash-plan.cash,450000);
 for(const group of ['Equipe','Resultados e gestão']){
 await staff(p,group,'Ver relatórios');await p.getByRole('heading',{name:'Helena Duarte'}).waitFor();
 }
 for(const width of [1366,390]){
 await p.setViewportSize({width,height:width===390?844:800});
 for(const screen of ['staff','financas']){
 if(screen==='staff')await staff(p,'Resultados e gestão','Ver relatórios');else{
 await finance(p,plan);const debit=p.getByRole('row').filter({hasText:'Contratação · Helena Duarte'});assert.equal(await debit.count(),1);assert.ok((await debit.innerText()).includes('-4.500,00'));}
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(out)await p.screenshot({path:join(out,screen+'-'+width+'.png'),fullPage:true});
 }}
 console.log({before:initial.cash,...plan});
 }
 assert.deepEqual(errors,[]);await ctx.close();console.log(fixture,'passed');
 }
}finally{await browser.close();}
