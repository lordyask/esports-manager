// Disposable profiles against the local Pages export. Set NEXUS_INBOX_URL to a local server.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {freshWorkspace,defaultDraft,suggestAssignments,advanceSession,automaticBuys,encodeSave} from '../lib/game.ts';
import {startCircuitCareer,startCareerMatch,advanceCareer,acceptCareerResult} from '../lib/career.ts';
import {clubPlan} from '../lib/club-policy.ts';
import {negotiate} from '../lib/staff.ts';
const {chromium}=await import(process.env.NEXUS_PLAYWRIGHT??'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const url=process.env.NEXUS_INBOX_URL??'http://127.0.0.1:18433/esports-manager/';
const output=process.env.NEXUS_QA_OUTPUT;
const cases=new Map();
for(let seed=1;seed<=100&&cases.size<2;seed++){
 const draft=suggestAssignments({...defaultDraft(),selected:['J12','J09','J02','J05','J24']});
 let w=startCareerMatch(advanceCareer(startCircuitCareer({...freshWorkspace(),draft},'inbox-qa',seed),'event'));
 while(w.session.state.phase==='buy'){
  const s=w.session,next=advanceSession(s,{id:'qa-'+s.state.rounds,revision:s.state.rounds,plans:{A:draft.plan,B:clubPlan(s.metadata.opponentId,s.seed,s.state.rounds)},buys:automaticBuys(s)});
  const before=w;w=acceptCareerResult(w,next);
  if(next.state.phase==='finished'&&next.state.winner)cases.set(next.state.winner,{before,after:w});
 }
}
assert.equal(cases.size,2);
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
const bell=(p,n)=>btn(p,'Notificações · '+n+' não lidas');
const browser=await chromium.launch({headless:true,executablePath:process.env.NEXUS_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
async function slot(p,text){return p.evaluate(text=>new Promise((ok,fail)=>{
 const r=indexedDB.open('esports-manager-beta-1.1');r.onsuccess=()=>{const t=r.result.transaction('workspace',text?'readwrite':'readonly'),store=t.objectStore('workspace');
 const q=text?store.put({revision:1,text},'active'):store.get('active');t.oncomplete=()=>{r.result.close();ok(q.result)};t.onerror=()=>fail(t.error.message)};
}),text);}
async function load(p,w){await p.goto(url);await p.getByRole('button',{name:/Iniciar carreira/}).waitFor();await slot(p,encodeSave(w));await p.reload();}
try{
 if(output)await mkdir(output,{recursive:true});
 for(const [winner,{before}] of cases){
 const width=winner==='A'?1366:390,ctx=await browser.newContext({viewport:{width,height:width===390?844:768}}),p=await ctx.newPage();
 await load(p,before);await bell(p,0).waitFor();await btn(p,'Continuar partida').click();
 const buy=p.getByLabel('Usar compras automáticas ao simular sequência');await buy.click();await buy.and(p.locator(':checked')).waitFor();
 await p.getByLabel('Ritmo entre rodadas automáticas').selectOption('fast');
 await btn(p,'Simular até a próxima pausa').click();await p.getByText('Partida e resultados da rodada salvos.',{exact:true}).waitFor({timeout:120000});
 const state=JSON.parse((await slot(p)).text).data;
 assert.equal(state.career.fixtures[0].result.winner,winner);
 await bell(p,2).focus();await p.keyboard.press('Enter');const panel=p.getByRole('dialog',{name:'Notificações'});
 await panel.waitFor();assert.equal(await panel.locator('article').count(),2);
 assert.equal(await panel.locator('article').getByText('Ação pendente',{exact:true}).count(),2);
 assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1));
 if(output)await p.screenshot({path:output+'/painel-'+width+'.png'});
 await p.keyboard.press('Escape');assert.ok(await bell(p,2).evaluate(e=>document.activeElement===e));
 await bell(p,2).click();await btn(panel,'Ver propostas').click();await p.getByRole('heading',{name:'Propostas de patrocínio'}).waitFor();
 assert.deepEqual(JSON.parse((await slot(p)).text).data.career.circuit.finance,state.career.circuit.finance);
 await bell(p,1).click();await btn(panel,'Não lidas').click();assert.equal(await panel.locator('article').count(),1);
 await btn(panel,'Ações pendentes').click();assert.equal(await panel.locator('article').count(),2);
 await btn(panel,'Fechar notificações').click();await btn(p,'Revisar contrato · Wynx Fibra').click();await btn(p,'Confirmar contrato').click();
 await p.getByText('Contrato confirmado. Assinatura creditada no caixa.').waitFor();await p.reload();
 const second=await ctx.newPage();await second.goto(url);await bell(second,1).click();
 const d=second.getByRole('dialog',{name:'Notificações'});await btn(d,'Ações pendentes').click();assert.equal(await d.locator('article').count(),1);
 await btn(d,'Comparar analistas').click();await second.getByRole('heading',{name:'Conheça os analistas'}).waitFor();
 await bell(p,1).click();await p.locator('.inbox-bell[aria-label="Notificações · 0 não lidas"]').waitFor();
 const final=JSON.parse((await slot(p)).text).data.career.circuit;
 assert.equal(final.finance.ledger.filter(e=>e.kind==='signature').length,1);assert.deepEqual(final.readNotices,['commercial','board']);assert.equal(final.staff?.hire,undefined);
 console.log(winner,width,'passed');await ctx.close();
 }
 const ctx=await browser.newContext(),p=await ctx.newPage(),w=cases.get('B').after;
 const career=negotiate(negotiate(w.career,'lia',2000),'lia','confirm');await load(p,{...w,career});
 await bell(p,2).click();const d=p.getByRole('dialog',{name:'Notificações'});await btn(d,'Ações pendentes').click();assert.equal(await d.locator('article').count(),1);await btn(d,'Ver propostas').waitFor();console.log('Legacy hire passed');await ctx.close();
}finally{await browser.close();}
