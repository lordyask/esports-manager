import {PROFILES,PROFILE_OF} from '../lib/b3/agenda.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ATHLETES,CATALOG} from '../lib/b3/catalog.ts';
import {emptyCondition,energyOf,vital} from '../lib/b3/condition.ts';
import type {Condition} from '../lib/b3/condition.ts';
import {chooseRest,restProblem,settleNight,trainProblem} from '../lib/b3/day.ts';
import {emptyCompetition} from '../lib/b3/standings.ts';
import {playRanked,rankedProblem,teamStrength} from '../lib/b3/ascension.ts';
import {RANKS,TUNING,nextRank,npDelta,npFor,placementNp,rankOf,reference,seasonReset,PLACEMENT_OPPONENTS} from '../lib/b3/nexus.ts';
import {confirmOrganization,emptyDraft,replacedSlot} from '../lib/b3/organization.ts';
import {decodeSave,emptyData,encodeSave,newMarket,newProgress,SAVE_SCHEMA} from '../lib/b3/save.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {officialOn} from '../lib/b3/calendar.ts';
import {sha256} from '../src/hash.ts';

const org=confirmOrganization({...emptyDraft(),conference:'north',country:'us',name:'Teste Norte',tag:'TN',step:'review'});
const mine=replacedSlot('north'),roster=CATALOG.clubs[mine],none=emptyCompetition();
const play=(c:Condition,day:number)=>playRanked(c,day,none,mine,roster,'t');
/** Plays the whole career with Ranked and rest only. */
function career(){
 let c=emptyCondition();const days:number[]=[];
 for(let day=1;day<=71;day++){
  while(!rankedProblem(c,day,none,mine,roster)){c=play(c,day);days.push(day);}
  if(!restProblem(c,day,none,mine)&&roster.some(id=>energyOf(c,id)<=60))c=chooseRest(c,day,none,mine);
  c=settleNight(c,day,none,mine,roster);
 }
 return {c,days};
}

test('21 classifications, reference curve and its inverse',()=>{
 assert.equal(RANKS.length,21);
 assert.deepEqual([0,349,350,999,1000,19999,20000,99999].map(rankOf),[0,0,1,2,3,19,20,20]);
 for(const np of [0,500,2335,8000,20000,31000,35000])assert.ok(Math.abs(npFor(reference(np))-np)<1e-6);
});

test('NP: full K, symmetric against the reference, smaller against weak opposition; protection only delays the drop',()=>{
 assert.equal(npDelta(1000,51,true),85);assert.equal(npDelta(1000,51,false),-85);
 assert.ok(npDelta(5000,45,true)<npDelta(5000,63,true)/4);
 assert.equal(TUNING.protection,150);
 assert.equal(nextRank(4,1550),4);assert.equal(nextRank(4,1549),3);assert.equal(nextRank(4,2400),5);
 assert.equal(nextRank(4,1699,{kScale:.5,protection:0}),3);
 assert.equal(seasonReset(20000),10500);assert.equal(seasonReset(0),500);
});

test('placement: losing every series stays in Rookie; better maps never give less NP',()=>{
 const series=(maps:[number,number][])=>maps.map(([won,lost],i)=>({day:4+i,opponent:PLACEMENT_OPPONENTS[i],won,lost}));
 assert.ok(placementNp(series(Array(5).fill([2,3])))<=995);
 assert.equal(placementNp(series(Array(5).fill([0,3]))),0);
 assert.equal(placementNp(series(Array(5).fill([3,0]))),4300);
 assert.ok(placementNp(series([[3,0],[3,1],[2,3],[1,3],[0,3]]))>=placementNp(series([[3,1],[3,1],[2,3],[1,3],[0,3]])));
});

