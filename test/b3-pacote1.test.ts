import test from 'node:test';
import assert from 'node:assert/strict';
import {ATHLETES,CATALOG} from '../lib/b3/catalog.ts';
import {marketFor} from '../lib/b3/market.ts';
import {chosenAgents,improvised,pickAgents,simulateMap} from '../lib/b3/engine-adapter.ts';
import {ADAPTIVE_3,MIXED,PROVISIONAL,REPERTORY,repertoryOf} from '../lib/b3/repertory.ts';
import {inPage,playRound} from '../lib/b3/round.ts';
import {fixturesOnDay} from '../lib/b3/standings.ts';
import {playOfficial} from '../lib/b3/series.ts';
import {confirmOrganization,emptyDraft,FOUNDERS,replacedSlot} from '../lib/b3/organization.ts';
import type {Conference} from '../lib/b3/countries.ts';
import {emptyCompetition,fixtures,seriesWinner} from '../lib/b3/standings.ts';
import type {Competition} from '../lib/b3/standings.ts';
import {bracket,competitionProblem,scheduleOn} from '../lib/b3/circuit.ts';
import {emptyCondition} from '../lib/b3/condition.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {signPrincipal} from '../lib/b3/commercial.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {decodeSave,emptyData,encodeSave,newProgress} from '../lib/b3/save.ts';
import {advanceToDecision,alertAfter,decisionToday,nextDay,settleOfficial} from '../lib/b3/advance.ts';
import type {Career,Play,Who} from '../lib/b3/advance.ts';
import {respond} from '../lib/b3/agenda.ts';
import {FILTERS,filtered,frontPage,newsroom,seriesLines} from '../lib/b3/news.ts';
import {debrief} from '../lib/b3/debrief.ts';

const team=(ids:readonly string[])=>ids.map(i=>ATHLETES.get(i)!);
const setup=(conf:Conference,ids?:string[])=>{
 const org=confirmOrganization({...emptyDraft(),step:'review',conference:conf,country:conf==='north'?'us':'br',name:'Black Lynx',tag:'blx'});
 const roster=ids??marketFor(CATALOG,conf).free.slice(3,8),mine=replacedSlot(conf),name=(id:string)=>id===mine?org.name:FOUNDERS.find(f=>f.slot===id)?.name??id;
 const books=openFinance(roster.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)}))),finance=signPrincipal({...books,commercial:{principal:'pending',ai:{}}},'skx',conf),p=newProgress(org);
 const career:Career={clock:p.clock!,inbox:p.inbox!,competition:p.competition!,condition:p.condition!,finance},who:Who={me:{id:mine,conf,name},roster,salt:`${org.name}|${org.tag}`};
 return {org,roster,mine,name,career,who};
};
/** Instant results with athlete numbers: the club whose slot comes first wins 2–0, unless `lose` says otherwise. */
const quick=(ctx:ReturnType<typeof setup>,lose:(id:string)=>boolean=()=>false,lines=true):Play=>async(fx,condition)=>({condition,results:fx.map(f=>{
 const aw=lose(f.a)?false:lose(f.b)?true:f.a<f.b,ids=(s:string)=>s===ctx.mine?ctx.roster:CATALOG.clubs[s];
 const players=[...ids(f.a).map((id,i)=>({id,team:'A' as const,k:aw?20-i:9-i,d:10})),...ids(f.b).map((id,i)=>({id,team:'B' as const,k:aw?9-i:19-i,d:12}))];
 const maps=[1,2].map(no=>({no,seed:no,attacker:(no%2?'A':'B') as 'A'|'B',a:aw?13:7,b:aw?7:13,...(lines?{players}:{})}));
 return {...f,maps,winner:seriesWinner(maps,f.a,f.b),engine:'t',repertory:'t',human:f.a===ctx.mine||f.b===ctx.mine} as any;
})});
const saved=(x:ReturnType<typeof setup>,c:Career)=>encodeSave({...emptyData(),organization:x.org,market:{catalog:CATALOG.id,selection:[],roster:[...x.roster]},...c},'t');
const desk=(x:ReturnType<typeof setup>,c:Career)=>({competition:c.competition,agenda:c.condition.agenda,mine:x.mine,name:x.name});
const seasons=new Map<string,Promise<Career>>();
/** The same journey is reused by the tests that only read it. */
const season=(conf:Conference)=>{if(!seasons.has(conf)){const x=setup(conf);seasons.set(conf,journey(x,quick(x)));}return seasons.get(conf)!;};
/** Whole journey: refuses invitations and plays every official series. */
async function journey(x:ReturnType<typeof setup>,play:Play){
 let c=x.career;
 while(c.clock.day<71){
  for(const i of c.condition.agenda.invites)if(i.status==='recebido')c={...c,condition:respond({condition:c.condition,day:c.clock.day,competition:c.competition,mine:x.mine,roster:x.roster,salt:x.who.salt},i.id,false).condition};
  if(decisionToday(c))c=(await settleOfficial(c,x.who,play)).career;
  await advanceToDecision(c,x.who,play,async n=>{c=n;});
 }
 return c;
}

