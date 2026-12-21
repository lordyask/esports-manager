import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {buildDossier,createRun,defaultSlots,slotsProblem,stepRound,attackingNow,areaAt,lifeAt,familiarityOf,teamAttrs,teamOvr} from '../lib/b3/match-experience.ts';
import type {Opponent} from '../lib/b3/match-experience.ts';
import {PROVISIONAL} from '../lib/b3/repertory.ts';
import {allFixtures,seriesWinner} from '../lib/b3/standings.ts';
import type {SeriesResult} from '../lib/b3/standings.ts';

const team=(id:string)=>CATALOG.clubs[id].map(x=>ATHLETES.get(x)!);
const A='N-T3-01',B='N-T3-03';
const opp=(id:string):Opponent=>({plan:(r,side)=>PROVISIONAL.plan(id,side,r)});
const play=()=>{
 let run=createRun({id:'me:test',seed:7,mine:defaultSlots(team(A)),opp:team(B),oppId:B});const replays=[];
 while(!run.done){const atk=attackingNow(run)==='A';const s=stepRound(run,{attack:'control',defense:'reading',site:'A'},'semi',opp(B));run=s.run;replays.push(s.replay);void atk;}
 return {run,replays};
};
test('default configuration is valid; agents distinct; edits are validated',()=>{
 const s=defaultSlots(team(A));assert.equal(slotsProblem(s),null);
 const dup=s.map((x,i)=>i===1?{...x,agent:s[0].agent}:x);assert.match(slotsProblem(dup)!,/diferente/);
 const caps=s.map(x=>({...x,captain:true}));assert.match(slotsProblem(caps)!,/capitão/);
 for(const x of s)assert.ok([85,65,45].includes(familiarityOf(x.athlete,x.agent)));
});
test('dossier uses only registered results; empty without them',()=>{
 const none=buildDossier({mineId:A,oppId:B,mine:team(A),opp:team(B),results:[],nameOf:x=>x,tagOf:x=>x});
 assert.deepEqual(none.formMine,[]);assert.equal(none.direct.rows.length,0);assert.equal(none.lastOpp.length,0);
 assert.equal(none.attrsMine.length,8);assert.equal(none.mine.ovr,teamOvr(team(A)));assert.deepEqual(none.attrsOpp,teamAttrs(team(B)));
 const fx=allFixtures().filter(f=>f.conf==='north'&&(f.a===A||f.b===A||f.a===B||f.b===B)).slice(0,4);
 const results:SeriesResult[]=fx.map(f=>{const maps=[{no:1,seed:1,attacker:'A' as const,a:13,b:5},{no:2,seed:2,attacker:'B' as const,a:13,b:9}];return {id:f.id,conf:f.conf,round:f.round,day:f.day,a:f.a,b:f.b,maps,winner:seriesWinner(maps,f.a,f.b),engine:'t',repertory:'t',human:false};});
 const d=buildDossier({mineId:A,oppId:B,mine:team(A),opp:team(B),results,nameOf:x=>x,tagOf:x=>x});
 assert.equal(d.direct.mine+d.direct.opp,results.filter(r=>[r.a,r.b].sort().join()===[A,B].sort().join()).length);
 assert.ok(d.lastOpp.length<=5&&d.lastOpp.every(r=>r.id));
});
test('a full map runs round by round on the existing engine, deterministically, and the replay is consistent',()=>{
 const x=play(),y=play();assert.deepEqual(x.run.score,y.run.score);assert.equal(x.replays.length,y.replays.length);
 assert.ok(x.run.done);assert.ok(Math.max(x.run.score.mine,x.run.score.opp)>=13);assert.equal(x.run.history.length,x.run.session.records.length);
 for(const r of x.replays){
  assert.ok(r.end>0&&r.frames.length>=1);assert.deepEqual([...r.frames].sort((p,q)=>p.at-q.at),r.frames);
  for(const [id,t] of Object.entries(r.down)){assert.equal(lifeAt(r,id,t),0);}
  for(const id of Object.keys(r.life)){let last=100;for(const t of [0,r.end/2,r.end]){const p=lifeAt(r,id,t);assert.ok(p<=last);last=p;}assert.ok(areaAt(r,id,r.end)!==undefined);}
 }
 // sides swap: attacker changes after the sixth round
 const sides=new Set(x.replays.map(r=>r.attacking));assert.equal(sides.size,2);
});
test('the match never touches competition data or the engine session id is isolated',()=>{
 const run=createRun({id:'me:iso',seed:1,mine:defaultSlots(team(A)),opp:team(B),oppId:B});
 assert.equal(run.session.map,'doca-v2');assert.equal(run.session.records.length,0);assert.equal(run.session.state.rounds,0);
});
import {addTally,posAt} from '../lib/b3/match-experience.ts';
test('K/D/A comes from eliminated events (actor = victim, target = killer) and stays consistent over a full map',()=>{
 const {run,replays}=play();
 for(const r of replays){
  for(const k of r.tally){assert.notEqual(k.killer[0],k.victim[0]);assert.ok(r.down[k.victim]!==undefined||k.victim[0]==='B');for(const a of k.assists){assert.equal(a[0],k.killer[0]);assert.notEqual(a,k.killer);}}
  for(const id in r.down)assert.ok(r.tally.some(k=>k.victim===id),'every own death has a killer');
 }
 const total=(f:(x:{k:number;d:number;a:number})=>number)=>Object.values(run.stats).reduce((s,x)=>s+f(x),0);
 assert.equal(total(x=>x.k),total(x=>x.d),'kills equal deaths');
 assert.equal(total(x=>x.k),replays.reduce((s,r)=>s+r.tally.length,0));
 const half=addTally({},replays[0].tally,0);assert.deepEqual(half,{});
});
test('positions are interpolated inside the Doca V2 graph bounds',()=>{
 const {replays}=play();const r=replays[0];const id=Object.keys(r.where)[0];
 for(let t=0;t<=r.end;t+=1500){const p=posAt(r,id,t,true);assert.ok(p.x>=0&&p.x<=100&&p.y>=0&&p.y<=100,`${t}`);}
});
test('replay tracks both teams (position, life, deaths) so the full-vision map can show the opponent',()=>{
 const {replays}=play();const r=replays[0];
 assert.equal(Object.keys(r.life).filter(k=>k.startsWith('B:')).length,5);assert.equal(Object.keys(r.where).filter(k=>k.startsWith('B:')).length,5);
 assert.ok(Object.keys(r.where).some(k=>k.startsWith('B:')&&r.where[k].length>0));
 assert.ok(r.frames.every(f=>!/sofreu dano/.test(f.title)||f.mine),'no damage frames for opponent');
});
test('defender placement chosen by the player reaches the engine and changes where the squad goes',()=>{
 const visits=(area:'A'|'B')=>{let n=0;
  for(let s=0;s<6;s++){
   const run=createRun({id:`pl:${area}:${s}`,seed:40+s,mine:defaultSlots(team(A)),opp:team(B),oppId:B,initialAttack:'B'});
   const assign=Object.fromEntries(run.mine.map(m=>[`A:${m.athlete.id}`,area]));
   const st=stepRound(run,{attack:'fast',defense:'balanced',site:'A',defenseAssignments:assign},'semi',{plan:()=>({attack:'fast',defense:'balanced',site:'B'})});
   for(const id of Object.keys(assign))n+=(st.replay.where[id]??[]).filter(w=>w.area===area).length;
  }return n;};
 assert.ok(visits('A')>0&&visits('B')>0);
});