test('playing: opens on day 4, one placement series a day, energy and XP, then three matches a day',()=>{
 let c=emptyCondition();
 assert.match(rankedProblem(c,3,none,mine,roster)!,/04\/01/);
 assert.match(rankedProblem(c,18,none,mine,roster)??'',officialOn(18)?/oficial/:/.*/);
 c=play(c,4);
 const s=c.nexus.placement[0],maps=s.won+s.lost;
 assert.equal(energyOf(c,roster[0]),100-5*maps);assert.equal(c.nexus.np,null);
 assert.ok(vital(c,roster[0]).xp[0]>0);assert.equal(c.lock?.kind,'ranked');
 assert.match(rankedProblem(c,4,none,mine,roster)!,/Uma série/);
 assert.match(trainProblem(c,4,none,mine,roster)!,/já foi feita/);
 const {c:end,days}=career();
 assert.equal(end.nexus.placement.length,5);assert.ok(end.nexus.matches.length>30);
 for(const d of new Set(days))assert.ok(days.filter(x=>x===d).length<=3);
 assert.ok(!days.some(officialOn));
 assert.deepEqual(career().c,end);
 assert.equal(end.nexus.matches.at(-1)!.np,end.nexus.np);
 console.log('career ranked only:',end.nexus.matches.length,'matches, NP',end.nexus.np,RANKS[end.nexus.rank!][0],'strength',teamStrength(roster,end).toFixed(1),'points',roster.map(id=>vital(end,id).up.reduce((a,b)=>a+b,0)).join(','));
});

test('save 17: round trip, schema 14 starts unclassified, tampered NP is refused',()=>{
 const athletes=roster.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)}));
 // the founding market keeps ids free, so the roster under test is a free-agent five
 const free=CATALOG.free.slice(0,5);
 const data={...emptyData(),organization:org,market:{...newMarket(),roster:free},finance:openFinance(free.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)}))),...newProgress(org)};
 assert.equal(SAVE_SCHEMA,17);assert.equal(athletes.length,5);
 assert.deepEqual(decodeSave(encodeSave(data,'t')).data.condition,data.condition);
 const {nexus,ai,...rest}=data.condition!;
 const old={...data,condition:rest};
 assert.deepEqual(decodeSave(JSON.stringify({format:'ttt-save',schema:14,build:'t',digest:sha256(JSON.stringify(old)),data:old})).data.condition!.nexus,nexus);
 const bad={...data,condition:{...data.condition!,nexus:{...nexus,np:20000,rank:20,peakRank:20}}};
 assert.throws(()=>decodeSave(encodeSave(bad,'t')),/Condição/);
});

test('AI organizations: own placement, Ranked share follows the management profile, never on official days, same energy and NP rules',()=>{
 let c=emptyCondition();const ranked=new Map<string,Set<number>>();
 for(let day=1;day<=71;day++){
  const before=c;c=settleNight(c,day,none,mine,roster,'t');
  for(const [slot,x] of Object.entries(c.ai)){
   if(x.done>(before.ai[slot]?.done??0))assert.ok(day>=4&&!officialOn(day),`${slot} acted on day ${day}`);
   for(const s of x.nexus.placement)(ranked.get(slot)??ranked.set(slot,new Set()).get(slot)!).add(s.day);
   for(const m of x.nexus.matches)(ranked.get(slot)??ranked.set(slot,new Set()).get(slot)!).add(m.day);
  }
 }
 assert.equal(Object.keys(c.ai).length,11);assert.equal(c.ai[mine],undefined);
 for(const [slot,x] of Object.entries(c.ai)){
  assert.equal(x.nexus.placement.length,5,slot);
  const share=(ranked.get(slot)?.size??0)/x.done,weight=PROFILES[PROFILE_OF[slot]].weights.ranked/100;
 assert.ok(Math.abs(share-weight)<=.25,`${slot}: ${ranked.get(slot)?.size} ranked of ${x.done}, weight ${weight}`);
  const days=x.nexus.matches.map(m=>m.day);for(const d of days)assert.ok(days.filter(v=>v===d).length<=3);
 }
 const athletes=CATALOG.clubs[Object.keys(c.ai)[0]];for(const id of athletes)assert.ok(energyOf(c,id)>30);
 const list=Object.values(c.ai);
 console.log('AI: activities',list.map(x=>x.done).join(','),'| placement ends day',list.map(x=>x.nexus.placement[4]?.day??'-').join(','),'| NP',list.map(x=>x.nexus.np).join(','),'| matches',list.map(x=>x.nexus.matches.length).join(','));
 const data={...emptyData(),organization:org,market:{...newMarket(),roster:CATALOG.free.slice(0,5)},finance:openFinance(CATALOG.free.slice(0,5).map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)}))),...newProgress(org)};
 const saved={...data,clock:data.clock,condition:{...data.condition!,ai:{[Object.keys(c.ai)[0]]:{done:1,nexus:data.condition!.nexus}}}};
 assert.equal(decodeSave(encodeSave(saved,'t')).data.condition!.ai[Object.keys(c.ai)[0]].done,1);
});
