import {sha256} from '../../src/hash.ts';
import {ENGINE_VERSION} from '../../src/rules.ts';
import {ATHLETES,CATALOG} from './catalog.ts';
import type {Athlete} from './athletes.ts';
import {MAX_ROUNDS,OT_RULE,decisiveAttacker} from './overtime.ts';
import {simulateMap} from './engine-adapter.ts';
import type {PlanProvider} from './repertory.ts';
import {seriesWinner} from './standings.ts';
import type {Fixture,MapResult,SeriesResult} from './standings.ts';
import {replacedSlot} from './organization.ts';
import type {Organization} from './organization.ts';

/** Athletes of a club by persistent ID. The human club occupies the slot of the NIGHTFALL it replaces. */
export function squad(id:string,org:Organization,roster:readonly string[]):Athlete[]{
 const ids=id===replacedSlot(org.conference)?roster:(CATALOG.clubs[id]??[]);
 return ids.map(x=>ATHLETES.get(x)!).filter(Boolean);
}
export const isHuman=(id:string,org:Organization)=>id===replacedSlot(org.conference);
const seedOf=(id:string)=>parseInt(sha256(`seed:${id}`).slice(0,8),16);

/** Plays one best-of-three on Doca V2. Seeds, sides and plans are functions of the fixture, so the same fixture always gives the same series. */
export function playSeries<F extends {id:string;round:number;day:number;a:string;b:string}=Fixture>(f:F,org:Organization,roster:readonly string[],provider:PlanProvider):F&Pick<SeriesResult,'maps'|'winner'|'engine'|'repertory'|'human'>{
 const a=squad(f.a,org,roster),b=squad(f.b,org,roster),maps:MapResult[]=[];
 let wa=0,wb=0;
 for(let no=1;wa<2&&wb<2;no++){
  const id=`${f.id}:M${no}`,seed=seedOf(id),attacker=no%2===1?'A' as const:'B' as const;
  const r=simulateMap(a,b,{id,seed,initialAttack:attacker,plan:(side,round)=>provider.plan(side==='A'?f.a:f.b,side,round)});
  maps.push({no,seed,attacker,a:r.scoreA,b:r.scoreB,rule:OT_RULE,...(r.rounds===MAX_ROUNDS?{sd:decisiveAttacker(seed)}:{})});if(r.scoreA>r.scoreB)wa++;else wb++;
 }
 return {...f,maps,winner:seriesWinner(maps,f.a,f.b),engine:ENGINE_VERSION,repertory:provider.id,human:isHuman(f.a,org)||isHuman(f.b,org)};
}
