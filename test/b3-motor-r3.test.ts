import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateRound} from '../src/simulation.ts';
import type {Agent} from '../src/abilities.ts';
import {BALANCE_R3} from '../src/tactical-types.ts';
import type {Profile,TacticalRole,TeamPlan} from '../src/tactical-types.ts';
import type {Attributes,Team} from '../src/rules.ts';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {simulateMap,toProfiles} from '../lib/b3/engine-adapter.ts';
import {AGAINST_ATTACK,AGAINST_DEFENSE,ANSWER_4,REPERTORY,insistence} from '../lib/b3/repertory.ts';
import type {Shown} from '../lib/b3/repertory.ts';
import {buildReplay,createRun,defaultSlots,roundStory} from '../lib/b3/match-experience.ts';
import {allInTeams,validateSession} from '../lib/game.ts';

const ids=Object.keys(CATALOG.clubs),team=(i:number)=>CATALOG.clubs[ids[i%12]].map(x=>ATHLETES.get(x)!);
const STD:TacticalRole[]=['Entry','Second','Support','Anchor','Lurker'],FIVE:Agent[]=['Estalo','Ímpeto','Farol','Bruma','Bastião'];
const five=(t:Team,o:{fatigue?:number;attrs?:number[]}={}):Profile[]=>STD.map((role,i)=>({id:`${t}:${i}`,team:t,agent:FIVE[i],role,igl:i===2,attrs:(o.attrs??Array(8).fill(65)) as Attributes,agentFamiliarity:85,mapFamiliarity:50,morale:70,fatigue:o.fatigue??10,weapon:'main',shield:50,charges:[true,true,true],ult:0}));
const PLANS=Array.from({length:40},(_,q)=>({A:REPERTORY.plan('X','A',q,'t'),B:REPERTORY.plan('Y','B',q,'u')}));
const play=(k:number,a:Profile[],b:Profile[],allIn?:Team[])=>simulateRound([...a,...b],{map:'doca-v2',attacking:k%2?'A':'B',seed:9000+k,plans:PLANS[(k>>1)%40],balance:BALANCE_R3,...(allIn?{allIn}:{})});
const wins=(a:Profile[],b:Profile[],n:number)=>{let w=0;for(let k=0;k<n;k++)if(play(k,a,b).winner==='A')w++;return w/n;};

