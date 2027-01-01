import {MAX_ROUNDS,OT_RULE,decisiveAttacker,legalScore} from './overtime.ts';
import {sha256} from '../../src/hash.ts';
import {CALENDAR} from './calendar.ts';
import {ATHLETES} from './catalog.ts';
import type {Conference} from './countries.ts';
import {allFixtures,clubIds,fixturesOnDay,ranking,seriesWinner,standings} from './standings.ts';
import type {Competition,Confirmed,CupGroup,CupResult,CupStage,MapResult,Row,SeriesResult} from './standings.ts';

/**
 * The official circuit after the regional round robin: tiebreak series, Masters and Rivals.
 * Nothing here is stored except results: every fixture is derived from the series already recorded.
 */
export type Event='masters'|'rivals';
export const EVENTS:readonly Event[]=['masters','rivals'];
export interface CupFixture {id:string;stage:CupStage;group:CupGroup;round:number;day:number;a:string;b:string;}
export type AnyFixture=CupFixture|(ReturnType<typeof fixturesOnDay>[number]&{stage?:undefined;group?:undefined});

const dayOfEvent=(id:string)=>CALENDAR.find(e=>e.id===id)!.day;
export const MR_DAYS=[1,2,3].map(n=>dayOfEvent(`mr-${n}`)),SF_DAY=dayOfEvent('mr-sf'),FINAL_DAY=dayOfEvent('mr-f');
/** First day of each tiebreak window: the day after the confirmation and the day after the last Masters/Rivals round. */
export const REGIONAL_TB_DAY=dayOfEvent('confirmacao')+1,PHASE_TB_DAY=MR_DAYS[2]+1;

/** A tie only forces a series when the order among the tied changes who goes where. */
type Slot=(position:number)=>string;
const regionalSlot:Slot=p=>p<=3?'masters':'rivals';
const phaseSlot:Slot=p=>p===1||p===4?'semi-a':p===2||p===3?'semi-b':'out';
const matters=(slot:Slot,first:number,size:number)=>size>1&&new Set(Array.from({length:size},(_,i)=>slot(first+i))).size>1;

/** Reproducible draw, only used to seed tiebreak series and calendar order (CMP-001: recorded seed, no re-draw). */
const draw=(key:string,ids:readonly string[])=>[...ids].sort((a,b)=>sha256(`draw:${key}:${a}`).localeCompare(sha256(`draw:${key}:${b}`)));

/**
 * Ladder: the two lowest in the draw meet, the winner meets the next one up. k clubs need k−1 series and
 * always end with a strict order, so a tiebreak can never stall. With two clubs it is a single series.
 */
function ladder(key:string,group:CupGroup,ids:readonly string[],start:number,played:ReadonlyMap<string,CupResult>){
 const seeds=draw(key,ids),fx:CupFixture[]=[],losers:string[]=[];let holder=seeds[seeds.length-1];
 for(let i=seeds.length-2,n=0;i>=0;i--,n++){
  const a=seeds[i],f:CupFixture={id:`tb:${key}:L${n+1}:${a}:${holder}`,stage:'tb',group,round:n+1,day:start+n,a,b:holder};
  fx.push(f);const r=played.get(f.id);
  if(!r)return {fixtures:fx,order:null};
  losers.unshift(r.winner===a?holder:a);holder=r.winner;
 }
 return {fixtures:fx,order:[holder,...losers]};
}
/** Extra series for one tied group that starts at `first`. Three or more play one mini round robin first. */
function tiebreak(key:string,group:CupGroup,ids:readonly string[],first:number,slot:Slot,start:number,played:ReadonlyMap<string,CupResult>):{fixtures:CupFixture[];order:string[]|null}{
 if(ids.length===2)return ladder(key,group,ids,start,played);
 let arr:(string|null)[]=draw(key,ids);if(arr.length%2)arr.push(null);
 const rr:CupFixture[]=[],rounds=arr.length-1;
 for(let r=0;r<rounds;r++){
  for(let i=0;i<arr.length/2;i++){
   const x=arr[i],y=arr[arr.length-1-i];if(!x||!y)continue;
   const [a,b]=r%2?[y,x]:[x,y];rr.push({id:`tb:${key}:RR${r+1}:${a}:${b}`,stage:'tb',group,round:r+1,day:start+r,a,b});
  }
  arr=[arr[0],arr[arr.length-1],...arr.slice(1,-1)];
 }
 const results=rr.map(f=>played.get(f.id)).filter((r):r is CupResult=>!!r);
 if(results.length!==rr.length)return {fixtures:rr,order:null};
 const fixtures=[...rr],order:string[]=[];let done=true;
 for(const part of ranking(ids,results).groups){
  if(matters(slot,first+order.length,part.length)){
   const l=ladder(`${key}:again:${order.length}`,group,part,start+rounds,played);
   fixtures.push(...l.fixtures);if(l.order)order.push(...l.order);else{done=false;order.push(...part);}
  }else order.push(...draw(key,part));
 }
 return {fixtures,order:done?order:null};
}

