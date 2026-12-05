import assert from 'node:assert/strict';
import fs from 'node:fs';
import {advanceCareer} from '../lib/career.ts';
import {decodeSave,encodeSave} from '../lib/game.ts';
import {DOCA_V2_MOVEMENT} from '../src/doca-v2.ts';
import {AGENTS} from '../src/abilities.ts';
const {chromium}=await import(process.env.NEXUS_PLAYWRIGHT??'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs');
// Generate the career files with scripts/arena-command-fixtures.ts. Optionally serve the base export for a paired run.
const folder=process.env.NEXUS_QA_OUTPUT;
if(folder)fs.mkdirSync(folder,{recursive:true});
const fixtures=process.env.NEXUS_ARENA_FIXTURES??'/tmp/nexus-arena-command-fixtures';
const baseline=process.env.NEXUS_BASE_URL, candidate=process.env.NEXUS_QA_URL??'http://127.0.0.1:8417/esports-manager/';
const evidence=new Map();
const browser=await chromium.launch({executablePath:process.env.NEXUS_CHROMIUM??'/usr/bin/chromium',args:['--no-sandbox']});
const slot=(p,text)=>p.evaluate(text=>new Promise((resolve,reject)=>{const r=indexedDB.open('esports-manager-beta-1.1');r.onsuccess=()=>{const t=r.result.transaction('workspace',text?'readwrite':'readonly'),s=t.objectStore('workspace'),q=text?s.put({revision:10,text},'active'):s.get('active');t.oncomplete=()=>{r.result.close();resolve(q.result)};t.onerror=()=>reject(t.error.message)};}),text);
try{
for(const url of [baseline,candidate].filter(Boolean))for(const width of [1440,390]){
 const current=url===candidate, height=width===390?844:900, ctx=await browser.newContext({viewport:{width,height}}),p=await ctx.newPage();p.setDefaultTimeout(5000);
 const btn=(name)=>p.getByRole('button',{name,exact:true});
 const fixture=width===390?'registered':'career',file=fs.readFileSync(fixtures+'/'+fixture+'.json','utf8');
 const raw=fixture==='registered'?encodeSave(advanceCareer(decodeSave(file),'event')):file;
 await p.goto(url);await p.getByRole('button',{name:/Iniciar carreira/}).waitFor();await slot(p,raw);await p.reload();
 await p.locator('.arena-areas').getByRole('button',{name:/^Competição/}).click();
 await p.getByRole('button',{name:/^Preparação /}).click();const confirm=btn('Confirmar e ir à partida');await confirm.waitFor();await p.evaluate(()=>document.fonts.ready);
 console.log({url,width,height,scrollToConfirm:await confirm.evaluate(el=>Math.max(0,Math.ceil(el.getBoundingClientRect().bottom+scrollY-innerHeight)))});
 const shot=async(name,anchor)=>{await anchor.evaluate(el=>{const header=document.querySelector('.category-topbar').getBoundingClientRect().height;window.scrollBy(0,el.getBoundingClientRect().top-header-10);});if(folder)await p.screenshot({path:folder+'/'+name+'-'+width+'.png'});};
 if(current){
 assert.equal(await p.locator('.prep-lineup li').count(),5);
 await shot('resumo',width===390?p.locator('.prep-summaries'):p.getByRole('heading',{name:'Composição da equipe'}));
 const preview=p.getByText('Consultar prévia adversária',{exact:true});await preview.focus();await p.keyboard.press('Enter');
 assert.equal(await p.locator('.opponent-preview table').first().locator('tbody tr').count(),5);
 const text=await p.locator('.opponent-preview').innerText();
 if(fixture==='registered')assert.match(text,/ainda não disputou/);else assert.match(text,/de \d+ rounds/);
 await preview.click();await btn('Configurar ataque').focus();await p.keyboard.press('Enter');
 assert.equal(await p.locator('.prep-option').count(),4);await p.locator('.prep-option').filter({hasText:'Finta e rotação'}).click();await p.getByLabel('Instrução complementar').selectOption('preserve');await p.getByLabel('Ponto de ataque').selectOption('A');await p.getByText('Detalhes técnicos',{exact:true}).click();await shot('ataque',p.locator('#prep-editor'));
 const tactical=btn('Ver prévia na Doca V2'), dialog=p.getByRole('dialog');
 async function inspectPreview(check){
  const before=await slot(p);
  await p.evaluate(()=>{
   window.previewDraws=0;
   const draw=crypto.getRandomValues.bind(crypto);
   crypto.getRandomValues=(array)=>{window.previewDraws++;return draw(array);};
   window.restorePreviewDraw=()=>{delete crypto.getRandomValues;};
  });
  await tactical.focus();await p.keyboard.press('Enter');
  await dialog.waitFor();
  assert.equal(await dialog.locator('svg polyline').count(),DOCA_V2_MOVEMENT.length*3);
  await check(dialog);
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
  assert.equal(await tactical.evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(await slot(p),before);
  assert.equal(await p.evaluate(()=>{window.restorePreviewDraw();return window.previewDraws;}),0);
 }
 await p.getByLabel('Ponto de ataque').selectOption('B');
 await inspectPreview(async view=>{
  await view.getByRole('heading',{name:'Pressão inicial em A'}).waitFor();
  assert.match(await view.innerText(),/Armazém A · 5 atletas/);
  await btn('Rotação possível para B').click();
  assert.match(await view.innerText(),/18 s de ação/);
  assert.match(await view.innerText(),/Atracadouro B · 5 atletas/);
  if(folder)await view.screenshot({path:folder+'/previa-finta-'+width+'.png'});
 });
 await p.getByLabel('Ponto de ataque').selectOption('A');
 await inspectPreview(async view=>{await view.getByRole('heading',{name:'Pressão inicial em B'}).waitFor();});
 await btn('Configurar defesa').click();const names=await p.locator('[aria-label^="Posição defensiva de"]').evaluateAll(els=>els.map(el=>el.getAttribute('aria-label')));
 for(const name of names)await p.getByLabel(name,{exact:true}).selectOption('B');
 assert.equal(await p.getByRole('heading',{name:'Armazém A · 0 atletas'}).count(),1);
 await inspectPreview(async view=>{
  const roster=view.locator('.preview-roster');
  assert.match(await roster.innerText(),/Armazém A · 0 atletas/);
  const group=roster.locator('li').filter({hasText:'Atracadouro B · 5 atletas'});
  for(const label of names)assert.ok((await group.innerText()).includes(label.replace('Posição defensiva de ','')));
  if(folder)await view.screenshot({path:folder+'/previa-defesa-'+width+'.png'});
 });
 await p.getByLabel(names[0],{exact:true}).selectOption('A');
 await inspectPreview(async view=>{assert.match(await view.innerText(),/Armazém A · 1 atleta/);assert.match(await view.innerText(),/Atracadouro B · 4 atletas/);});
 await p.getByLabel(names[0],{exact:true}).selectOption('B');
 await shot('defesa',p.getByRole('heading',{name:'Distribuição defensiva inicial'}));await btn('Configurar ataque').click();assert.equal(await p.getByLabel('Ponto de ataque').inputValue(),'A');assert.equal(await p.getByLabel('Instrução complementar').inputValue(),'preserve');
 await btn('Configurar defesa').click();await btn('Restaurar distribuição padrão').click();assert.equal(await p.getByRole('heading',{name:'Armazém A · 2 atletas'}).count(),1);
 await inspectPreview(async view=>{assert.match(await view.innerText(),/Armazém A · 2 atletas/);assert.match(await view.innerText(),/Inspeção · 1 atleta/);});
 const draft=decodeSave(raw).draft;
 const ids=[...draft.selected].sort((a,b)=>AGENTS.indexOf(draft.assignments[a].agent)-AGENTS.indexOf(draft.assignments[b].agent));
 for(const [i,id] of ids.entries()){
 const input=p.locator('[id="placement-A:'+id+'"]');
 assert.match(await input.locator('xpath=../..').locator('h4').innerText(),new RegExp('^'+['Armazém A','Atracadouro B','Armazém A','Atracadouro B','Inspeção'][i]));
 }
 for(const name of names)await p.getByLabel(name,{exact:true}).selectOption('B');
 await p.getByText('Editar composição e IGL',{exact:true}).click();
 }else{
 const strategies=p.locator('.strategy-editor');await strategies.first().locator('select').first().selectOption('feint');await strategies.first().getByLabel('Instrução complementar').selectOption('preserve');for(const select of await p.locator('[aria-label^="Posição defensiva de"]').all())await select.selectOption('B');
 }
 {
 const agents=p.locator('[aria-label^="Agente de"]');
 const occupied=await agents.evaluateAll(els=>els.map(el=>el.value));
 await agents.first().selectOption(AGENTS.find(agent=>!occupied.includes(agent)));
 await p.locator('[aria-label^="Responsabilidade de"]').first().selectOption('Lurker');await p.locator('input[name=igl]').last().check();p.on('dialog',d=>d.accept());await confirm.click();await p.getByRole('region',{name:'Preparação do round'}).waitFor();
 const saved=JSON.parse((await slot(p)).text).data;
 assert.equal(saved.draft.igl,saved.draft.selected.at(-1));assert.equal(Object.values(saved.draft.plan.defenseAssignments).filter(x=>x==='B').length,5);assert.equal(saved.draft.plan.attack,'feint');assert.equal(saved.draft.plan.attackInstruction,'preserve');assert.equal(saved.draft.plan.site,'A');await btn('Confirmar compras e jogar rodada').click();
 await p.getByRole('dialog',{name:/no round/}).getByRole('button',{name:'Continuar',exact:true}).click();
 await p.waitForFunction(()=>document.body.innerText.includes('Próxima rodada: 2'));
 const played=JSON.parse((await slot(p)).text).data.session.records[0];
 const pair={plan:played.command.plans,buys:played.command.buys,profiles:saved.session.profiles,state:saved.session.state,seed:played.seed,result:played.result,equipment:played.equipment,purchases:played.purchases};
 if(!current)evidence.set(width,pair);else if(baseline)assert.deepEqual(pair,evidence.get(width));
 console.log('Confronto confirmado',width,'semente',played.seed,'vencedor',played.result.winner);
 await p.reload();await p.locator('.arena-areas').waitFor();assert.deepEqual(JSON.parse((await slot(p)).text).data.draft,saved.draft);
 }
 // A coach who accepts the existing draft can still proceed directly.
 if(current&&width===1440){
  await slot(p,raw);await p.reload();
  await p.locator('.arena-areas').getByRole('button',{name:/^Competição/}).click();
  await p.getByRole('button',{name:/^Preparação /}).click();
  await confirm.click();
  await p.getByRole('region',{name:'Preparação do round'}).waitFor();
  assert.deepEqual(JSON.parse((await slot(p)).text).data.draft.plan,decodeSave(raw).draft.plan);
 }
 await ctx.close();
}
}finally{await browser.close()}
