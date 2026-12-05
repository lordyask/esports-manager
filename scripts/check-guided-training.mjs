// Serve the Pages export. Generate pre-P06 career fixtures with arena-command-fixtures.ts.
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {enrollEconomy} from './enroll-browser.mjs';
import {advanceCareer,acceptCareerResult} from '../lib/career.ts';
import {advanceSession,decodeSave,encodeSave} from '../lib/game.ts';
import {clubPlan} from '../lib/club-policy.ts';
const {chromium}=await import(process.env.NEXUS_PLAYWRIGHT??'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const url=process.env.NEXUS_QA_URL??'http://127.0.0.1:8446/esports-manager/';
const out=process.env.NEXUS_QA_OUTPUT,fixtures=process.env.NEXUS_ARENA_FIXTURES??'/tmp/nexus-arena-command-fixtures';
const browser=await chromium.launch({executablePath:process.env.NEXUS_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
if(out)await mkdir(out,{recursive:true});
function slot(p,write){return p.evaluate(value=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('esports-manager-beta-1.1');r.onsuccess=()=>{
  const t=r.result.transaction('workspace',value?'readwrite':'readonly'),s=t.objectStore('workspace');
  const q=value?s.put(value,'active'):s.get('active');
  t.oncomplete=()=>{r.result.close();resolve(q.result)};t.onerror=()=>reject(t.error);
 };
}),write);}
async function opening(p,saved){
 const ready=advanceCareer(decodeSave(saved.text),'event');
 await slot(p,{revision:saved.revision+1,text:encodeSave(ready)});await p.reload();
 await p.locator('.arena-areas').getByRole('button',{name:/^Competição/}).click();
 await p.getByRole('button',{name:/^Preparação /}).click();
 p.once('dialog',d=>d.accept());await button(p,'Confirmar e ir à partida').click();
 await button(p,'Confirmar compras e jogar rodada').click();
 await p.getByRole('dialog',{name:/no round/}).getByRole('button',{name:'Continuar',exact:true}).click();
 await p.waitForFunction(()=>document.body.innerText.includes('Próxima rodada: 2'));
 return decodeSave((await slot(p)).text).session.records[0];
}
const button=(p,name)=>p.getByRole('button',{name,exact:true});
async function launchManual(p){
 await button(p,'Manual do Treinador').press('Enter');
 await button(p,'Jogar treino guiado').click();
}
async function run(p,width,early){
 const desk=p.getByRole('dialog',{name:'Centro de treino'});
 for(let n=1;n<=(early?5:6);n++){
  await desk.getByRole('heading',{name:'Round '+n+' de 6'}).waitFor();
  if(n===1)await desk.getByLabel('Ponto de ataque').selectOption('B');
  if(n===2)await desk.getByRole('radio',{name:/Eco/}).check();
  if(n===3){
   await button(desk,'Finta e rotação · Ponto B').click();
   await button(desk,'Ver prévia na Doca V2').click();await button(p,'Rotação possível para B').click();
   await p.keyboard.press('Escape');await desk.getByRole('heading',{name:'Round 3 de 6'}).waitFor();
  }
  if(n===4){
   await desk.getByText('Agora você assume a defesa. No circuito, as equipes trocam de lado a cada seis rounds.',{exact:true}).waitFor();
   const position=desk.getByLabel('Transferir do Armazém A para B');await position.selectOption({index:1});
   await button(desk,'Ver prévia na Doca V2').click();
   await p.getByText('Atracadouro B · 3 atletas',{exact:true}).waitFor();
   await button(p,'Voltar ao plano').click();await button(desk,'Restaurar distribuição padrão').click();await position.selectOption({index:2});
   if(out)await desk.screenshot({path:out+'/troca-'+width+'.png'});
  }
  if(n===5)await desk.getByRole('radio',{name:/Forte/}).check();
  if(n===6){await desk.locator('.prep-option').filter({hasText:'Retomada'}).click();await desk.getByRole('radio',{name:/Semi Eco/}).check();}
  await button(desk,'Jogar round '+n).click();
  await desk.getByRole('heading',{name:new RegExp('no round '+n+'$')}).waitFor();
  if(n===5){
   await desk.getByText(/Forte · gasto efetivo/).waitFor();assert.equal(await desk.locator('.guide-feedback li').count(),5);
   if(out)await desk.screenshot({path:out+'/retorno-'+width+'.png'});
   if(early){await button(desk,'Sair do treino e voltar à Central').click();return;}
  }
  if(n<6)await button(desk,'Próximo round').click();
 }
 await desk.getByRole('heading',{name:'Treino concluído'}).waitFor();
 await button(desk,'Voltar à Central').click();
}
try{
 for(const width of [1440,390]){
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:900}});
  const p=await ctx.newPage();p.setDefaultTimeout(7000);
  await p.goto(url);await enrollEconomy(p);
  const offer=p.locator('.guide-offer');await offer.waitFor();
  if(out)await offer.screenshot({path:out+'/entrada-'+width+'.png'});
  const initial=await slot(p);
  await button(p,'Seguir para o circuito').click();const skipped=await slot(p);assert.deepEqual(skipped,initial);
  // Restore the same registered save into a second, independent browser profile.
  const copy=await browser.newContext({viewport:{width,height:width===390?844:900}}), other=await copy.newPage();
  await other.goto(url);await other.getByRole('button',{name:/Iniciar carreira/}).waitFor();await slot(other,initial);await other.reload();
  await launchManual(other);await run(other,width,true);await other.reload();await button(other,'Manual do Treinador').waitFor();
  const resumed=await slot(other);assert.deepEqual(resumed,skipped);
  const a=await opening(p,skipped),b=await opening(other,resumed);
  assert.equal(b.seed,a.seed);assert.deepEqual(b.result,a.result);assert.deepEqual(b.command.plans,a.command.plans);
  assert.deepEqual(b.command.buys,a.command.buys);assert.deepEqual(b.equipment,a.equipment);assert.deepEqual(b.purchases,a.purchases);
  await slot(p,initial);await p.reload();
  console.log(width,'isolamento: revisão',resumed.revision,'semente oficial',b.seed,'eventos',b.result.events.length);
  await copy.close();
  await launchManual(p);await run(p,width,false);await launchManual(p);await p.getByRole('heading',{name:'Round 1 de 6'}).waitFor();
  await button(p,'Sair do treino e voltar à Central').click();assert.deepEqual(await slot(p),initial);
  await ctx.close();
 }
 const entry=await browser.newContext();
 const enrolled=await entry.newPage();await enrolled.goto(url);await enrollEconomy(enrolled);
 await button(enrolled,'Jogar treino guiado').click();await enrolled.getByRole('heading',{name:'Round 1 de 6'}).waitFor();
 await enrolled.keyboard.press('Escape');await button(enrolled,'Manual do Treinador').waitFor();await entry.close();
 for(const fixture of ['career','active']){
  const ctx=await browser.newContext(),p=await ctx.newPage();
  const text=await readFile(fixtures+'/'+fixture+'.json','utf8'),saved={revision:4,text};
  if(fixture==='active'){
   const w=decodeSave(text),s=w.session;
   const official=advanceSession(s,{id:'existing-round',revision:s.state.rounds,buys:'semi',plans:{A:w.draft.plan,B:clubPlan(s.metadata.opponentId,s.seed,s.state.rounds)}});
   saved.text=encodeSave(acceptCareerResult(w,official));
  }
  await p.goto(url);await p.getByRole('button',{name:/Iniciar carreira/}).waitFor();await slot(p,saved);await p.reload();
  await button(p,'Manual do Treinador').click();
  const manual=p.locator('.guide-manual');
  assert.equal(await manual.locator('summary').count(),6);
  await manual.getByText('Por que a finta para B começa em A?',{exact:true}).click();
  await button(manual,'Ver prévia na Doca V2').click();await button(p,'Voltar ao plano').click();
  await button(p,'Jogar treino guiado').click();await button(p,'Jogar round 1').click();
  await button(p,'Sair do treino e voltar à Central').click();await p.reload();await button(p,'Manual do Treinador').waitFor();
  assert.deepEqual(await slot(p),saved);
  if(fixture==='active'){assert.equal(decodeSave(saved.text).session.state.rounds,1);await button(p,'Continuar partida').click();await p.getByRole('region',{name:'Preparação do round'}).waitFor();assert.deepEqual(await slot(p),saved);}
  console.log(fixture,'preservada');await ctx.close();
 }
}finally{await browser.close();}