export interface Table {rows:Row[];/** final order, or null while a tiebreak is still to be played */order:string[]|null;fixtures:CupFixture[];}
function resolve(rows:Row[],key:string,group:CupGroup,slot:Slot,start:number,played:ReadonlyMap<string,CupResult>):Table{
 const fixtures:CupFixture[]=[],final:Row[]=[];let done=true;
 for(let i=0;i<rows.length;){
  let j=i+1;while(j<rows.length&&rows[j].rank===rows[i].rank)j++;
  const tied=rows.slice(i,j),ids=tied.map(r=>r.id);
  if(matters(slot,i+1,ids.length)){
   const t=tiebreak(key,group,ids,i+1,slot,start,played);fixtures.push(...t.fixtures);
   if(t.order)t.order.forEach((id,n)=>final.push({...tied.find(r=>r.id===id)!,rank:i+1+n,tied:false}));
   else{done=false;final.push(...tied);}
  }else final.push(...tied);
  i=j;
 }
 return {rows:final,order:done?final.map(r=>r.id):null,fixtures};
}
const byId=(cup:readonly CupResult[])=>new Map(cup.map(r=>[r.id,r]));

/** Regional table of a conference, including any extra series. Null until the 15 regional series were played. */
export function regional(c:Conference,comp:Competition):Table|null{
 if(comp.results.filter(r=>r.conf===c).length!==15)return null;
 return resolve(standings(c,comp.results),c,c,regionalSlot,REGIONAL_TB_DAY,byId(comp.cup));
}
/** Confirmation: top 3 → Masters, 4th–6th → Rivals. Null while series (regular or tiebreak) are still missing. */
export function confirmation(c:Conference,comp:Competition):Confirmed|null{
 const stored=comp.confirmed[c];if(stored?.legacy)return stored;
 const t=regional(c,comp);if(!t?.order)return null;
 return {table:t.order,masters:t.order.slice(0,3),rivals:t.order.slice(3),unresolved:t.rows.some(r=>r.tied)};
}

/** Interconference rounds: S1×N3, S2×N2, S3×N1 · S1×N2, S2×N1, S3×N3 · S1×N1, S2×N3, S3×N2. */
const PAIRS:readonly (readonly [number,number])[][]=[[[0,2],[1,1],[2,0]],[[0,1],[1,0],[2,2]],[[0,0],[1,2],[2,1]]];
export function phaseFixtures(event:Event,comp:Competition):CupFixture[]{
 const n=confirmation('north',comp),s=confirmation('south',comp);
 if(!n||!s)return [];
 return PAIRS.flatMap((round,r)=>round.map(([i,j]):CupFixture=>{
  const south=s[event][i],north=n[event][j],[a,b]=r%2?[north,south]:[south,north];
  return {id:`${event}:R${r+1}:${a}:${b}`,stage:'mr',group:event,round:r+1,day:MR_DAYS[r],a,b};
 }));
}
export const eventClubs=(event:Event,comp:Competition)=>[...new Set(phaseFixtures(event,comp).flatMap(f=>[f.a,f.b]))];
/** Single table of an event (six clubs, three cross-conference series each). Rows exist as soon as the clubs are known. */
export function phase(event:Event,comp:Competition):Table|null{
 const fx=phaseFixtures(event,comp);if(!fx.length)return null;
 const ids=[...new Set(fx.flatMap(f=>[f.a,f.b]))].sort(),played=byId(comp.cup);
 const results=fx.map(f=>played.get(f.id)).filter((r):r is CupResult=>!!r),{groups,stats}=ranking(ids,results),rows:Row[]=[];
 for(const tie of groups){const rank=rows.length+1;for(const id of tie)rows.push({...stats.get(id)!,rank,tied:tie.length>1});}
 if(results.length!==fx.length)return {rows,order:null,fixtures:[]};
 return resolve(rows,event,event,phaseSlot,PHASE_TB_DAY,played);
}
export interface Bracket {semis:CupFixture[];final:CupFixture|null;champion:string|null;}
export function bracket(event:Event,comp:Competition):Bracket{
 const o=phase(event,comp)?.order,none={semis:[],final:null,champion:null};
 if(!o)return none;
 const sf=([[o[0],o[3]],[o[1],o[2]]] as const).map(([a,b],i):CupFixture=>({id:`${event}:SF${i+1}:${a}:${b}`,stage:'sf',group:event,round:i+1,day:SF_DAY,a,b}));
 const played=byId(comp.cup),w=sf.map(f=>played.get(f.id)?.winner);
 if(!w[0]||!w[1])return {semis:sf,final:null,champion:null};
 const final:CupFixture={id:`${event}:F:${w[0]}:${w[1]}`,stage:'f',group:event,round:1,day:FINAL_DAY,a:w[0],b:w[1]};
 return {semis:sf,final,champion:played.get(final.id)?.winner??null};
}

