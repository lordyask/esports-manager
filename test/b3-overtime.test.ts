import {emptyCondition} from '../lib/b3/condition.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createMap,beginRound,completeRound,attackingTeam} from '../src/map.ts';
import type {MapState} from '../src/map.ts';
import type {Account} from '../src/economy.ts';
import type {RoundResult} from '../src/round.ts';
import type {Team} from '../src/rules.ts';
import {MAX_ROUNDS,OT_RULE,OT_TIE,decisiveAttacker,deciderFor,legalScore} from '../lib/b3/overtime.ts';
import {CATALOG} from '../lib/b3/catalog.ts';
import {marketFor} from '../lib/b3/market.ts';
import {confirmOrganization,emptyDraft} from '../lib/b3/organization.ts';
import {emptyCompetition,fixtures,fixturesOnDay,seriesWinner,standings} from '../lib/b3/standings.ts';
import type {SeriesResult} from '../lib/b3/standings.ts';
import {competitionProblem} from '../lib/b3/circuit.ts';
import {ATHLETES} from '../lib/b3/catalog.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {playSeries,seedOf,squad} from '../lib/b3/series.ts';
import {simulateMap} from '../lib/b3/engine-adapter.ts';
import {BALANCE_R2} from '../src/tactical-types.ts';
import {ADAPTIVE_3,REPERTORY} from '../lib/b3/repertory.ts';
import {decodeSave,encodeSave,newProgress} from '../lib/b3/save.ts';

const team=(p:string):Account[]=>Array.from({length:5},(_,i)=>({id:p+i,credits:6000,weapon:'main',shield:50,charges:[true,true,true],ult:8}));
const result=(s:MapState,winner:Team):RoundResult=>({winner,reason:'fixture',at:20000,events:[],actors:(['A','B'] as const).flatMap(t=>s.teams[t].map(a=>({id:a.id,team:t,sector:'A' as const,vital:{life:t===winner?10000:0,shield:t===winner?a.shield*100:0,temporary:0},charges:a.charges,ult:a.ult})))} as unknown as RoundResult);
const next=(s:MapState,w:Team)=>{const r=beginRound(s,'eco','eco').state;return completeRound(r,result(r,w));};
const fresh=(attacking:Team='B')=>createMap(team('a'),team('b'),'A',undefined,{tie:OT_TIE,attacking});
/** Alternates winners until the given even round, always leaving the map open. */
function level(rounds:number,s=fresh()){for(let i=0;i<rounds;i++)s=next(s,i%2?'B':'A');return s;}

test('win by two still ends the map up to 20–20',()=>{
 let s=level(38);assert.equal(s.phase,'buy');s=next(next(s,'A'),'A');assert.equal(s.winner,'A');assert.deepEqual(s.score,{A:21,B:19});
});
test('at 20–20 one round decides, with the recorded side, and the map never passes 41 rounds',()=>{
 for(const side of ['A','B'] as const)for(const w of ['A','B'] as const){
  let s=level(40,fresh(side));assert.deepEqual(s.score,{A:20,B:20});assert.equal(s.phase,'buy');assert.equal(attackingTeam(s),side);
  assert.equal(beginRound(s,'eco','eco').attacking,side);
  s=next(s,w);assert.equal(s.phase,'finished');assert.equal(s.winner,w);assert.equal(s.rounds,MAX_ROUNDS);assert.equal(s.score[w],21);
  assert.throws(()=>beginRound(s,'eco','eco'));
 }
});
test('before 20–20 the sides follow the historical rotation; without the rule nothing changes',()=>{
 let s=level(38);assert.equal(attackingTeam(s),'A');
 let old=level(60,createMap(team('a'),team('b')));assert.equal(old.phase,'buy');assert.equal(old.decider,undefined);
});
test('the decisive side is deterministic and not fixed to one slot',()=>{
 const sides=Array.from({length:200},(_,i)=>decisiveAttacker(i+1));
 assert.deepEqual(sides,Array.from({length:200},(_,i)=>deciderFor(i+1).attacking));
 const a=sides.filter(x=>x==='A').length;assert.ok(a>70&&a<130,String(a));
});
test('only scores reachable under the rule are legal',()=>{
 for(const [a,b] of [[13,0],[13,11],[14,12],[19,21],[21,19],[21,20]])assert.ok(legalScore(a,b),`${a}-${b}`);
 for(const [a,b] of [[13,12],[14,13],[22,20],[232,230],[21,18],[20,18.5]])assert.ok(!legalScore(a,b),`${a}-${b}`);
});

