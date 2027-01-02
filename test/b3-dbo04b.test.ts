import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateRound} from '../src/simulation.ts';
import {sha256} from '../src/hash.ts';
import {BALANCE_DBO04B,BALANCE_R3} from '../src/tactical-types.ts';
import type {Balance,AttackPlan,DefensePlan} from '../src/tactical-types.ts';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {simulateMap,toProfiles} from '../lib/b3/engine-adapter.ts';
import {PROVISIONAL} from '../lib/b3/repertory.ts';
import {emptyCondition} from '../lib/b3/condition.ts';
import {emptyCompetition} from '../lib/b3/standings.ts';
import {playMap} from '../lib/b3/voluntary.ts';
import {replacedSlot} from '../lib/b3/organization.ts';
import type {Ctx} from '../lib/b3/agenda.ts';

const ids=Object.keys(CATALOG.clubs),team=(i:number)=>CATALOG.clubs[ids[i]].map(x=>ATHLETES.get(x)!);
const AT:AttackPlan[]=['fast','control','split','feint'],DE:DefensePlan[]=['balanced','aggressive','retake','reading'];
function rounds(balance?:Balance){
 return Array.from({length:16},(_,i)=>simulateRound([...toProfiles(team(i%12),'A'),...toProfiles(team((i+5)%12),'B')],{map:'doca-v2',attacking:i%2?'B':'A',seed:900+i,plans:{A:{attack:AT[i%4],defense:DE[(i>>2)%4],site:'A'},B:{attack:AT[(i>>2)%4],defense:DE[i%4],site:i%3?'B':'A'}},tacticalPolicy:'doca-v2-tactical-r7',movementPolicy:'require-ready-r2',...(balance?{balance}:{})}));
}
const print=(r:ReturnType<typeof rounds>)=>sha256(JSON.stringify(r.map(x=>[x.winner,x.at,x.events])));

test('DBO-04-B off: the engine is exactly the LAB-0023/0036 engine',()=>{
 assert.equal(print(rounds()),'63861bfa192869d9aa15680d49d4350303d12b31679d644c3ab1ed602902840d');
});
test('DBO-04-B on: reproduces the research candidate T2+E+P5, with no combat during preparation',()=>{
 const on=rounds(BALANCE_DBO04B);
 assert.equal(print(on),'622269d79b44732a2d0ec9ea282cb2dd5983d913f4442511d8e5dbddbd4c5149');
 for(const r of on)assert.ok(!r.events.some(e=>e.at<5000&&['shot','weapon_damage','eliminated','first_contact'].includes(e.kind)));
});
test('DBO-04-B: a B3 map records the rule and replays identically; the control runs without it',()=>{
 const o={id:'dbo:M1',seed:11,plan:(s:'A'|'B',r:number)=>PROVISIONAL.plan(ids[s==='A'?0:1],s,r)};
 const p={...o,balance:BALANCE_DBO04B},a=simulateMap(team(0),team(1),p),b=simulateMap(team(0),team(1),p);
 assert.equal(a.session.balance,BALANCE_DBO04B);
 assert.deepEqual(a.session,b.session);
 assert.equal(simulateMap(team(0),team(1),{...o,balance:null}).session.balance,undefined);
});
test('DBO-04-B: a Scrim started before the rule keeps the old rule until it ends',()=>{
 const mine=replacedSlot('north'),roster=CATALOG.clubs[mine],id='5:scrim:N-T3-01:5';
 const x:Ctx={condition:{...emptyCondition(),agenda:{offers:null,matches:[],invites:[{id,kind:'scrim',slot:'N-T3-01',from:'manager',created:5,date:5,status:'confirmado'}]}},day:5,competition:emptyCompetition(),mine,roster,salt:'Time|TT'};
 const first=playMap(x,id,null).condition;
 assert.equal(first.agenda.matches[0].maps[0].balance,BALANCE_R3);
 const old=structuredClone(first);delete old.agenda.matches[0].maps[0].balance;
 assert.equal(playMap({...x,condition:old},id,null).condition.agenda.matches[0].maps[1].balance,undefined);
 const dbo=structuredClone(first);dbo.agenda.matches[0].maps[0].balance=BALANCE_DBO04B;
 assert.equal(playMap({...x,condition:dbo},id,null).condition.agenda.matches[0].maps[1].balance,BALANCE_DBO04B);
});