/** Every official series of a day that is known from the results recorded so far. */
export function scheduleOn(day:number,comp:Competition):AnyFixture[]{
 const league=fixturesOnDay(day);if(league.length)return league;
 const all:CupFixture[]=[];
 for(const c of ['north','south'] as const){if(!comp.confirmed[c]?.legacy)all.push(...regional(c,comp)?.fixtures??[]);}
 for(const e of EVENTS){
  all.push(...phaseFixtures(e,comp),...phase(e,comp)?.fixtures??[]);
  const b=bracket(e,comp);all.push(...b.semis,...b.final?[b.final]:[]);
 }
 return all.filter(f=>f.day===day);
}
export const played=(comp:Competition)=>new Set([...comp.results,...comp.cup].map(r=>r.id));
/** The next known series of a club from `day` on. Null when none is known yet (or the club is out). */
export function nextFor(id:string,day:number,comp:Competition,last=FINAL_DAY):AnyFixture|null{
 const done=played(comp);
 for(let d=day;d<=last;d++){const f=scheduleOn(d,comp).find(x=>(x.a===id||x.b===id)&&!done.has(x.id));if(f)return f;}
 return null;
}
export const STAGE_LABEL=(f:{stage?:CupStage;group?:CupGroup;round:number;id:string})=>{
 if(!f.stage)return `Challenger League · Rodada ${f.round}`;
 const ev=f.group==='masters'?'Masters':f.group==='rivals'?'Rivals':'Challenger League';
 return f.stage==='tb'?`${ev} · Desempate`:f.stage==='mr'?`${ev} · Rodada ${f.round}`:f.stage==='sf'?`${ev} · Semifinal`:`${ev} · Final`;
};

