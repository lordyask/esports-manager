import {sha256} from '../../src/hash.ts';
import {ENGINE_VERSION} from '../../src/rules.ts';
import {ATHLETES,CATALOG} from './catalog.ts';
import type {Athlete} from './athletes.ts';
import {MAX_ROUNDS,OT_RULE,decisiveAttacker} from './overtime.ts';
import {simulateMap,tally} from './engine-adapter.ts';
import {B3_BALANCE} from './balance.ts';
import type {PlanProvider} from './repertory.ts';
import {seriesWinner} from './standings.ts';
import type {Fixture,MapResult,SeriesResult} from './standings.ts';
import {replacedSlot} from './organization.ts';
import {effective,emptyCondition,energyOf,fatigueOf,masteryOf,rewardSeries,spendMap,standouts} from './condition.ts';
import type {Condition} from './condition.ts';
import type {Organization} from './organization.ts';

/** Athletes of a club by persistent ID. The human club occupies the slot of the NIGHTFALL it replaces. */
export function squad(id:string,org:Organization,roster:readonly string[]):Athlete[]{
 const ids=id===replacedSlot(org.conference)?roster:(CATALOG.clubs[id]??[]);
 return ids.map(x=>ATHLETES.get(x)!).filter(Boolean);
}
export const isHuman=(id:string,org:Organization)=>id===replacedSlot(org.conference);
export const seedOf=(id:string)=>parseInt(sha256(`seed:${id}`).slice(0,8),16);

type Settled<F>=F&Pick<SeriesResult,'maps'|'winner'|'engine'|'repertory'|'human'>;
type Base={id:string;round:number;day:number;a:string;b:string};
/**
 * Plays one best-of-three on Doca V2. Seeds, sides and plans are functions of the fixture, so the same fixture and
 * the same squad condition always give the same series. Each map costs energy; XP is granted once, after the series.
 */
export function playOfficial<F extends Base=Fixture>(f:F,org:Organization,roster:readonly string[],provider:PlanProvider,condition:Condition):{result:Settled<F>;condition:Condition}{
 const baseA=squad(f.a,org,roster),baseB=squad(f.b,org,roster),maps:MapResult[]=[];
 const a=baseA.map(x=>effective(x,condition)),b=baseB.map(x=>effective(x,condition));
 let now=condition;
 let wa=0,wb=0;
 for(let no=1;wa<2&&wb<2;no++){
  const id=`${f.id}:M${no}`,seed=seedOf(id),attacker=no%2===1?'A' as const:'B' as const,count=tally();
  const r=simulateMap(a,b,{id,seed,initialAttack:attacker,fatigue:x=>fatigueOf(energyOf(now,x)),trained:(x,agent)=>masteryOf(now,x,agent).up,plan:(side,round,past)=>provider.plan(side==='A'?f.a:f.b,side,round,id,past),onRound:(_attacking,_winner,events)=>count.add(events)});
  maps.push({no,seed,attacker,a:r.scoreA,b:r.scoreB,rule:OT_RULE,...(B3_BALANCE?{balance:B3_BALANCE}:{}),...(r.rounds===MAX_ROUNDS?{sd:decisiveAttacker(seed)}:{}),players:count.lines(baseA,baseB)});if(r.scoreA>r.scoreB)wa++;else wb++;
  now=spendMap(now,[...baseA,...baseB]);
 }
 now=rewardSeries(now,[...baseA,...baseB],maps.length,standouts(maps));
 return {result:{...f,maps,winner:seriesWinner(maps,f.a,f.b),engine:ENGINE_VERSION,repertory:provider.id,human:isHuman(f.a,org)||isHuman(f.b,org)},condition:now};
}
/** A series between rested founding squads. */
export function playSeries<F extends Base=Fixture>(f:F,org:Organization,roster:readonly string[],provider:PlanProvider):Settled<F>{
 return playOfficial(f,org,roster,provider,emptyCondition()).result;
}