test('line-up: the reported squads get five different agents and the total is the best possible',()=>{
 for(const ids of [['ATH-006','ATH-007','ATH-008','ATH-009','ATH-066'],['ATH-031','ATH-032','ATH-033','ATH-034','ATH-062']]){
  const p=pickAgents(team(ids));assert.equal(new Set(p.map(x=>x.agent)).size,5);assert.deepEqual(p,pickAgents(team(ids)));
 }
 for(const ids of Object.values(CATALOG.clubs)){const used:string[]=[];assert.deepEqual(pickAgents(team(ids)).map(p=>p.agent),team(ids).map(a=>{const g=[a.main,a.second,a.third].find(v=>!used.includes(v))!;used.push(g);return g;}),'the founding clubs keep the line-up of the validated balance');}
 const best=(t:ReturnType<typeof team>)=>{let top=-1;const go=(i:number,used:string[],n:number)=>{if(i===5){top=Math.max(top,n);return;}[t[i].main,t[i].second,t[i].third].forEach((a,k)=>{if(!used.includes(a))go(i+1,[...used,a],n+[85,65,45][k]);});};go(0,[],0);return top;};
 for(const conf of ['north','south'] as const){
  const free=marketFor(CATALOG,conf).free;let n=0,none=0;
  for(let a=0;a<30;a++)for(let b=a+1;b<30;b++)for(let c=b+1;c<30;c++)for(let d=c+1;d<30;d++)for(let e=d+1;e<30;e++){
   if(n++%61)continue;const t=team([a,b,c,d,e].map(i=>free[i])),top=best(t);
   const p=pickAgents(t),odd=improvised(t);
   if(top<0){none++;assert.equal(odd.length,1);assert.equal(new Set(p.map(x=>x.agent)).size,5);assert.equal(p.filter(x=>x.familiarity===10).length,1);assert.deepEqual(chosenAgents(t,p.map(x=>x.agent)),p);continue;}
   assert.equal(odd.length,0);assert.equal(new Set(p.map(x=>x.agent)).size,5);assert.equal(p.reduce((s,x)=>s+x.familiarity,0),top);
  }
  assert.ok(none>0&&none/(n/61)<.02,'only squads with no possible combination improvise');
 }
});
test('athlete numbers: collecting them never changes a map, and they survive a save',()=>{
 const slots=Object.keys(CATALOG.clubs),a=team(CATALOG.clubs[slots[2]]),b=team(CATALOG.clubs[slots[8]]),o={id:'n',seed:77,plan:(s:'A'|'B',r:number)=>PROVISIONAL.plan(slots[s==='A'?2:8],s,r)};
 const plain=simulateMap(a,b,o),seen=simulateMap(a,b,{...o,onRound:()=>{}});
 assert.deepEqual([plain.scoreA,plain.scoreB,plain.session.state],[seen.scoreA,seen.scoreB,seen.session.state]);
 const x=setup('south'),f=fixtures('south')[0],r=playOfficial(f,x.org,x.roster,PROVISIONAL,emptyCondition()).result;
 for(const m of r.maps){
  assert.equal(m.players!.length,10);
  const sum=(t:'A'|'B',k:'k'|'d')=>m.players!.filter(p=>p.team===t).reduce((n,p)=>n+p[k],0);
  assert.ok(sum('A','k')<=sum('B','d')&&sum('B','k')<=sum('A','d'));assert.ok(sum('A','d')<=5*(m.a+m.b));assert.ok(sum('A','k')>0);
  assert.ok(JSON.stringify(m.players).length<520);
 }
});
test('athlete numbers: careers saved before them still open, and broken numbers are refused',async()=>{
 const x=setup('north');let c=x.career;while(c.clock.day<15)c=(await nextDay(c,x.who,quick(x))).career;
 const old=(await settleOfficial(c,x.who,quick(x,()=>false,false))).career;
 assert.deepEqual(decodeSave(saved(x,old)).data.competition,old.competition);
 assert.ok(!newsroom(desk(x,old)).some(n=>n.kind==='atleta'),'no numbers, no athlete headline');assert.equal(debrief(old.competition,old.finance,x.mine)!.athletes,null);
 const now=(await settleOfficial(c,x.who,quick(x))).career;assert.deepEqual(decodeSave(saved(x,now)).data.competition,now.competition);
 const bad=structuredClone(now);bad.competition.results[0].maps[0].players![0].k=-1;assert.throws(()=>decodeSave(saved(x,bad)),/Números dos atletas/);
});
test('news: a whole journey covers both conferences, never repeats and never shows private facts',async()=>{
 for(const conf of ['north','south'] as const){
  const x=setup(conf),c=await season(conf),list=newsroom(desk(x,c));
  assert.equal(c.clock.day,71);assert.equal(competitionProblem(c.competition,71,c.clock.resolved),null);
  assert.equal(new Set(list.map(n=>n.id)).size,list.length);
  assert.deepEqual(newsroom(desk(x,{...c,...decodeSave(saved(x,c)).data} as Career)),list,'reloading gives the same paper');
  const series=[...c.competition.results,...c.competition.cup];
  assert.equal(list.filter(n=>n.kind==='serie').length,series.filter(r=>!('stage' in r&&r.stage==='f')).length);
  assert.equal(list.filter(n=>n.kind==='campeao').length,2);
  for(const e of ['masters','rivals'] as const)assert.ok(list.find(n=>n.id===`campeao:${e}`)!.title.startsWith(x.name(bracket(e,c.competition).champion!)));
  for(const f of FILTERS)assert.ok(filtered(list,f.id,x.mine).length>0,f.id);
  assert.ok(list.every(n=>!/scrim|sal[aá]rio|caixa|cr[eé]dito|\bcr\b|energia|estrat[eé]gia|undefined|NaN/i.test(`${n.title} ${n.body} ${n.label}`)));
  assert.ok(list.every((n,i)=>!i||list[i-1].day>=n.day));assert.equal(frontPage(list)[0].kind,'campeao');assert.equal(new Set(frontPage(list)).size,4);
  for(const n of list.filter(v=>v.kind==='atleta')){
   const r=series.filter(s=>s.day===n.day).find(s=>seriesLines(s)!.some(l=>l.id===n.athlete))!;assert.ok(`${n.title} ${n.body}`.includes(String(seriesLines(r)!.find(l=>l.id===n.athlete)!.k)));
  }
 }
});
test('news: a friendly is public and a Scrim never is',()=>{
 const x=setup('north'),rival='N-T3-01',players=[...x.roster.map((id,i)=>({id,team:'A' as const,k:12+i,d:9})),...CATALOG.clubs[rival].map(id=>({id,team:'B' as const,k:5,d:14}))];
 const map={no:1,seed:1,attacker:'A' as const,a:13,b:6,directive:null,attack:[7,3] as [number,number],defense:[6,3] as [number,number],players,points:0};
 const of=(kind:'scrim'|'amistoso',status:any)=>({id:kind+status,kind,slot:rival,from:'manager' as const,created:5,date:5,status}),rec=(id:string)=>({id,mechanics:'m',engine:'e',repertory:'r',maps:[map]});
 const agenda={offers:null,invites:[of('scrim','concluido'),of('amistoso','concluido'),of('amistoso','cancelado')],matches:[rec('scrimconcluido'),rec('amistosoconcluido')]};
 const list=newsroom({competition:emptyCompetition(),agenda,mine:x.mine,name:x.name});
 assert.deepEqual(list.map(n=>n.id),['amistoso:amistosoconcluido']);assert.match(list[0].title,/Black Lynx vence DEAD SIGNAL em amistoso/);assert.equal(list[0].athlete,x.roster[4]);
});
test('locker room: win, defeat, bonus and next rival come from the recorded facts',async()=>{
 for(const win of [true,false]){
  const x=setup('south');let c=x.career;while(c.clock.day<15)c=(await nextDay(c,x.who,quick(x))).career;
  assert.equal(debrief(c.competition,c.finance,x.mine),null);
  c=(await settleOfficial(c,x.who,quick(x,id=>win?id!==x.mine&&scheduleOn(15,c.competition).some(f=>(f.a===x.mine&&f.b===id)||(f.b===x.mine&&f.a===id)):id===x.mine))).career;
  const d=debrief(c.competition,c.finance,x.mine)!;
  assert.equal(d.won,win);assert.deepEqual(d.score,win?[2,0]:[0,2]);assert.deepEqual(d.maps,win?['13–7','13–7']:['7–13','7–13']);assert.equal(d.bonus,win?800:0);
  assert.equal(d.athletes!.length,5);assert.ok(d.athletes!.every(a=>x.roster.includes(a.id)&&a.maps===2));assert.equal(d.next!.day,18);assert.equal(d.over,false);assert.match(d.place,/º lugar na conferência/);
 }
 for(const lose of [false,true]){
  const x=setup('north'),c=lose?await journey(x,quick(x,id=>id===x.mine)):await season('north'),d=debrief(c.competition,c.finance,x.mine)!;
  assert.match(d.place,/Masters|Rivals/);assert.equal(d.next,null);assert.equal(d.over,true);
 }
});
test('fast advance: same result as single days, stopping at invitations, bookings and official series',async()=>{
 const x=setup('north'),play=quick(x);let fast=x.career,writes=0;const stops:string[]=[];
 let single=x.career;
 for(let n=0;n<40&&fast.clock.day<30;n++){
  const from=fast.clock.day,r=await advanceToDecision(fast,x.who,play,async c=>{fast=c;writes++;});
  while(single.clock.day<fast.clock.day)single=(await nextDay(single,x.who,play)).career;
  assert.deepEqual(fast,single);assert.equal(r.days,fast.clock.day-from);stops.push(r.reason);
  const pending=decisionToday(fast);if(!pending)continue;
  if(/oficial/.test(pending)){assert.equal((await advanceToDecision(fast,x.who,play,async()=>{assert.fail();})).days,0);fast=(await settleOfficial(fast,x.who,play)).career;single=(await settleOfficial(single,x.who,play)).career;}
  else for(const i of fast.condition.agenda.invites)if(i.status==='recebido'){const go=(c:Career)=>({...c,condition:respond({condition:c.condition,day:c.clock.day,competition:c.competition,mine:x.mine,roster:x.roster,salt:x.who.salt},i.id,false).condition});fast=go(fast);single=go(single);}
 }
 assert.equal(writes,fast.clock.day-1);assert.ok(stops.some(s=>/convite/.test(s))&&stops.filter(s=>/partida oficial/.test(s)).length===5,stops.join(' | '));
 const c=fast,tired:Career={...c,condition:{...c.condition,athletes:{...c.condition.athletes,[x.roster[0]]:{energy:40,xp:Array(8).fill(0),up:Array(8).fill(0),agents:{}}}}};
 assert.match(alertAfter(c,tired,x.who)!,/energia baixa/);
 assert.match(alertAfter(c,{...c,finance:{...c.finance,balance:-1}},x.who)!,/caixa negativo/);
 assert.match(alertAfter(c,{...c,clock:{...c.clock,day:58},finance:{...c.finance,commercial:{principal:'none',ai:{}},balance:1,ledger:c.finance.ledger.map(e=>e.kind==='capital'?{...e,amount:e.amount-c.finance.balance+1}:e)}},x.who)!,/folha de amanhã/);
});
test('fast advance: refusing invitations is a choice of the manager and only refuses',async()=>{
 const x=setup('south'),play=quick(x);let c=x.career;
 const r=await advanceToDecision(c,x.who,play,async n=>{c=n;},true);
 assert.equal(c.clock.day,15);assert.match(r.reason,/partida oficial/);assert.ok(r.declined>0);
 assert.equal(c.condition.agenda.invites.filter(i=>i.status==='recusado').length,r.declined);assert.ok(!c.condition.agenda.invites.some(i=>i.status==='recebido'||i.status==='confirmado'));
 assert.equal(c.finance.balance,x.career.finance.balance);assert.doesNotThrow(()=>decodeSave(saved(x,c)));
});
test('repertory 2: every club mixes strategies, keeps a style and a started match keeps its repertory',()=>{
 assert.equal(repertoryOf('provisional-1'),PROVISIONAL);assert.equal(repertoryOf('provisional-2'),MIXED);assert.equal(repertoryOf('adaptive-3'),ADAPTIVE_3);assert.equal(repertoryOf('adaptive-4'),REPERTORY);
 assert.deepEqual(MIXED.plan('N-T3-01','A',3,'m'),MIXED.plan('N-T3-01','A',3,'m'));
 for(const f of FOUNDERS){
  const n=4000,own=PROVISIONAL.plan(f.slot,'A',0),plans=Array.from({length:n},(_,i)=>MIXED.plan(f.slot,'A',i%24,`m${i/24|0}`)),share=(k:'attack'|'defense'|'site',v:string)=>plans.filter(p=>p[k]===v).length/n;
  for(const [k,all] of [['attack',{fast:.2,control:.2,split:.35,feint:.25}],['defense',{balanced:.4,aggressive:.2,retake:.1,reading:.3}]] as const)
   for(const [v,s] of Object.entries(all))assert.ok(Math.abs(share(k,v)-(s*.75+(own[k]===v?.25:0)))<.035,`${f.slot} ${v}`);
  assert.ok(Math.abs(share('site','A')-.5)<.035);
 }
});
test('round of the day: the same results in any number of lanes, as one series after the other',async()=>{
 const x=setup('north'),fx=fixturesOnDay(15).slice(0,3),run=inPage(x.org,x.roster),one=await playRound(fx,emptyCondition(),x.org,x.roster,[run]);
 let c=emptyCondition();const line=[];for(const f of fx){const s=playOfficial(f,x.org,x.roster,REPERTORY,c);line.push(s.result);c=s.condition;}
 assert.deepEqual(one,{results:line,condition:c});
 // Lanes that finish out of order.
 const late=(ms:number)=>async(...a:Parameters<typeof run>)=>{const r=await run(...a);await new Promise(n=>setTimeout(n,ms));return r;};
 assert.deepEqual(await playRound(fx,emptyCondition(),x.org,x.roster,[late(60),late(1),late(20)]),one);
 await assert.rejects(playRound([fx[0],fx[0]],emptyCondition(),x.org,x.roster,[run]),/duas séries/);
});
