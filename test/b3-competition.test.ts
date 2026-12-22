import {emptyCondition} from '../lib/b3/condition.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {marketFor} from '../lib/b3/market.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {confirmOrganization,emptyDraft,FOUNDERS,replacedSlot} from '../lib/b3/organization.ts';
import {allFixtures,clubIds,emptyCompetition,fixtures,fixturesOnDay,seriesWinner,standings,ROUND_DAYS} from '../lib/b3/standings.ts';
import type {Fixture,SeriesResult} from '../lib/b3/standings.ts';
import {competitionProblem,confirmation} from '../lib/b3/circuit.ts';
import {advanceDay,blocker,newClock,recordDay} from '../lib/b3/clock.ts';
import type {Clock,Me} from '../lib/b3/clock.ts';
import {PROVISIONAL} from '../lib/b3/repertory.ts';
import type {PlanProvider} from '../lib/b3/repertory.ts';
import {playSeries} from '../lib/b3/series.ts';
import {decodeSave,emptyData,encodeSave,newProgress} from '../lib/b3/save.ts';
import {sha256} from '../src/hash.ts';

const org=confirmOrganization({...emptyDraft(),step:'review',conference:'north',country:'us',name:'Black Lynx',tag:'blx'});
const roster=marketFor(CATALOG,'north').free.slice(3,8);
const me:Me={id:replacedSlot('north'),conf:'north',name:id=>id===replacedSlot('north')?org.name:FOUNDERS.find(f=>f.slot===id)?.name??id};
const fin=()=>openFinance(roster.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)})));
/** A synthetic but well-formed 2–0 result in which `winner` side wins; used to test tables without paying for the simulation. */
const fake=(f:Fixture,aWins:boolean,ra=13,rb=7,maps=2):SeriesResult=>{
 const m=(no:number,aw:boolean)=>({no,seed:no,attacker:(no%2?'A':'B') as 'A'|'B',a:aw?ra:rb,b:aw?rb:ra});
 const list=maps===2?[m(1,aWins),m(2,aWins)]:[m(1,aWins),m(2,!aWins),m(3,aWins)];
 return {id:f.id,conf:f.conf,round:f.round,day:f.day,a:f.a,b:f.b,maps:list,winner:seriesWinner(list,f.a,f.b),engine:'t',repertory:'t',human:f.a===me.id||f.b===me.id};
};

