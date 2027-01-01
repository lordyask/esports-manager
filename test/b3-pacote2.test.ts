import test from 'node:test';
import assert from 'node:assert/strict';
import {ATHLETES,CATALOG} from '../lib/b3/catalog.ts';
import {marketFor} from '../lib/b3/market.ts';
import {automaticBuys} from '../lib/game.ts';
import {confirmOrganization,emptyDraft,FOUNDERS,replacedSlot} from '../lib/b3/organization.ts';
import type {Conference} from '../lib/b3/countries.ts';
import {competitionProblem,nextFor,scheduleOn} from '../lib/b3/circuit.ts';
import {energyOf,vital} from '../lib/b3/condition.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {signPrincipal} from '../lib/b3/commercial.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {decodeSave,emptyData,encodeSave,newProgress} from '../lib/b3/save.ts';
import type {Data} from '../lib/b3/save.ts';
import {settleOfficial} from '../lib/b3/advance.ts';
import type {Career,Play,Who} from '../lib/b3/advance.ts';
import {playOfficial} from '../lib/b3/series.ts';
import {playRound,inPage} from '../lib/b3/round.ts';
import {REPERTORY} from '../lib/b3/repertory.ts';
import {shownBy} from '../lib/b3/engine-adapter.ts';
import {debrief} from '../lib/b3/debrief.ts';
import {newsroom} from '../lib/b3/news.ts';
import {decisiveAttacker} from '../lib/b3/overtime.ts';
import {command,mapNo,outcome,resume,rivalOf,seriesOver,seriesScore,simulateMapRest,simulateSeriesRest,startLive,withSlots,slotsOf} from '../lib/b3/official.ts';
import type {Seat} from '../lib/b3/official.ts';
import type {Live,Order} from '../lib/b3/live.ts';
import {attackingNow,roundStory} from '../lib/b3/match-experience.ts';
import type {Run} from '../lib/b3/match-experience.ts';

const setup=(conf:Conference)=>{
 const org=confirmOrganization({...emptyDraft(),step:'review',conference:conf,country:conf==='north'?'us':'br',name:'Black Lynx',tag:'blx'});
 const roster=marketFor(CATALOG,conf).free.slice(3,8),mine=replacedSlot(conf),name=(id:string)=>id===mine?org.name:FOUNDERS.find(f=>f.slot===id)?.name??id;
 const books=openFinance(roster.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)}))),finance=signPrincipal({...books,commercial:{principal:'pending',ai:{}}},'skx',conf),p=newProgress(org);
 const career:Career={clock:{day:15,resolved:[]},inbox:p.inbox!,competition:p.competition!,condition:p.condition!,finance},who:Who={me:{id:mine,conf,name},roster,salt:`${org.name}|${org.tag}`};
 return {org,roster,mine,name,career,who};
};
type X=ReturnType<typeof setup>;
const seat=(x:X,c=x.career):Seat=>({fixture:nextFor(x.mine,c.clock.day,c.competition)!,org:x.org,roster:x.roster,mine:x.mine,condition:c.condition});
const data=(x:X,c:Career,live:Live|null=null):Data=>({...emptyData(),organization:x.org,market:{catalog:CATALOG.id,selection:[],roster:[...x.roster]},...c,live});
/** Same choices the club makes alone. */
const usual=(s:Seat,l:Live,run:Run):Order=>{const p=REPERTORY.plan(s.mine,'A',run.session.state.rounds,`${s.fixture.id}:M${mapNo(l)}`,shownBy(run.session,'B'));return {attack:p.attack,defense:p.defense,site:p.site,...(p.expect?{expect:p.expect}:{}),eco:automaticBuys(run.session) as Order['eco']};};
const own:Order={attack:'split',defense:'reading',site:'B',eco:'semi'};
const sides=(['north','south'] as const).flatMap(conf=>[0,1,2,3,4].map(r=>({conf,day:[15,18,21,24,27][r]})));
const find=(asFirst:boolean)=>{for(const {conf,day} of sides){const x=setup(conf),f=scheduleOn(day,x.career.competition).find(g=>(asFirst?g.a:g.b)===x.mine);if(f){const c={...x.career,clock:{day,resolved:[]}};return {x,c,s:{...seat(x,c),fixture:f}};}}throw new Error('no fixture');};

