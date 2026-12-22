import {emptyCondition} from '../lib/b3/condition.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {marketFor} from '../lib/b3/market.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {confirmOrganization,emptyDraft,FOUNDERS,replacedSlot} from '../lib/b3/organization.ts';
import {clubIds,emptyCompetition,fixtures,fixturesOnDay,seriesWinner,standings} from '../lib/b3/standings.ts';
import type {Competition,CupResult,SeriesResult} from '../lib/b3/standings.ts';
import {MR_DAYS,SF_DAY,FINAL_DAY,REGIONAL_TB_DAY,bracket,competitionProblem,confirmation,phase,phaseFixtures,played,regional,scheduleOn} from '../lib/b3/circuit.ts';
import type {AnyFixture} from '../lib/b3/circuit.ts';
import {advanceDay,blocker,newClock,recordDay} from '../lib/b3/clock.ts';
import type {Clock,Message,Me} from '../lib/b3/clock.ts';
import {decodeSave,emptyData,encodeSave,newProgress,SAVE_SCHEMA} from '../lib/b3/save.ts';
import {sha256} from '../src/hash.ts';

const org=confirmOrganization({...emptyDraft(),step:'review',conference:'north',country:'us',name:'Black Lynx',tag:'blx'});
const roster=marketFor(CATALOG,'north').free.slice(3,8);
const me:Me={id:replacedSlot('north'),conf:'north',name:id=>id===replacedSlot('north')?org.name:FOUNDERS.find(f=>f.slot===id)?.name??id};
const fin=()=>openFinance(roster.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)})));
/** Synthetic 2–0 with the same round score every time, so ties can be built on purpose. */
const fake=(f:AnyFixture,winner:string,lose=7):any=>{
 const aw=winner===f.a,m=(no:number)=>({no,seed:no,attacker:(no%2?'A':'B') as 'A'|'B',a:aw?13:lose,b:aw?lose:13});
 const maps=[m(1),m(2)];return {...f,maps,winner:seriesWinner(maps,f.a,f.b),engine:'t',repertory:'t',human:f.a===me.id||f.b===me.id};
};
/** Every regional pair: the club earlier in `strength` wins, except the listed upsets. */
function league(upsets:[string,string][]=[]){
 const out:SeriesResult[]=[];
 for(const c of ['north','south'] as const){
  const ids=clubIds(c);
  for(const f of fixtures(c)){
   const up=upsets.find(([w,l])=>(w===f.a&&l===f.b)||(w===f.b&&l===f.a));
   out.push(fake(f,up?up[0]:ids.indexOf(f.a)<ids.indexOf(f.b)?f.a:f.b));
  }
 }
 return out;
}
/** Plays the whole journey with synthetic results and returns everything that happened. */
function journey(results:SeriesResult[],pick:(f:AnyFixture)=>string){
 let clock:Clock=newClock(),comp:Competition=emptyCompetition(),finance=fin(),inbox:Message[]=newProgress(org).inbox!;const days:{day:number;n:number}[]=[];
 const leagueWinner=new Map(results.map(r=>[r.id,r.winner]));
 for(;;){
  if(blocker(clock,comp)){
   const done=played(comp),fx=scheduleOn(clock.day,comp).filter(f=>!done.has(f.id));
   const got=fx.map(f=>fake(f,leagueWinner.get(f.id)??pick(f)));
   const r=recordDay(clock,comp,got,me);clock=r.clock;comp=r.competition;inbox=[...inbox,...r.messages];days.push({day:clock.day,n:fx.length});
  }
  const a=advanceDay(clock,finance,inbox,comp,me);if(!a.ok)break;
  clock=a.clock;comp=a.competition;finance=a.finance;inbox=a.inbox;
 }
 return {clock,comp,finance,inbox,days};
}
const save=(j:ReturnType<typeof journey>)=>encodeSave({...emptyData(),organization:org,market:{catalog:CATALOG.id,selection:[],roster},finance:j.finance,clock:j.clock,inbox:j.inbox,competition:j.comp,condition:emptyCondition()},'t');
const byId=(f:AnyFixture)=>f.a<f.b?f.a:f.b;

