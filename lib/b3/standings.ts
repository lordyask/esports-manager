import {FOUNDERS} from './organization.ts';
import type {Conference} from './countries.ts';
import type {PlayerLine} from './engine-adapter.ts';

/** Challenger League data and rules (Regulamento v1.0, CMP-001 v0.2). Pure: no engine, no UI. */
export const ROUND_DAYS=[15,18,21,24,27] as const;
export const CONFIRM_DAY=28;
export interface Fixture {id:string;conf:Conference;round:number;day:number;a:string;b:string;}
/** `rule` names the overtime rule in force (absent on historical maps); `sd` is who attacked the 41st round, when there was one. */
export interface MapResult {no:number;seed:number;attacker:'A'|'B';a:number;b:number;rule?:string;sd?:'A'|'B';/** Balance rule in force; absent before DBO-04-B. */balance?:string;/** Eliminations and deaths of the ten athletes; absent on maps recorded before this existed (never reconstructed). */players?:PlayerLine[];/** Rounds ordered by the manager; absent on simulated maps. */manual?:number;}
/** A settled official series. Results are records: they are never recomputed, even if the engine or the repertory change later. */
export interface SeriesResult {id:string;conf:Conference;round:number;day:number;a:string;b:string;maps:MapResult[];winner:string;engine:string;repertory:string;human:boolean;}
/** `legacy` marks a classification confirmed before the tiebreak series existed; it is kept as recorded. */
export interface Confirmed {table:string[];masters:string[];rivals:string[];unresolved:boolean;legacy?:true;}
export type CupStage='tb'|'mr'|'sf'|'f';
export type CupGroup=Conference|'masters'|'rivals';
/** Every official series outside the regional round robin: tiebreaks, Masters and Rivals. */
export type CupResult=Omit<SeriesResult,'conf'>&{stage:CupStage;group:CupGroup};
export interface Competition {results:SeriesResult[];cup:CupResult[];confirmed:Partial<Record<Conference,Confirmed>>;}
export const emptyCompetition=():Competition=>({results:[],cup:[],confirmed:{}});
export const clubIds=(c:Conference)=>FOUNDERS.filter(f=>f.conference===c).map(f=>f.slot).sort();

/** Single round robin (circle method) over the sorted persistent IDs: five rounds of three series, no pair repeated, never re-drawn. */
export function fixtures(c:Conference):Fixture[]{
 let arr=clubIds(c);const out:Fixture[]=[];
 for(let r=0;r<5;r++){
  for(let i=0;i<3;i++){const x=arr[i],y=arr[5-i],[a,b]=r%2===0?[x,y]:[y,x];out.push({id:`${c}:R${r+1}:${a}:${b}`,conf:c,round:r+1,day:ROUND_DAYS[r],a,b});}
  arr=[arr[0],arr[5],...arr.slice(1,5)];
 }
 return out;
}
export const allFixtures=()=>[...fixtures('north'),...fixtures('south')];
export const fixturesOnDay=(day:number)=>allFixtures().filter(f=>f.day===day);
export const seriesWinner=(maps:readonly MapResult[],a:string,b:string)=>{const wa=maps.filter(m=>m.a>m.b).length,wb=maps.length-wa;return wa>wb?a:b;};

export interface Stat {id:string;played:number;wins:number;losses:number;mapsFor:number;mapsAgainst:number;roundsFor:number;roundsAgainst:number;}
const blank=(id:string):Stat=>({id,played:0,wins:0,losses:0,mapsFor:0,mapsAgainst:0,roundsFor:0,roundsAgainst:0});
type Played=Pick<SeriesResult,'a'|'b'|'winner'|'maps'>;
export function stats(ids:readonly string[],results:readonly Played[]):Map<string,Stat>{
 const m=new Map(ids.map(i=>[i,blank(i)]));
 for(const r of results){
  const a=m.get(r.a),b=m.get(r.b);if(!a||!b)continue;
  for(const [me,op,mine] of [[a,b,true],[b,a,false]] as const){
   me.played++;if(r.winner===me.id)me.wins++;else me.losses++;
   for(const x of r.maps){const f=mine?x.a:x.b,g=mine?x.b:x.a;me.roundsFor+=f;me.roundsAgainst+=g;if(f>g)me.mapsFor++;else me.mapsAgainst++;}
   void op;
  }
 }
 return m;
}
export interface Row extends Stat {rank:number;tied:boolean;}
const group=(ids:string[],value:(id:string)=>number):string[][]=>{
 const by=new Map<number,string[]>();for(const i of ids){const v=value(i);by.set(v,[...(by.get(v)??[]),i]);}
 return [...by.entries()].sort((x,y)=>y[0]-x[0]).map(e=>e[1]);
};
/**
 * Seed Power (quality of the opponents beaten inside the same championship) awaits the Direction's deliberation.
 * While null it has no effect. If approved, it enters the chain right before the extra series.
 */
export const SEED_POWER:((id:string,results:readonly Played[])=>number)|null=null;
/**
 * CMP-001 v0.2: (series wins, applied by the caller) → head-to-head mini-table → map diff → round diff → round %.
 * Head-to-head only counts when every tied pair has met (omitted across groups). When a criterion splits a tie,
 * each part restarts the sequence. A tie that survives everything stays together.
 */
function order(ids:string[],results:readonly Played[],st:Map<string,Stat>):string[][]{
 if(ids.length===1)return [ids];
 const set=new Set(ids),h2h=new Map(ids.map(i=>[i,0])),met=new Set<string>();
 for(const r of results)if(set.has(r.a)&&set.has(r.b)){h2h.set(r.winner,(h2h.get(r.winner)??0)+1);met.add([r.a,r.b].sort().join('|'));}
 const crit:((id:string)=>number)[]=[
  ...(met.size===ids.length*(ids.length-1)/2?[(id:string)=>h2h.get(id)!]:[]),
  id=>st.get(id)!.mapsFor-st.get(id)!.mapsAgainst,
  id=>st.get(id)!.roundsFor-st.get(id)!.roundsAgainst,
  id=>{const s=st.get(id)!,t=s.roundsFor+s.roundsAgainst;return t?s.roundsFor/t:0;},
  ...(SEED_POWER?[(id:string)=>SEED_POWER!(id,results)]:[]),
 ];
 for(const c of crit){const g=group(ids,c);if(g.length>1)return g.flatMap(part=>order(part,results,st));}
 return [[...ids].sort()];
}
/** Full ranking of a set of clubs as tie groups, best first. */
export function ranking(ids:readonly string[],results:readonly Played[]):{groups:string[][];stats:Map<string,Stat>}{
 const st=stats(ids,results);
 return {groups:group([...ids],i=>st.get(i)!.wins).flatMap(w=>order(w,results,st)),stats:st};
}
export function standings(c:Conference,results:readonly SeriesResult[]):Row[]{
 const {groups,stats:st}=ranking(clubIds(c),results.filter(r=>r.conf===c)),rows:Row[]=[];
 for(const tie of groups){const rank=rows.length+1;for(const id of tie)rows.push({...st.get(id)!,rank,tied:tie.length>1});}
 return rows;
}