test('fixtures: 12 persistent IDs, both NIGHTFALL, 30 series, every pair once, no club twice in a round, stable',()=>{
 assert.equal(allFixtures().length,30);
 const ids=[...clubIds('north'),...clubIds('south')];assert.equal(new Set(ids).size,12);
 assert.ok(ids.includes('N-T3-02')&&ids.includes('S-T3-01'));
 for(const c of ['north','south'] as const){
  const fx=fixtures(c);assert.equal(fx.length,15);
  const pairs=new Set(fx.map(f=>[f.a,f.b].sort().join('|')));assert.equal(pairs.size,15);
  for(let r=1;r<=5;r++){const day=fx.filter(f=>f.round===r),used=day.flatMap(f=>[f.a,f.b]);assert.equal(day.length,3);assert.equal(new Set(used).size,6);assert.ok(day.every(f=>f.day===ROUND_DAYS[r-1]));}
  for(const id of clubIds(c))assert.equal(fx.filter(f=>f.a===id||f.b===id).length,5);
 }
 assert.deepEqual(fixtures('north'),fixtures('north'));
 assert.equal(fixturesOnDay(15).length,6);assert.equal(fixturesOnDay(16).length,0);
});
test('standings: wins first; head-to-head among the tied; then map, round difference and round %',()=>{
 const [a,b,c,d,e,f]=clubIds('north');const fx=fixtures('north');
 const find=(x:string,y:string)=>fx.find(q=>(q.a===x&&q.b===y)||(q.a===y&&q.b===x))!;
 const win=(w:string,l:string,ra=13,rb=7,maps=2)=>{const q=find(w,l);return fake(q,q.a===w,ra,rb,maps);};
 // a, b and c all finish with 2 series wins; head-to-head is a>b, b>c, c>a (a cycle) → falls to map difference
 const res=[win(a,b,13,7,3),win(b,c),win(c,a),win(a,d),win(b,e),win(c,f)];
 const t=standings('north',res);
 assert.equal(t[0].wins,2);assert.deepEqual(t.slice(0,3).map(r=>r.id).sort(),[a,b,c].sort());
 // head-to-head resolves a two-way tie: x beat y directly
 const t2=standings('north',[win(a,b),win(b,c),win(c,d),win(d,a)].slice(0,2));
 assert.equal(t2[0].id,a);// a and b both have one win; a beat b head-to-head
 assert.equal(t2.find(r=>r.id===a)!.rank,1);assert.equal(t2.find(r=>r.id===b)!.rank,2);
 // nothing played: everyone shares first
 const none=standings('north',[]);assert.ok(none.every(r=>r.rank===1&&r.tied));
});
test('standings: round difference and a persistent tie becomes a shared position (no draw, no silent tiebreak)',()=>{
 const [a,b,c,d]=clubIds('north');const fx=fixtures('north');
 const q1=fx.find(q=>(q.a===a&&q.b===c)||(q.a===c&&q.b===a))!,q2=fx.find(q=>(q.a===b&&q.b===d)||(q.a===d&&q.b===b))!;
 // a and b each beat a different opponent with the same maps; a by more rounds
 const t=standings('north',[fake(q1,q1.a===a,13,2),fake(q2,q2.a===b,13,11)]);
 assert.equal(t[0].id,a);assert.equal(t[1].id,b);
 const same=standings('north',[fake(q1,q1.a===a,13,7),fake(q2,q2.a===b,13,7)]);
 assert.equal(same[0].rank,1);assert.ok(same[0].tied&&same[1].tied);assert.equal(same[1].rank,1);
});
test('playSeries: BO3 on the existing engine, deterministic per fixture, recording engine and repertory',()=>{
 const f=fixtures('north')[0];
 const x=playSeries(f,org,roster,PROVISIONAL),y=playSeries(f,org,roster,PROVISIONAL);
 assert.deepEqual(x,y);assert.ok(x.maps.length===2||x.maps.length===3);
 assert.equal(x.repertory,'provisional-1');assert.match(x.engine,/\d/);
 assert.equal(competitionProblem({cup:[],results:[x],confirmed:{}},15,[]),'Rodada incompleta.');
});
test('a day settles only with all six series; results are kept and the clock moves on',()=>{
 let clock:Clock={day:15,resolved:[]},comp=emptyCompetition();
 const provider:PlanProvider=PROVISIONAL;
 const results=fixturesOnDay(15).map(f=>playSeries(f,org,roster,provider));
 assert.equal(results.length,6);assert.equal(blocker(clock)?.id,'challenger-1');
 assert.throws(()=>recordDay(clock,comp,results.slice(1),me),/incompletos/);
 const done=recordDay(clock,comp,results,me);
 assert.deepEqual(done.clock.resolved,[15]);assert.equal(done.competition.results.length,6);
 assert.match(done.messages[0].title,/(Vitória|Derrota) na 1ª rodada/);assert.match(done.messages[0].body,/provisório/);
 assert.throws(()=>recordDay(done.clock,done.competition,results,me),/já foi concluído/);
 assert.equal(blocker(done.clock),null);
 // the save keeps them; reopening neither duplicates nor changes anything
 const data={...emptyData(),organization:org,market:{catalog:CATALOG.id,selection:[],roster},finance:fin(),clock:done.clock,inbox:newProgress(org).inbox!,competition:done.competition,condition:emptyCondition()};
 const back=decodeSave(encodeSave(data,'t')).data;assert.deepEqual(back.competition,done.competition);
 // a later change of repertory never touches stored results
 const other:PlanProvider={id:'other-9',plan:(c,s,r)=>({attack:'fast',defense:'reading',site:r%2?'A':'B'})};
 const next=playSeries(fixturesOnDay(18)[0],org,roster,other);assert.equal(next.repertory,'other-9');
 assert.deepEqual(done.competition.results,results);
});
test('28/01: top 3 → Masters, 4th–6th → Rivals, frozen in the save; no confirmation before all 30 series exist',()=>{
 const all=allFixtures().map((f,i)=>fake(f,i%2===0,13,5+(i%6)));
 const at27:Clock={day:27,resolved:[15,18,21,24,27]};
 const early=advanceDay(at27,fin(),newProgress(org).inbox!,{cup:[],results:all.slice(0,29),confirmed:{}},me);
 assert.ok(early.ok);assert.equal(early.ok&&early.competition.confirmed.south,undefined,'a conference with a missing series is not confirmed');
 const r=advanceDay(at27,fin(),newProgress(org).inbox!,{cup:[],results:all,confirmed:{}},me);assert.ok(r.ok);if(!r.ok)return;
 for(const c of ['north','south'] as const){const k=r.competition.confirmed[c]!;assert.equal(k.table.length,6);assert.deepEqual(k.masters,k.table.slice(0,3));assert.deepEqual(k.rivals,k.table.slice(3));assert.deepEqual(k,confirmation(c,{results:all,cup:[],confirmed:{}}));}
 assert.ok(r.inbox.some(m=>m.id==='class:confirmed'&&/lugar na Challenger League North/.test(m.body)));
 // already confirmed: advancing again keeps it
 const again=advanceDay({day:28,resolved:[15,18,21,24,27]},fin(),r.inbox,r.competition,me);assert.ok(again.ok&&JSON.stringify(again.competition.confirmed)===JSON.stringify(r.competition.confirmed));
 assert.equal(competitionProblem(r.competition,28,[15,18,21,24,27]),null);
});
test('competition integrity: tampering is refused',()=>{
 const f=fixtures('north')[0],good=fake(f,true);
 const day15=fixturesOnDay(15).map(x=>fake(x,true));
 assert.equal(competitionProblem({cup:[],results:day15,confirmed:{}},16,[15]),null);
 const bad=(c:any,day:number,res:number[],re:RegExp)=>assert.match(competitionProblem(c,day,res)??'',re);
 bad({cup:[],results:[...day15,day15[0]],confirmed:{}},16,[15],/repetida/);
 bad({cup:[],results:day15.slice(1),confirmed:{}},16,[15],/incompleta/);
 bad({cup:[],results:[{...good,a:'N-T3-99'}],confirmed:{}},15,[],/desconhecida|corresponde/);
 bad({cup:[],results:[{...good,winner:good.b}],confirmed:{}},15,[],/Vencedor/);
 bad({cup:[],results:[{...good,maps:[{...good.maps[0],a:5,b:6}]}],confirmed:{}},15,[],/Mapa|Mapas/);
 bad({cup:[],results:[{...good,maps:[good.maps[0],good.maps[1],{...good.maps[1],no:3}]}],confirmed:{}},15,[],/Placar|Terceiro/);
 bad({cup:[],results:day15,confirmed:{}},14,[],/ainda não alcançado/);
 bad({cup:[],results:[],confirmed:{north:{table:[],masters:[],rivals:[],unresolved:false}}},20,[],/antes da hora/);
 bad({cup:[],results:[],confirmed:{}},40,[38],/sem resultado/);
});
test('schema 10 career migrates to the current schema with an empty competition; digest and schema checks remain',()=>{
 const old={draft:null,organization:org,market:{catalog:CATALOG.id,selection:[],roster},finance:fin(),clock:{day:3,resolved:[]},inbox:newProgress(org).inbox};
 const env=JSON.stringify({format:'ttt-save',schema:10,build:'t',digest:sha256(JSON.stringify(old)),data:old});
 const m=decodeSave(env).data;assert.deepEqual(m.competition,emptyCompetition());assert.equal(m.clock!.day,3);
});