test('circuit: without ties the season runs regional → Masters and Rivals → semifinals → finals',()=>{
 const j=journey(league(),byId);
 assert.equal(j.clock.day,71);
 assert.equal(j.comp.results.length,30);
 const count=(st:string)=>j.comp.cup.filter(r=>r.stage===st).length;assert.deepEqual([count('mr'),count('sf'),count('f')],[18,4,2]);
 const tbDays=new Set(j.comp.cup.filter(r=>r.stage==='tb').map(r=>r.day));
 assert.deepEqual(j.days.map(d=>d.day).filter(d=>!tbDays.has(d)),[15,18,21,24,27,...MR_DAYS,SF_DAY,FINAL_DAY]);
 assert.ok([...tbDays].every(d=>d>MR_DAYS[2]&&d<SF_DAY),'identical synthetic scores also tie the event tables, settled before the semifinals');
 assert.ok(bracket('masters',j.comp).champion&&bracket('rivals',j.comp).champion);
 assert.ok(j.inbox.some(m=>m.id==='champ:masters'));
 assert.equal(competitionProblem(j.comp,j.clock.day,j.clock.resolved),null);
 assert.deepEqual(decodeSave(save(j)).data.competition,j.comp,'the whole season survives a save round trip');
});
test('circuit: interconference rounds pair the seeds as regulated and never repeat a club in a day',()=>{
 const j=journey(league(),byId),n=confirmation('north',j.comp)!,s=confirmation('south',j.comp)!,fx=phaseFixtures('masters',j.comp);
 assert.deepEqual(fx.filter(f=>f.round===1).map(f=>[f.a,f.b]),[[s.masters[0],n.masters[2]],[s.masters[1],n.masters[1]],[s.masters[2],n.masters[0]]]);
 assert.equal(new Set(fx.map(f=>[f.a,f.b].sort().join())).size,9);
 for(const d of MR_DAYS){const clubs=scheduleOn(d,j.comp).flatMap(f=>[f.a,f.b]);assert.equal(clubs.length,12);assert.equal(new Set(clubs).size,12);}
 const rows=phase('masters',j.comp)!.order!,sf=bracket('masters',j.comp).semis;
 assert.deepEqual(sf.map(f=>[f.a,f.b]),[[rows[0],rows[3]],[rows[1],rows[2]]]);
});
test('tiebreak: a three-way tie across 3rd/4th plays one mini round robin and always ends',()=>{
 const [a,b,c,d,e,f]=clubIds('north');
 // a and b on top; c, d, e beat each other in a circle and all beat f: identical series, maps and rounds.
 const results=league([[e,c]]);
 const comp:Competition={results,cup:[],confirmed:{}},t=regional('north',comp)!;
 assert.equal(t.order,null);assert.deepEqual([...new Set(t.fixtures.flatMap(x=>[x.a,x.b]))].sort(),[c,d,e]);
 assert.equal(t.fixtures.length,3);assert.deepEqual(t.fixtures.map(x=>x.day),[REGIONAL_TB_DAY,REGIONAL_TB_DAY+1,REGIONAL_TB_DAY+2]);
 assert.equal(confirmation('north',comp),null,'no classification before the extra series');
 assert.ok(confirmation('south',comp),'the other conference is not held back');
 // decided inside the mini round robin
 const j=journey(results,byId);
 assert.equal(j.comp.cup.filter(r=>r.stage==='tb'&&r.group==='north').length,3);
 assert.deepEqual(j.comp.confirmed.north!.table,[a,b,c,d,e,f]);assert.equal(j.comp.confirmed.north!.unresolved,false);
 assert.ok(j.inbox.some(m=>m.id==='tb:north'&&/Série extra BO3 a partir de 29\/01/.test(m.body)));
 assert.equal(j.clock.day,71);assert.equal(competitionProblem(j.comp,71,j.clock.resolved),null);
 // the mini round robin ties again (a perfect circle): the ladder settles it, with no second round robin
 const cycle=(x:AnyFixture)=>{const p=[x.a,x.b];return p.includes(c)&&p.includes(d)?c:p.includes(d)&&p.includes(e)?d:p.includes(e)&&p.includes(c)?e:byId(x);};
 const k=journey(results,x=>x.id.includes('again')?byId(x):x.stage==='tb'?cycle(x):byId(x));
 const tb=k.comp.cup.filter(r=>r.stage==='tb'&&r.group==='north');
 assert.equal(tb.length,5);assert.equal(tb.filter(r=>r.id.includes(':again:')).length,2);
 assert.ok(k.comp.confirmed.north!.table.length===6&&k.comp.confirmed.north!.unresolved===false);
 assert.equal(k.clock.day,71);assert.equal(competitionProblem(k.comp,71,k.clock.resolved),null);
 assert.deepEqual(decodeSave(save(k)).data.competition,k.comp);
});
test('tiebreak: a tie that changes nobody’s destination plays no extra series',()=>{
 const [a,b,c]=clubIds('north');
 // a, b, c in a circle, all above the other three: positions 1–3 all go to Masters.
 const comp:Competition={results:league([[c,a]]),cup:[],confirmed:{}},t=regional('north',comp)!;
 assert.equal(standings('north',comp.results).filter(r=>r.tied).length,3);
 assert.deepEqual(t.fixtures,[]);assert.ok(t.order);assert.deepEqual([...t.order.slice(0,3)].sort(),[a,b,c]);
 assert.equal(confirmation('north',comp)!.unresolved,true);
});
test('circuit integrity: a missing, altered or invented extra series is refused',()=>{
 const j=journey(league([[clubIds('north')[4],clubIds('north')[2]]]),byId),n=j.clock.day,res=j.clock.resolved;
 const bad=(cup:CupResult[],re:RegExp)=>assert.match(competitionProblem({...j.comp,cup},n,res)??'',re);
 bad(j.comp.cup.slice(1),/incompleta|sem resultado/);
 bad([...j.comp.cup,{...j.comp.cup[0],id:'masters:R9:x:y'}],/incompleta|desconhecida/);
 bad(j.comp.cup.map((r,i)=>i?r:{...r,stage:'f'}),/não corresponde/);
 bad(j.comp.cup.map((r,i)=>i?r:{...r,winner:r.winner===r.a?r.b:r.a}),/Vencedor/);
});
test('schema 11 career migrates with an empty cup record',()=>{
 const results=fixturesOnDay(15).map(f=>fake(f,f.a));
 const old={draft:null,organization:org,market:{catalog:CATALOG.id,selection:[],roster},finance:fin(),clock:{day:15,resolved:[15]},inbox:newProgress(org).inbox,competition:{results,confirmed:{}}};
 const env=JSON.stringify({format:'ttt-save',schema:11,build:'t',digest:sha256(JSON.stringify(old)),data:old});
 const m=decodeSave(env).data;assert.equal(SAVE_SCHEMA,17);assert.deepEqual(m.competition,{results,cup:[],confirmed:{}});
});
test('tiebreak: event tables are settled before the semifinals and head-to-head is ignored across groups',()=>{
 const j=journey(league(),byId);
 for(const e of ['masters','rivals'] as const){
  const t=phase(e,j.comp)!;assert.ok(t.order&&t.order.length===6);
  for(const f of t.fixtures)assert.ok(f.day>MR_DAYS[2]&&f.day<SF_DAY);
  assert.equal(new Set(bracket(e,j.comp).semis.flatMap(f=>[f.a,f.b])).size,4);
 }
});