test('motor r3: deterministic, the default of new matches, and the session is valid',()=>{
 const o={id:'r3:M1',seed:11,plan:(s:Team,r:number,past:Shown[])=>REPERTORY.plan(ids[s==='A'?0:1],s,r,'r3:M1',past)};
 const a=simulateMap(team(0),team(1),o),b=simulateMap(team(0),team(1),o);
 assert.equal(a.session.balance,BALANCE_R3);assert.deepEqual(a.session,b.session);assert.doesNotThrow(()=>validateSession(a.session));
});
test('saving: a lost round may end by time or explosion with the weapons kept; never when nothing is gained',()=>{
 let calls=0,kept=0,slow=0;
 for(let k=0;k<160;k++){
  const r=play(k,five('A'),five('B')),call=r.events.find(e=>e.kind==='save_call');
  if(call){calls++;const alive=r.actors.filter(u=>u.team===call.team&&u.vital.life>0).length;if(alive)kept++;if(['time_expired','detonation'].includes(r.reason))slow++;
   const gone=(t:Team)=>r.events.filter(e=>e.kind==='eliminated'&&e.at<=call.at&&e.team===t).length,mine=5-gone(call.team as Team),rivals=5-gone(call.team==='A'?'B':'A');
   if(call.detail==='outnumbered')assert.ok(rivals-mine>=(mine===1?2:3),`${mine} x ${rivals}`);}
  assert.ok(!play(k,five('A'),five('B'),['A','B']).events.some(e=>e.kind==='save_call'));
 }
 // Every athlete is armed here; in real maps it is about one round in four.
 assert.ok(calls>6&&calls<110,`calls ${calls}`);assert.ok(kept>calls/2,`kept ${kept}`);assert.ok(slow>0);
});
test('saving: no one holds back before a reset or on the map point against',()=>{
 const s=simulateMap(team(0),team(1),{id:'x',seed:3,plan:(t,r)=>REPERTORY.plan(ids[t==='A'?0:1],t,r,'x')}).session;
 const at=(rounds:number,A:number,B:number)=>allInTeams({...s,state:{...s.state,rounds,score:{A,B}}});
 assert.deepEqual(at(5,3,2),[]);assert.deepEqual(at(11,6,5),['A','B']);assert.deepEqual(at(20,12,8),['B']);assert.deepEqual(at(20,8,12),['A']);assert.deepEqual(at(26,13,13),['A','B']);
});
test('tiredness: nothing above 70 of energy, and the team at 40 loses clearly more rounds',()=>{
 assert.deepEqual(play(3,five('A',{fatigue:30}),five('B')).events,play(3,five('A',{fatigue:0}),five('B')).events);
 const rested=wins(five('A'),five('B'),260),tired=wins(five('A',{fatigue:60}),five('B'),260);
 assert.ok(tired<rested-.05,`rested ${rested} tired ${tired}`);
});
test('the last one alive: composure changes the chance against two or more',()=>{
 const alone=(emo:number)=>{let w=0,n=0;const attrs=[65,65,65,65,65,65,65,emo];
  for(let k=0;k<360;k++){const r=play(k,five('A',{attrs}),five('B'),['A','B']);let a=5,b=5;for(const e of r.events.filter(e=>e.kind==='eliminated')){if(e.team==='A')a--;else b--;if(a===1&&b>=2){n++;if(r.winner==='A')w++;break;}if(!a)break;}}
  return w/n;};
 const low=alone(30),high=alone(95);assert.ok(high>low,`low ${low} high ${high}`);
});
test('repertory 4: the answer grows with the insistence and uses only what it already saw',()=>{
 const P:TeamPlan={attack:'split',defense:'retake',site:'A'},Q:TeamPlan={attack:'fast',defense:'balanced',site:'B'};
 const shown=(attacked:boolean,plans:TeamPlan[]):Shown[]=>plans.map(plan=>({attacked,plan})),rep=(n:number)=>Array.from({length:n},()=>P);
 assert.deepEqual([insistence(['x','x']),insistence(['x','y','x','x']),insistence(['x','x','x','x']),insistence(Array(6).fill('x'))],[0,1,2,3]);
 const share=(past:Shown[],f:(p:TeamPlan)=>boolean)=>Array.from({length:800},(_,i)=>REPERTORY.plan('N-T3-01','B',i%24,`m${i}`,past)).filter(f).length/800;
 const counter=(p:TeamPlan)=>p.defense===AGAINST_ATTACK.split,exploit=(p:TeamPlan)=>p.attack===AGAINST_DEFENSE.retake,at=[[],[Q,P,P,P],rep(4),rep(6)];
 for(const [side,f] of [[true,counter],[false,exploit]] as const){const s=at.map(x=>share(shown(side,x),f));for(let i=1;i<4;i++)assert.ok(s[i]>s[i-1]+.04,`${s}`);assert.ok(s[3]>ANSWER_4[3]/100-.05);}
 assert.equal(share([],p=>!!p.expect),0);
 assert.deepEqual(REPERTORY.plan('N-T3-01','B',5,'m',shown(true,rep(4))),REPERTORY.plan('N-T3-01','B',5,'m',shown(true,rep(4))));
});
test('replay: the save, the explosion and the end of the time are told to the manager',()=>{
 const seen=new Set<string>(),story=new Set<string>();
 for(let k=0;k<200&&(seen.size<3||!story.size);k++){
  const a=team(k),b=team(k+5),run=createRun({id:'s',seed:4,mine:defaultSlots(a),opp:b,oppId:ids[1]});
  const r=simulateRound([...toProfiles(a,'A'),...toProfiles(b,'B')].map(p=>({...p,weapon:'main' as const,shield:50})),{map:'doca-v2',attacking:k%2?'A':'B',seed:100+k,plans:PLANS[k%40],balance:BALANCE_R3}),x=buildReplay(run,r.events,r.at,r.winner,r.reason,k%2?'A':'B');
  assert.ok(!/_/.test(x.reason),x.reason);
  for(const f of x.frames){if(/guardar/.test(f.title))seen.add('save');if(f.title==='Bomba detonada')seen.add('boom');if(f.title==='Tempo esgotado')seen.add('time');}
  const t=roundStory(run,x);if(t.kind==='save')story.add(t.text);
 }
 assert.deepEqual([...seen].sort(),['boom','save','time']);assert.match([...story][0],/guardar as armas/);
});
