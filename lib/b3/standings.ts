import {FOUNDERS} from './organization.ts';
import type {Conference} from './countries.ts';

/** Challenger League data and rules (Regulamento v1.0, CMP-001 v0.2). Pure: no engine, no UI. */
export const ROUND_DAYS=[15,18,21,24,27] as const;
export const CONFIRM_DAY=28;
export interface Fixture {id:string;conf:Conference;round:number;day:number;a:string;b:string;}
export interface MapResult {no:number;seed:number;attacker:'A'|'B';a:number;b:number;}
/** A settled official series. Results are records: they are never recomputed, even if the engine or the repertory change later. */
export interface SeriesResult {id:string;conf:Conference;round:number;day:number;a:string;b:string;maps:MapResult[];winner:string;engine:string;repertory:string;human:boolean;}
export interface Confirmed {table:string[];masters:string[];rivals:string[];unresolved:boolean;}
export interface Competition {results:SeriesResult[];confirmed:Partial<Record<Conference,Confirmed>>;}
export const emptyCompetition=():Competition=>({results:[],confirmed:{}});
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
function stats(ids:readonly string[],results:readonly SeriesResult[]):Map<string,Stat>{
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
/** CMP-001 v0.2: series wins → head-to-head (mini-table, only among the tied) → map diff → round diff → round %. When a criterion splits a tie, each part restarts the sequence. A tie that survives everything is a shared position. */
function order(ids:string[],results:readonly SeriesResult[],st:Map<string,Stat>):string[][]{
 if(ids.length===1)return [ids];
 const set=new Set(ids),h2h=new Map(ids.map(i=>[i,0]));
 for(const r of results)if(set.has(r.a)&&set.has(r.b))h2h.set(r.winner,(h2h.get(r.winner)??0)+1);
 const crit:((id:string)=>number)[]=[
  id=>h2h.get(id)!,
  id=>st.get(id)!.mapsFor-st.get(id)!.mapsAgainst,
  id=>st.get(id)!.roundsFor-st.get(id)!.roundsAgainst,
  id=>{const s=st.get(id)!,t=s.roundsFor+s.roundsAgainst;return t?s.roundsFor/t:0;},
 ];
 for(const c of crit){const g=group(ids,c);if(g.length>1)return g.flatMap(part=>order(part,results,st));}
 return [[...ids].sort()];
}
export function standings(c:Conference,results:readonly SeriesResult[]):Row[]{
 const ids=clubIds(c),mine=results.filter(r=>r.conf===c),st=stats(ids,mine),rows:Row[]=[];
 for(const wins of group(ids,i=>st.get(i)!.wins))
  for(const tie of order(wins,mine,st)){const rank=rows.length+1;for(const id of tie)rows.push({...st.get(id)!,rank,tied:tie.length>1});}
 return rows;
}
/** Confirmation on 28/01: top 3 → Masters, 4th–6th → Rivals. Only valid once every series of the conference was played. */
export function confirmation(c:Conference,results:readonly SeriesResult[]):Confirmed|null{
 if(results.filter(r=>r.conf===c).length!==15)return null;
 const t=standings(c,results),ids=t.map(r=>r.id);
 return {table:ids,masters:ids.slice(0,3),rivals:ids.slice(3),unresolved:t.some(r=>r.tied)};
}

/** Integrity of the stored competition against the calendar and the clock. Returns a reason or null. */
export function competitionProblem(comp:any,day:number,resolved:readonly number[]):string|null{
 if(!comp||typeof comp!=='object'||!Array.isArray(comp.results)||typeof comp.confirmed!=='object'||comp.confirmed===null)return 'Competição inválida.';
 const fx=new Map(allFixtures().map(f=>[f.id,f])),seen=new Set<string>();
 for(const r of comp.results){
  const f=fx.get(r?.id);
  if(!f||seen.has(f.id))return 'Série desconhecida ou repetida.';seen.add(f.id);
  if(r.a!==f.a||r.b!==f.b||r.conf!==f.conf||r.round!==f.round||r.day!==f.day)return 'Série não corresponde ao confronto previsto.';
  if(r.day>day)return 'Série de um dia ainda não alcançado.';
  if(!Array.isArray(r.maps)||r.maps.length<2||r.maps.length>3)return 'Mapas da série inválidos.';
  if(r.maps.some((m:MapResult,i:number)=>m.no!==i+1||!Number.isInteger(m.a)||!Number.isInteger(m.b)||m.a<0||m.b<0||m.a===m.b||Math.max(m.a,m.b)<13||!Number.isInteger(m.seed)||(m.attacker!=='A'&&m.attacker!=='B')))return 'Mapa da série inválido.';
  const wa=r.maps.filter((m:MapResult)=>m.a>m.b).length,wb=r.maps.length-wa;
  if(Math.max(wa,wb)!==2||(r.maps.length===2&&wa!==2&&wb!==2))return 'Placar da série inválido.';
  if(r.maps.length===3&&(r.maps[0].a>r.maps[0].b)===(r.maps[1].a>r.maps[1].b))return 'Terceiro mapa sem empate em 1–1.';
  if(r.winner!==seriesWinner(r.maps,r.a,r.b))return 'Vencedor da série inconsistente.';
  if(typeof r.engine!=='string'||typeof r.repertory!=='string'||typeof r.human!=='boolean')return 'Registro da série incompleto.';
 }
 if(resolved.some(d=>!(ROUND_DAYS as readonly number[]).includes(d)))return 'Dia resolvido sem resultados registrados.';
 for(const d of ROUND_DAYS){
  const n=comp.results.filter((r:SeriesResult)=>r.day===d).length;
  if(resolved.includes(d)?n!==6:(n!==0&&n!==6))return 'Rodada incompleta.';
 }
 const full=comp.results.length===30;
 if(day>=CONFIRM_DAY&&full){for(const c of ['north','south'] as const){const want=confirmation(c,comp.results);if(JSON.stringify(comp.confirmed[c])!==JSON.stringify(want))return 'Classificação confirmada inconsistente.';}}
 else if(Object.keys(comp.confirmed).length)return 'Classificação confirmada antes da hora.';
 return null;
}