/** Historical maps (no rule) are preserved as recorded; maps under the rule must be reachable and carry the decisive side only when 21–20. */
function ruleKept(m:MapResult):boolean{
 if(m.rule===undefined)return m.sd===undefined;
 if(m.rule!==OT_RULE||!legalScore(m.a,m.b))return false;
 return m.a+m.b===MAX_ROUNDS?m.sd===decisiveAttacker(m.seed):m.sd===undefined;
}
/** Athlete lines are optional (older maps have none); when present they must be the ten who played. */
function linesKept(p:any):boolean{
 if(p===undefined)return true;
 const count=(n:unknown)=>Number.isInteger(n)&&(n as number)>=0;
 return Array.isArray(p)&&p.length===10&&new Set(p.map((x:any)=>x?.id)).size===10&&p.every((x:any,i:number)=>x.team===(i<5?'A':'B')&&ATHLETES.has(x.id)&&count(x.k)&&count(x.d));
}
const manualKept=(m:MapResult)=>m.manual===undefined||(Number.isInteger(m.manual)&&m.manual>0&&m.manual<=m.a+m.b);
function seriesProblem(r:any):string|null{
 if(!Array.isArray(r.maps)||r.maps.length<2||r.maps.length>3)return 'Mapas da série inválidos.';
 if(r.maps.some((m:MapResult,i:number)=>m.no!==i+1||!Number.isInteger(m.a)||!Number.isInteger(m.b)||m.a<0||m.b<0||m.a===m.b||Math.max(m.a,m.b)<13||!Number.isInteger(m.seed)||(m.attacker!=='A'&&m.attacker!=='B')))return 'Mapa da série inválido.';
 if(r.maps.some((m:MapResult)=>!ruleKept(m)))return 'Mapa fora da regra de prorrogação.';
 if(r.maps.some((m:MapResult)=>!linesKept(m.players)))return 'Números dos atletas inválidos.';
 if(r.maps.some((m:MapResult)=>!manualKept(m)||(m.manual!==undefined&&r.human!==true)))return 'Registro de comando inválido.';
 const wa=r.maps.filter((m:MapResult)=>m.a>m.b).length,wb=r.maps.length-wa;
 if(Math.max(wa,wb)!==2||(r.maps.length===2&&wa!==2&&wb!==2))return 'Placar da série inválido.';
 if(r.maps.length===3&&(r.maps[0].a>r.maps[0].b)===(r.maps[1].a>r.maps[1].b))return 'Terceiro mapa sem empate em 1–1.';
 if(r.winner!==seriesWinner(r.maps,r.a,r.b))return 'Vencedor da série inconsistente.';
 if(typeof r.engine!=='string'||typeof r.repertory!=='string'||typeof r.human!=='boolean')return 'Registro da série incompleto.';
 return null;
}
/** Integrity of the stored competition against calendar and clock: the whole circuit is replayed day by day. */
export function competitionProblem(comp:any,day:number,resolved:readonly number[]):string|null{
 if(!comp||typeof comp!=='object'||!Array.isArray(comp.results)||!Array.isArray(comp.cup)||typeof comp.confirmed!=='object'||comp.confirmed===null)return 'Competição inválida.';
 const fx=new Map(allFixtures().map(f=>[f.id,f])),seen=new Set<string>();
 for(const r of comp.results as SeriesResult[]){
  const f=fx.get(r?.id);
  if(!f||seen.has(f.id))return 'Série desconhecida ou repetida.';seen.add(f.id);
  if(r.a!==f.a||r.b!==f.b||r.conf!==f.conf||r.round!==f.round||r.day!==f.day)return 'Série não corresponde ao confronto previsto.';
  if(r.day>day)return 'Série de um dia ainda não alcançado.';
  const p=seriesProblem(r);if(p)return p;
 }
 for(const r of comp.cup as CupResult[]){
  if(!r||typeof r.id!=='string'||seen.has(r.id))return 'Série desconhecida ou repetida.';seen.add(r.id);
  if(!Number.isInteger(r.day)||r.day>day)return 'Série de um dia ainda não alcançado.';
  const p=seriesProblem(r);if(p)return p;
 }
 for(const c of ['north','south'] as const)if(comp.confirmed[c]?.legacy&&!clubIds(c).every(id=>comp.confirmed[c].table?.includes(id)))return 'Classificação confirmada inconsistente.';
 if(day<REGIONAL_TB_DAY-1&&(comp.confirmed.north||comp.confirmed.south))return 'Classificação confirmada antes da hora.';
 let replay:Competition={results:[],cup:[],confirmed:comp.confirmed};
 const withResults=new Set<number>();
 for(let d=1;d<=day;d++){
  const today=scheduleOn(d,replay),results=(comp.results as SeriesResult[]).filter(r=>r.day===d),cup=(comp.cup as CupResult[]).filter(r=>r.day===d);
  const got=[...results,...cup];
  if(got.length){
   if(got.length!==today.length||!today.every(f=>got.some(r=>r.id===f.id&&r.a===f.a&&r.b===f.b)))return 'Rodada incompleta.';
   if(cup.some(r=>{const f=today.find(x=>x.id===r.id)!;return f.stage!==r.stage||f.group!==r.group||f.round!==r.round;}))return 'Série não corresponde ao confronto previsto.';
   withResults.add(d);
  }else if(today.length&&d<day)return 'Partida oficial anterior sem resultado.';
  replay={...replay,results:[...replay.results,...results],cup:[...replay.cup,...cup]};
 }
 if(replay.cup.length!==comp.cup.length)return 'Série desconhecida ou repetida.';
 if(resolved.length!==withResults.size||resolved.some(d=>!withResults.has(d)))return 'Dia resolvido sem resultados registrados.';
 for(const c of ['north','south'] as const){
  const stored=comp.confirmed[c],want=day>=REGIONAL_TB_DAY-1?confirmation(c,comp):null;
  if(!want){if(stored)return 'Classificação confirmada antes da hora.';}
  else if(JSON.stringify(stored)!==JSON.stringify(want))return 'Classificação confirmada inconsistente.';
 }
 return null;
}
