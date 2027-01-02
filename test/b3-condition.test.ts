import {draw} from '../lib/b3/agenda.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ATHLETES,CATALOG} from '../lib/b3/catalog.ts';
import {addXp,baseXp,masteryOf,effective,emptyCondition,matchGain,pointCost,rewardSeries,spendMap,vital,energyOf,UNIT,sessionXp,standouts} from '../lib/b3/condition.ts';
import type {Entry} from '../lib/b3/condition.ts';
import {chooseRest,restProblem,settleNight,train,trainProblem} from '../lib/b3/day.ts';
import {emptyCompetition,fixtures} from '../lib/b3/standings.ts';
import {playOfficial,playSeries,squad} from '../lib/b3/series.ts';
import {pickAgents,simulateMap,toProfiles} from '../lib/b3/engine-adapter.ts';
import {PROVISIONAL} from '../lib/b3/repertory.ts';
import {confirmOrganization,emptyDraft,replacedSlot} from '../lib/b3/organization.ts';
import {decodeSave,emptyData,encodeSave,newMarket,newProgress} from '../lib/b3/save.ts';
import {sha256} from '../src/hash.ts';

const org=confirmOrganization({...emptyDraft(),conference:'north',country:'us',name:'Teste Norte',tag:'TN',step:'review'});
const mine=replacedSlot('north'),roster=CATALOG.clubs[mine];
const athlete=(potential:number,attrs=[55,55,55,55,55,55,55,55])=>({...[...ATHLETES.values()][0],potential,attrs});

test('base XP grows with potential inside its limits; point cost is H1 × 1.75',()=>{
 assert.deepEqual([60,68,75,80,85,90,92,99].map(baseXp),[52,52,80,100,120,140,148,148]);
 assert.deepEqual([40,59,60,69,70,79,80,89,90].map(pointCost),[350,350,525,525,700,700,1050,1050,1400]);
});

test('official XP: 75% of base per map, by role, at most three maps, residual kept, best of the team +50%',()=>{
 const a=athlete(90);
 const anchor={...a,role:'Anchor' as const,igl:false};
 assert.deepEqual(matchGain(anchor,2),[[2,10500],[6,6300],[7,4200]]);
 assert.deepEqual(matchGain(anchor,2,true),[[2,15750],[6,9450],[7,6300]]);
 assert.deepEqual(matchGain(anchor,3),matchGain(anchor,5));
 let v=vital(emptyCondition(),a.id);for(let i=0;i<3;i++)v=addXp(anchor,v,matchGain(anchor,2));
 assert.equal(v.up[2],0);assert.equal(v.xp[2],3*10500);
 v=addXp(anchor,v,matchGain(anchor,2));assert.equal(v.up[2],1);assert.equal(v.xp[2],4*10500-350*UNIT);
 const line=(id:string,team:'A'|'B',k:number,d:number)=>({id,team,k,d});
 assert.deepEqual(standouts([{players:[line('x','A',20,10),line('y','A',12,15),line('z','B',9,9)]},{players:[line('x','A',5,15),line('y','A',18,9),line('w','B',11,9)]}]),['y','w']);
 assert.deepEqual(standouts([{}]),[]);
});
test('attribute session: individual focus, 25% more in the attributes of the role, 25% less in the others',()=>{
 const a={...athlete(80),role:'Anchor' as const,igl:false};
 assert.equal(sessionXp(a,2),125);assert.equal(sessionXp(a,0),75);assert.equal(sessionXp(a,3),75);assert.equal(sessionXp({...a,igl:true},3),125);
 const none=emptyCompetition(),focus=[0,1,2,3,4],c=train(emptyCondition(),5,none,mine,roster,{kind:'attributes',focus});
 roster.forEach((id,i)=>c.athletes[id].xp.forEach((x,k)=>assert.equal(x>0,k===i)));
 assert.deepEqual(c.history[0].focus,focus);assert.equal(c.history[0].attribute,undefined);
 assert.throws(()=>train(emptyCondition(),5,none,mine,roster,{kind:'attributes',focus:[0]}),/cada titular/);
 const data={...emptyData(),organization:org,market:newMarket(),...newProgress(org)},save=(h:object)=>decodeSave(encodeSave({...data,clock:{...data.clock!,day:5},condition:{...c,lock:null,history:[h as Entry]}},'t'));
 assert.doesNotThrow(()=>save(c.history[0]));assert.throws(()=>save({...c.history[0],focus:[0,9,0,0,0]}),/Condição/);
});