const org=confirmOrganization({...emptyDraft(),step:'review',conference:'north',country:'us',name:'Black Lynx',tag:'blx'});
const roster=marketFor(CATALOG,'north').free.slice(3,8);
const real=fixtures('north').slice(0,6).map(f=>playSeries(f,org,roster,REPERTORY));

test('real engine: every new map is within 41 rounds, records the rule and replays identically',()=>{
 // Seeds are a function of the fixture id: suffixes give many different maps.
 const all:SeriesResult[]=[...real];
 for(let k=0;k<8;k++)for(const f of fixtures('north').slice(0,6))all.push(playSeries({...f,id:`${f.id}~${k}`},org,roster,REPERTORY));
 for(const r of all)for(const m of r.maps){assert.ok(m.a+m.b<=MAX_ROUNDS,`${m.a}-${m.b}`);assert.ok(legalScore(m.a,m.b));assert.equal(m.rule,OT_RULE);assert.equal(m.sd!==undefined,m.a+m.b===MAX_ROUNDS);if(m.sd)assert.equal(m.sd,decisiveAttacker(m.seed));}
 // So rare that the sample may have none: this map reaches the decisive round under the motor r2, which never changes again.
 const f=fixtures('north')[0],id=`${f.id}~38:M2`,seed=seedOf(id),long=simulateMap(squad(f.a,org,roster),squad(f.b,org,roster),{id,seed,initialAttack:'B',balance:BALANCE_R2,fatigue:()=>10,plan:(side,r,past)=>ADAPTIVE_3.plan(side==='A'?f.a:f.b,side,r,id,past)});
 assert.deepEqual([long.scoreA,long.scoreB,long.rounds],[20,21,MAX_ROUNDS]);assert.ok(legalScore(long.scoreA,long.scoreB));assert.equal(long.session.state.decider?.attacking,decisiveAttacker(seed));
 assert.deepEqual(playSeries(fixtures('north')[0],org,roster,REPERTORY),real[0]);
});

const day15=fixturesOnDay(15).map(f=>playSeries(f,org,roster,REPERTORY));
const career=(results:SeriesResult[])=>({draft:null,organization:org,market:{catalog:CATALOG.id,selection:[],roster},finance:openFinance(roster.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)}))),clock:{day:16,resolved:[15]},inbox:newProgress(org).inbox!,competition:{...emptyCompetition(),results},condition:emptyCondition()});
/** The same day with the first series replaced by hand-written maps. */
const withMaps=(first:[number,number],extra:object={})=>day15.map((r,i)=>{
 if(i)return r;
 const maps=[1,2].map(no=>({no,seed:r.maps[0].seed,attacker:'A' as const,a:first[0],b:first[1],...extra}));
 return {...r,maps,winner:seriesWinner(maps,r.a,r.b)};
});

test('persistence: new results keep rule and decisive side through save and load',()=>{
 const data=career(day15);assert.equal(competitionProblem(data.competition,16,[15]),null);
 const back=decodeSave(encodeSave(data,'t')).data;assert.deepEqual(back.competition,data.competition);
 assert.ok(back.competition!.results.every(r=>r.maps.every(m=>m.rule===OT_RULE)));
});
test('persistence: historical long maps are preserved untouched, but cannot pass as new ones',()=>{
 const old=career(withMaps([232,230]));
 assert.deepEqual(decodeSave(encodeSave(old,'t')).data.competition,old.competition);
 for(const bad of [withMaps([232,230],{rule:OT_RULE}),withMaps([22,20],{rule:OT_RULE}),withMaps([21,20],{rule:OT_RULE}),withMaps([13,5],{rule:OT_RULE,sd:'A'}),withMaps([13,5],{rule:'other'})])
  assert.match(competitionProblem(career(bad).competition,16,[15])??'',/prorrogação/);
 const seed=day15[0].maps[0].seed;
 assert.equal(competitionProblem(career(withMaps([21,20],{rule:OT_RULE,sd:decisiveAttacker(seed)})).competition,16,[15]),null);
});
test('classification counts the rounds of a 21–20 map exactly',()=>{
 const f=fixtures('north')[0],maps=[1,2].map(no=>({no,seed:no,attacker:'A' as const,a:21,b:20,rule:OT_RULE,sd:'A' as const}));
 const t=standings('north',[{...f,maps,winner:f.a,engine:'t',repertory:'t',human:false}]);
 const w=t.find(r=>r.id===f.a)!,l=t.find(r=>r.id===f.b)!;
 assert.deepEqual([w.wins,w.mapsFor,w.roundsFor,w.roundsAgainst],[1,2,42,40]);assert.deepEqual([l.losses,l.roundsFor,l.roundsAgainst],[1,40,42]);
 assert.ok(w.rank<l.rank);
});
