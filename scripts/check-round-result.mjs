// Run against a local Pages export with the synthetic arena-command fixtures.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {acceptCareerResult} from '../lib/career.ts';
import {clubPlan} from '../lib/club-policy.ts';
import {advanceSession,decodeSave,encodeSave} from '../lib/game.ts';
const {chromium}=await import(process.env.NEXUS_PLAYWRIGHT??'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
const url=process.env.NEXUS_QA_URL??'http://127.0.0.1:8446/esports-manager/';
const dir=process.env.NEXUS_ARENA_FIXTURES??'/tmp/nexus-arena-command-fixtures';
const active=await readFile(join(dir,'active.json'),'utf8');
const button=(page,name)=>page.getByRole('button',{name,exact:true});
function slot(page,value){
 return page.evaluate(value=>new Promise((resolve,reject)=>{
  const request=indexedDB.open('esports-manager-beta-1.1');
  request.onsuccess=()=>{
   const db=request.result,tx=db.transaction('workspace',value?'readwrite':'readonly'),store=tx.objectStore('workspace');
   const operation=value?store.put(value,'active'):store.get('active');
   tx.oncomplete=()=>{db.close();resolve(operation.result);};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
  request.onerror=()=>reject(request.error);
 }),value);
}
async function resume(page,text){
 await slot(page,{text,revision:1});
 await page.reload();
 await button(page,'Continuar partida').click();
}
function decisiveCheckpoint(){
 let workspace=decodeSave(active);
 for(let i=0;i<150;i++){
  const session=workspace.session;
  const command={id:'qa-'+i,revision:i,buys:'eco',plans:{A:workspace.draft.plan,B:clubPlan(session.metadata.opponentId,session.seed,i)}};
  const next=advanceSession(session,command);
  if(next.state.phase==='finished')return encodeSave({...workspace,buyPreparation:Object.fromEntries(session.state.teams.A.map(a=>[a.id,'eco']))});
  workspace=acceptCareerResult(workspace,next);
 }
 throw Error('Fixture did not finish within the test budget');
}
const decisive=decisiveCheckpoint();
const browser=await chromium.launch({executablePath:process.env.NEXUS_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
try{
 for(const width of [1440,390]){
  const ctx=await browser.newContext({viewport:{width,height:width===390?844:900}});
  const page=await ctx.newPage();
  await page.goto(url);
  await page.getByRole('button',{name:/^Iniciar carreira/}).waitFor();
  await resume(page,active);
  const play=button(page,'Confirmar compras e jogar rodada'),dialog=page.getByRole('dialog',{name:/no round/});
  for(let n=1;n<=6;n++){
   await play.evaluate(el=>el.scrollIntoView({block:'center'}));
   assert.ok(await page.locator('.scoreboard').evaluate(el=>el.getBoundingClientRect().bottom<=0));
   await play.click();
   await dialog.waitFor();
   const saved=decodeSave((await slot(page)).text).session;
   assert.equal(saved.records.length,n);
   await dialog.getByRole('heading',{name:(saved.records.at(-1).result.winner==='A'?'Vitória':'Derrota')+' no round '+n}).waitFor();
   await dialog.getByText('Placar acumulado · '+saved.state.score.A+' × '+saved.state.score.B).waitFor();
   const box=await dialog.boundingBox();
   assert.ok(box.y>=0&&box.y+box.height<=page.viewportSize().height);
   if(n%2)await page.keyboard.press('Escape');else await button(dialog,'Continuar').click();
   await dialog.waitFor({state:'hidden'});
   assert.ok(await play.evaluate(el=>el===document.activeElement));
  }
  await button(page,'Simular até a próxima pausa').click();
  await page.getByText(/Próxima rodada: 13/).first().waitFor();
  assert.equal(await dialog.count(),0);
  await page.reload();await button(page,'Continuar partida').click();
  assert.equal(await dialog.count(),0);
  // Competing revision rejects the user's checkpoint before any dialog opens.
  const old=await slot(page);
  await slot(page,{...old,revision:old.revision+1});
  await play.click();await page.getByRole("alert").filter({hasText:/Outra aba atualizou/}).waitFor();
  assert.equal(await dialog.count(),0);
  assert.equal((await slot(page)).text,old.text);
  await resume(page,decisive);
  await play.click();await dialog.waitFor();
  const final=await slot(page);
  assert.equal(decodeSave(final.text).session.state.phase,'finished');
  // Force a later rival save to conflict, after the user's final round is durable.
  await slot(page,{...final,revision:final.revision+1});
  await button(dialog,'Continuar').click();
  const heading=page.getByRole('heading',{name:'Cada rodada conta uma história.'});
  await heading.waitFor();
  await page.getByRole("alert").filter({hasText:/Outra aba atualizou/}).waitFor();
  assert.ok(await heading.evaluate(el=>el===document.activeElement));
  assert.equal((await slot(page)).text,final.text);
  await page.reload();
  assert.equal(await dialog.count(),0);
  console.log(width,'px: 6 manual rounds, automatic pause, focus, reload and both save conflicts passed');
  await ctx.close();
 }
}finally{await browser.close();}