test('with the usual plans, a club listed first gets exactly the automatic series: maps, numbers, energy and XP',()=>{
 const {x,s}=find(true),auto=playOfficial(s.fixture,x.org,x.roster,REPERTORY,s.condition);
 let l=startLive(s),run=resume(s,l).run;
 while(!seriesOver(l)){if(run.done)run=resume(s,l).run;({live:l,run}=command(s,l,run,usual(s,l,run)));}
 const got=outcome(s,l);
 assert.deepEqual(got.result.maps.map(({manual,...m})=>m),auto.result.maps);assert.equal(got.result.winner,auto.result.winner);assert.deepEqual(got.condition,auto.condition);
 assert.ok(got.result.maps.every(m=>m.manual===m.a+m.b));
});
test('simulating the rest of a series nobody commanded is also the automatic series, and is not marked as commanded',async()=>{
 const {x,s}=find(true),auto=playOfficial(s.fixture,x.org,x.roster,REPERTORY,s.condition),l=startLive(s);
 const got=outcome(s,await simulateSeriesRest(s,l,resume(s,l).run));
 assert.deepEqual(got.result,auto.result);assert.deepEqual(got.condition,auto.condition);
});
test('a club listed second plays from its own side and the record keeps the order of the fixture',async()=>{
 const {x,s}=find(false),t=s.fixture;assert.equal(rivalOf(s),t.a);
 let l=startLive(s),run=resume(s,l).run;
 assert.equal(attackingNow(run),'B','the first club attacks first, so the manager defends');
 const before=run.session.profiles.filter(p=>p.team==='A').map(p=>p.id.slice(2)).sort();assert.deepEqual(before,[...x.roster].sort());
 assert.equal(run.session.state.decider?.attacking,decisiveAttacker(run.session.seed)==='A'?'B':'A');
 const r=command(s,l,run,own);l=r.live;run=r.run;
 const end=await simulateMapRest(s,l,run),m=end.live.done[0];
 assert.equal(m.b,end.run.score.mine);assert.equal(m.a,end.run.score.opp);assert.equal(m.attacker,'A');assert.equal(m.manual,1);
 assert.deepEqual(m.players!.slice(5).map(p=>p.id),[...x.roster]);assert.ok(m.players!.slice(5).every(p=>p.team==='B'));
 assert.equal(m.players!.slice(5).reduce((n,p)=>n+p.k,0),Object.entries(end.run.stats).filter(([k])=>k.startsWith('A:')).reduce((n,[,v])=>n+v.k,0));
 const score=seriesScore(s,end.live);assert.deepEqual(score,m.b>m.a?{mine:1,opp:0}:{mine:0,opp:1});
});
test('reloading rebuilds the same round from the save and the same order always gives the same result',()=>{
 const {x,c,s}=find(true);let l=startLive(s),run=resume(s,l).run;
 const at=Object.fromEntries(x.roster.map(id=>[id,'B' as const]));
 for(let i=0;i<14;i++)({live:l,run}=command(s,l,run,i%2?{...own,at}:own));
 const loaded=decodeSave(encodeSave(data(x,c,l),'t')).data.live!;assert.deepEqual(loaded,l);
 const again=resume(s,loaded);assert.equal(again.restarted,false);assert.deepEqual(again.run.session,run.session);assert.deepEqual(again.run.stats,run.stats);
 assert.deepEqual(command(s,loaded,again.run,own).live,command(s,l,run,own).live);
});
test('an update of the rules in the middle of a map restarts only that map; finished maps are kept',async()=>{
 const {s}=find(true);let l=startLive(s);({live:l}=await simulateMapRest(s,l,resume(s,l).run));
 const r=command(s,l,resume(s,l).run,own),old={...r.live,mechanics:'older'},back=resume(s,old);
 assert.equal(back.restarted,true);assert.deepEqual(back.live.done,l.done);assert.equal(back.run.history.length,0);assert.equal(back.live.orders.length,0);
 assert.equal(resume(s,{...r.live,history:r.live.history==='V'?'D':'V'}).restarted,true,'a history that does not match is never accepted');
});
test('the career never depends on the match in progress: invalid, foreign or already settled ones are dropped',()=>{
 const {x,c,s}=find(true),l=command(s,startLive(s),resume(s,startLive(s)).run,own).live,load=(v:any)=>decodeSave(encodeSave(data(x,c,v),'t')).data;
 assert.ok(load(l).live);
 for(const bad of [{...l,day:1},{...l,history:''},{...l,slots:l.slots.slice(1)},{...l,slots:l.slots.map(q=>({...q,agent:l.slots[0].agent}))},{...l,orders:[{...own,attack:'x'}]},{...l,orders:[{...own,at:{nobody:'A'}}]},5]){const d=load(bad);assert.equal(d.live,null);assert.equal(d.clock!.day,c.clock.day);}
 const {live,...without}=data(x,c);void live;assert.equal(decodeSave(encodeSave(without as Data,'t')).data.live,null,'saves of the previous version open');
});
test('line-up: editable before the first round of a map, fixed after it, and the agents reach the engine',()=>{
 const {s}=find(true),l=startLive(s),slots=slotsOf(s,l),swap=slots.map((q,i)=>i===0?{...q,agent:slots[1].agent}:i===1?{...q,agent:slots[0].agent}:q),n=withSlots(l,swap),run=resume(s,n).run;
 assert.equal(run.session.profiles.find(p=>p.id===`A:${slots[0].athlete.id}`)!.agent,slots[1].agent);
 assert.throws(()=>withSlots(command(s,n,run,own).live,slots),/já começou/);
});
test('settling writes the manager series with the others of the day, once, with one bonus at most',async()=>{
 const {x,c,s}=find(true),l=await simulateSeriesRest(s,command(s,startLive(s),resume(s,startLive(s)).run,own).live,command(s,startLive(s),resume(s,startLive(s)).run,own).run),mine=outcome(s,l);
 let asked:string[]=[];const play:Play=(fx,start)=>{asked=fx.map(f=>f.id);return playRound(fx,start,x.org,x.roster,[inPage(x.org,x.roster)]);};
 // Earlier rounds are needed only for the save check, so the first official day is used for it.
 const {career}=await settleOfficial(c,x.who,play,mine);
 assert.ok(!asked.includes(s.fixture.id));assert.equal(career.competition.results.length,6);assert.deepEqual(career.competition.results.find(r=>r.id===s.fixture.id),mine.result);
 if(c.clock.day===15)assert.equal(competitionProblem(career.competition,15,career.clock.resolved),null);
 for(const id of x.roster){assert.equal(energyOf(career.condition,id),100-10*l.done.length);assert.ok(vital(career.condition,id).xp.some(v=>v>0));}
 const other=career.competition.results.find(r=>r.id!==s.fixture.id)!;assert.ok(energyOf(career.condition,CATALOG.clubs[other.a]?.[0]??x.roster[0])<100);
 const won=mine.result.winner===x.mine;assert.equal(career.finance.ledger.length-c.finance.ledger.length,won?1:0);
 await assert.rejects(settleOfficial(career,x.who,play,mine),/já foi registrada/);
 const d=debrief(career.competition,career.finance,x.mine)!;assert.equal(d.mode,'mista');assert.equal(d.athletes!.length,5);
 assert.match(career.inbox.find(m=>m.id===`res:${s.fixture.id}`)!.body,/comandada por você/);
 const text=JSON.stringify(newsroom({competition:career.competition,agenda:career.condition.agenda,mine:x.mine,name:x.name}));assert.ok(!/comandad|Execução|Leitura|estratégia/i.test(text),'strategy stays private');
});
test('round summary: facts come from the events and never claim a cause',()=>{
 const {s}=find(true);let l=startLive(s),run=resume(s,l).run;const seen=new Set<string>();
 for(let i=0;i<24&&!run.done;i++){
  const prior=run,r=command(s,l,run,i%3?own:{...own,attack:'fast',eco:'full'});l=r.live;run=r.run;
  const f=roundStory(run,r.replay);assert.ok(f.text.length>8);seen.add(f.kind);assert.ok(!/porque|graças|causou|por causa/i.test(f.text));
  if(f.kind==='multi')assert.ok(r.replay.tally.filter(t=>t.killer===f.who).length>=3);
  if(f.kind==='plant')assert.ok(r.replay.plants.length);
  assert.equal(run.history.length,prior.history.length+1);
 }
 assert.ok(seen.size>=2,[...seen].join());
});