test('the potential ceiling and the 100 limit stop new points without creating XP',()=>{
 const full=athlete(70,[70,70,70,70,70,70,70,70]);
 assert.deepEqual(addXp(full,vital(emptyCondition(),full.id),[[0,10**7]]).up,[0,0,0,0,0,0,0,0]);
 const near=athlete(70,[69,70,70,70,70,70,70,70]),v=addXp(near,vital(emptyCondition(),near.id),[[0,10**7],[1,100]]);
 assert.deepEqual(v.up,[1,0,0,0,0,0,0,0]);assert.equal(v.xp[1],0);
});

test('energy: 10 per map, +8 per night, +26 only when rest is chosen; no double rest',()=>{
 const team=squad(mine,org,roster),id=team[0].id;
 let c=emptyCondition();for(let i=0;i<6;i++)c=spendMap(c,team);
 assert.equal(energyOf(c,id),40);
 const none=emptyCompetition(),night=settleNight(c,5,none,mine,roster);assert.equal(energyOf(night,id),48);
 const rested=chooseRest(c,5,none,mine);assert.equal(rested.lock?.day,5);assert.match(restProblem(rested,5,none,mine)!,/já/);
 const after=settleNight(rested,5,none,mine,roster);assert.equal(energyOf(after,id),66);assert.equal(after.lock,null);
 assert.match(restProblem(c,15,none,mine)!,/oficial/);
});

test('AI clubs rest under 70 on a free day, train otherwise and never on a match day',()=>{
 const none=emptyCompetition(),other='N-T3-03',ids=CATALOG.clubs[other];
 const tired=spendMap(spendMap(spendMap(spendMap(spendMap(emptyCondition(),squad(other,org,roster)),squad(other,org,roster)),squad(other,org,roster)),squad(other,org,roster)),squad(other,org,roster));
 assert.equal(energyOf(tired,ids[0]),50);
 assert.equal(energyOf(settleNight(tired,10,none,mine,roster),ids[0]),76);
 // INC-09B: the day's activity comes from the management profile; pick a free day on which this club trains attributes.
 const free=[5,6,7,8,9,10,11,12,13].find(d=>draw('',other,d)==='attributes')!;
 const fresh=settleNight(emptyCondition(),free,none,mine,roster);
 assert.equal(energyOf(fresh,ids[0]),94);assert.ok(fresh.athletes[ids[0]]);
 assert.equal(fresh.athletes[roster[0]],undefined);
 assert.deepEqual(settleNight(emptyCondition(),2,none,mine,roster).athletes,{});
 const played={...none,results:[{day:10,a:other,b:'N-T3-04'} as any]};
 assert.equal(settleNight(emptyCondition(),10,played,mine,roster).athletes[ids[0]],undefined);
});

test('manager training: one activity a day, XP and energy, history and limits',()=>{
 const none=emptyCompetition();
 assert.match(trainProblem(emptyCondition(),2,none,mine,roster)!,/04\/01/);
 assert.match(trainProblem(emptyCondition(),15,none,mine,roster)!,/oficial/);
 const c=train(emptyCondition(),5,none,mine,roster,{kind:'attributes',focus:[0,0,0,0,0]});
 for(const id of roster){assert.equal(energyOf(c,id),86);assert.equal(c.athletes[id].xp[0]>0||c.athletes[id].up[0]>0,true);}
 assert.equal(c.history.length,1);assert.equal(c.lock?.kind,'attributes');
 assert.throws(()=>train(c,5,none,mine,roster,{kind:'attributes',focus:[1,1,1,1,1]}),/já foi feita/);
 assert.equal(chooseRest(c,5,none,mine),c);
 const low={...emptyCondition(),athletes:{[roster[0]]:{energy:30,xp:Array(8).fill(0),up:Array(8).fill(0),agents:{}}}};
 assert.match(trainProblem(low,5,none,mine,roster)!,/30 ou menos/);
});

test('agent training raises familiarity that the match reads; only the athlete’s own agents',()=>{
 const none=emptyCompetition(),team=squad(mine,org,roster),picks=pickAgents(team),agents=picks.map(p=>p.agent);
 let c=emptyCondition();
 for(let day=4;day<=12;day++){c=train(c,day,none,mine,roster,{kind:'agents',agents});c=settleNight(c,day,none,mine,roster);}
 const up=masteryOf(c,team[0].id,agents[0]).up;assert.ok(up>0);
 const p=toProfiles(team,'A',undefined,(id,a)=>masteryOf(c,id,a).up)[0];
 assert.equal(p.agentFamiliarity,picks[0].familiarity+up);
 assert.throws(()=>train(c,13,none,mine,roster,{kind:'agents',agents:agents.map(()=>'Nobody')}),/repertório/);
});

test('series: deterministic, costs energy, gives XP to both clubs; a rested squad plays exactly as before',()=>{
 const f=fixtures('north').find(x=>x.a===mine||x.b===mine)!,x=playOfficial(f,org,roster,PROVISIONAL,emptyCondition()),y=playOfficial(f,org,roster,PROVISIONAL,emptyCondition());
 assert.deepEqual(x,y);assert.deepEqual(playSeries(f,org,roster,PROVISIONAL),x.result);
 for(const club of [f.a,f.b])for(const a of squad(club,org,roster)){
  assert.equal(energyOf(x.condition,a.id),100-10*x.result.maps.length);
  assert.ok(vital(x.condition,a.id).xp[7]>0);
 }
});

test('fatigue 0 and the former fixed 10 give the same map; real exhaustion changes the profile the engine reads',()=>{
 const a=squad(mine,org,roster),b=squad('N-T3-03',org,roster),o={id:'t',seed:7,plan:(side:'A'|'B',r:number)=>PROVISIONAL.plan(side==='A'?mine:'N-T3-03',side,r)};
 const was=simulateMap(a,b,o),now=simulateMap(a,b,{...o,fatigue:()=>0});
 assert.deepEqual([now.scoreA,now.scoreB,now.rounds],[was.scoreA,was.scoreB,was.rounds]);
 const tired=simulateMap(a,b,{...o,fatigue:id=>a.some(x=>x.id===id)?90:0});
 assert.ok(tired.session.profiles.filter(p=>p.team==='A').every(p=>p.fatigue===90));
});

test('trained attributes reach the athlete the match uses; the catalog is untouched',()=>{
 const a=squad(mine,org,roster)[0],before=[...a.attrs];
 const c=rewardSeries({...emptyCondition(),athletes:{[a.id]:{energy:100,xp:Array(8).fill(0),up:[2,0,0,0,0,0,0,0],agents:{}}}},[],0);
 assert.equal(effective(a,c).attrs[0],before[0]+2);assert.deepEqual(a.attrs,before);
});

test('save 14 keeps the condition; schema 13 keeps energy and XP; schema 12 starts with full energy; broken condition is refused',()=>{
 const data={...emptyData(),organization:org,market:newMarket(),...newProgress(org)};
 assert.deepEqual(decodeSave(encodeSave(data,'t')).data.condition,emptyCondition());
 const {condition:_,...old}=data;
 const env=JSON.stringify({format:'ttt-save',schema:12,build:'t',digest:sha256(JSON.stringify(old)),data:old});
 assert.deepEqual(decodeSave(env).data.condition,emptyCondition());
 const v13={...data,condition:{rules:'core-v1',athletes:{[roster[0]]:{energy:70,xp:Array(8).fill(5),up:Array(8).fill(0)}},lock:null}};
 const m=decodeSave(JSON.stringify({format:'ttt-save',schema:13,build:'t',digest:sha256(JSON.stringify(v13)),data:v13})).data.condition!;
 assert.deepEqual([m.athletes[roster[0]].energy,m.athletes[roster[0]].xp[0],m.athletes[roster[0]].agents,m.history],[70,5,{},[]]);
 const bad={...data,condition:{...emptyCondition(),athletes:{nobody:{energy:100,xp:Array(8).fill(0),up:Array(8).fill(0),agents:{}}}}};
 assert.throws(()=>decodeSave(encodeSave(bad,'t')),/Condição/);
});
