/**
 * Training Core (INC-08A/08B): energy, daily close, rest, XP from official series and the collective training sessions.
 * Pure rules. The catalog is never changed: a career stores only what is different from it
 * (energy, XP in progress and attribute points won). The engine is not changed either — it already
 * reads `fatigue` and `attrs` from the profile.
 */
import type {Athlete,Role} from './athletes.ts';
import {agentCost} from '../development.ts';
import {emptyNexus,nexusProblem} from './nexus.ts';
import type {Nexus} from './nexus.ts';
import {FOUNDERS} from './organization.ts';
import {agendaProblem,emptyAgenda} from './agenda.ts';
import type {Agenda} from './agenda.ts';

export const CORE_RULES='core-v1';
export const ENERGY_MAX=100,NIGHT=8,REST=26,MATCH_MAP=10,AI_REST_BELOW=70;
/** A collective session costs 14 energy. Training opens after the foundation days (01–03/01) and stops if any starter is at 30 or less. */
export const SESSION_ENERGY=14,AGENT_XP=50,TRAIN_FROM=4,TRAIN_MIN_ABOVE=30;
/** The motor r3 takes performance little by little below this energy (R3.tiredFrom). */
export const TIRED_BELOW=70;
/** XP is stored in hundredths so every distribution is exact. */
export const UNIT=100;
export const XP_MAPS_PER_SERIES=3;
/** The two attributes of each role, the main one first. Training them gives more XP and the official matches develop them most. */
export const ROLE_FOCUS:Record<Role,readonly [number,number]>={Entry:[0,1],'Second Entry':[0,5],Support:[4,5],Anchor:[2,6],Lurker:[3,1],'Main OP':[0,2]};
/** An IGL also has Leitura and Comunicação as attributes of the responsibility. */
export const inFocus=(a:Pick<Athlete,'role'|'igl'>,attribute:number)=>ROLE_FOCUS[a.role].includes(attribute)||a.igl&&(attribute===3||attribute===5);
export const FOCUS_BONUS=25;
/** XP of one session in an attribute: the base, 25% more in the attributes of the athlete's role and 25% less in the others. */
export const sessionXp=(a:Athlete,attribute:number)=>Math.round(baseXp(a.potential)*(inFocus(a,attribute)?100+FOCUS_BONUS:100-FOCUS_BONUS)/100);
/** Official map: 75% of the base XP. Main attribute of the role 50, the other 30, Emocional 20. The best of each team in the series gets 50% more. */
export const MATCH_XP_PERCENT=75,MATCH_SPLIT=[50,30,20] as const,STANDOUT_PERCENT=150;

export interface Mastery {up:number;xp:number;}
export interface Vital {energy:number;xp:number[];up:number[];agents:Record<string,Mastery>;}
export type Activity='rest'|'attributes'|'agents'|'ranked'|'scrim'|'amistoso';
export interface Lock {day:number;kind:Activity;}
/** One activity chosen by the manager. `points` = attribute or familiarity points the squad won in it. */
export interface Entry {day:number;kind:Activity;points:number;attribute?:number;/** individual focus: one attribute per starter, in the roster order */focus?:number[];agents?:string[];delta?:number;}
export interface Condition {rules:typeof CORE_RULES;athletes:Record<string,Vital>;lock:Lock|null;history:Entry[];nexus:Nexus;ai:Record<string,AiClub>;/** INC-09B: Scrim & Friendly invitations and reservations. */agenda:Agenda;}
/** An AI organization: voluntary activities already done (drives the routine) and its own Ascensão Nexus. */
export interface AiClub {done:number;nexus:Nexus;}
export const emptyCondition=():Condition=>({rules:CORE_RULES,athletes:{},lock:null,history:[],nexus:emptyNexus(),ai:{},agenda:emptyAgenda()});
const fresh=():Vital=>({energy:ENERGY_MAX,xp:Array(8).fill(0),up:Array(8).fill(0),agents:{}});
export const masteryOf=(c:Condition,id:string,agent:string):Mastery=>c.athletes[id]?.agents[agent]??{up:0,xp:0};
export const vital=(c:Condition,id:string):Vital=>c.athletes[id]??fresh();
export const energyOf=(c:Condition,id:string)=>c.athletes[id]?.energy??ENERGY_MAX;
export const fatigueOf=(energy:number)=>ENERGY_MAX-energy;
export const pointsWon=(c:Condition,id:string)=>vital(c,id).up.reduce((n,x)=>n+x,0);

/** The athlete as he is today in this career. */
export function effective(a:Athlete,c:Condition):Athlete{
 const v=c.athletes[a.id];
 return v?{...a,attrs:a.attrs.map((x,i)=>x+v.up[i])}:a;
}
/** Base XP of an athlete: grows with potential. POT 80 → 100; limits 52 (POT ≤68) and 148 (POT ≥92). */
export const baseXp=(potential:number)=>100+4*(Math.min(92,Math.max(68,Math.round(potential)))-80);
/** XP needed for the next point of an attribute at `value` (H1 curve × 1.75). */
export const pointCost=(value:number)=>value<60?350:value<70?525:value<80?700:value<90?1050:1400;
export const atCeiling=(a:Athlete,attrs:readonly number[])=>attrs.reduce((n,x)=>n+x,0)+1>8*a.potential;

/** Adds XP (hundredths) by attribute and turns it into points while the athlete has room. `a` is the catalog athlete. */
export function addXp(a:Athlete,v:Vital,gain:readonly (readonly [number,number])[]):Vital{
 const xp=[...v.xp],up=[...v.up];
 for(const [i,units] of gain){
  const attrs=a.attrs.map((x,k)=>x+up[k]);
  if(attrs[i]>=100||atCeiling(a,attrs))continue;
  xp[i]+=units;
  for(;;){
   const now=a.attrs.map((x,k)=>x+up[k]),need=pointCost(now[i])*UNIT;
   if(xp[i]<need||now[i]>=100||atCeiling(a,now))break;
   xp[i]-=need;up[i]++;
  }
 }
 return {...v,xp,up};
}
/** XP of one official series: per map played, at most three maps, no bonus for winning. */
export function matchGain(a:Athlete,maps:number,standout=false):[number,number][]{
 const n=Math.min(XP_MAPS_PER_SERIES,maps),perMap=baseXp(a.potential)*MATCH_XP_PERCENT*(standout?STANDOUT_PERCENT:100)/100,[main,other]=ROLE_FOCUS[a.role];
 return [main,other,7].map((i,k)=>[i,Math.round(perMap*MATCH_SPLIT[k]/100)*n]);
}
const put=(c:Condition,id:string,v:Vital):Condition=>({...c,athletes:{...c.athletes,[id]:v}});
/** Energy spent by one map, applied to each of the athletes who played it. */
export function spendMap(c:Condition,team:readonly Athlete[]):Condition{
 return team.reduce((out,a)=>{const v=vital(out,a.id);return put(out,a.id,{...v,energy:Math.max(0,v.energy-MATCH_MAP)});},c);
}
/** The best of each team in the series: eliminations minus deaths, then eliminations. */
export function standouts(maps:readonly {players?:readonly {id:string;team:'A'|'B';k:number;d:number}[]}[]):string[]{
 const sum=new Map<string,{team:string;k:number;d:number}>();
 for(const m of maps)for(const p of m.players??[]){const s=sum.get(p.id)??{team:p.team,k:0,d:0};s.k+=p.k;s.d+=p.d;sum.set(p.id,s);}
 return ['A','B'].flatMap(t=>[...sum].filter(([,s])=>s.team===t).sort(([x,a],[y,b])=>(b.k-b.d)-(a.k-a.d)||b.k-a.k||(x<y?-1:1)).slice(0,1).map(([id])=>id));
}
export function rewardSeries(c:Condition,team:readonly Athlete[],maps:number,best:readonly string[]=[]):Condition{
 return team.reduce((out,a)=>put(out,a.id,addXp(a,vital(out,a.id),matchGain(a,maps,best.includes(a.id)))),c);
}
/** Agent familiarity: `base` is the founding value (85 main, 65 second, 45 third). XP in hundredths, cost by the current level. */
export function addAgentXp(m:Mastery,base:number,units:number):Mastery{
 let {up,xp}=m;
 if(base+up>=100)return m;
 xp+=units;
 while(base+up<100&&xp>=agentCost(base+up)*UNIT){xp-=agentCost(base+up)*UNIT;up++;}
 return {up,xp};
}
const tire=(v:Vital):Vital=>({...v,energy:Math.max(0,v.energy-SESSION_ENERGY)});
/** Attribute session: each participant works on one attribute, in the order of `team`. */
export function attributeSession(c:Condition,team:readonly Athlete[],focus:readonly number[]):Condition{
 return team.reduce((out,a,i)=>put(out,a.id,tire(addXp(a,vital(out,a.id),[[focus[i],sessionXp(a,focus[i])*UNIT]]))),c);
}
export interface Study {athlete:Athlete;agent:string;base:number;}
/** Collective agent session: each participant studies one of their three agents. */
export function agentSession(c:Condition,studies:readonly Study[]):Condition{
 return studies.reduce((out,{athlete,agent,base})=>{const v=vital(out,athlete.id);return put(out,athlete.id,tire({...v,agents:{...v.agents,[agent]:addAgentXp(v.agents[agent]??{up:0,xp:0},base,AGENT_XP*UNIT)}}));},c);
}
export interface Club {id:string;athletes:readonly string[];rest:boolean;}
/** End of day: everyone recovers overnight (+8); a club that rested gets +26 instead. */
export function closeDay(c:Condition,clubs:readonly Club[]):Condition{
 const out:Record<string,Vital>={...c.athletes};
 for(const club of clubs)for(const id of club.athletes){const v=out[id];if(v)out[id]={...v,energy:Math.min(ENERGY_MAX,v.energy+(club.rest?REST:NIGHT))};}
 return {...c,athletes:out,lock:null};
}
const KINDS=['rest','attributes','agents','ranked','scrim','amistoso'];
/** Save-integrity check. */
export function conditionProblem(c:any,day:number,known:(id:string)=>boolean):string|null{
 if(!c||typeof c!=='object'||c.rules!==CORE_RULES||!c.athletes||typeof c.athletes!=='object')return 'Condição do elenco inválida.';
 const count=(n:unknown)=>Number.isInteger(n)&&(n as number)>=0,eight=(x:unknown)=>Array.isArray(x)&&x.length===8&&x.every(count);
 for(const [id,v] of Object.entries<any>(c.athletes))
  if(!known(id)||!v||!count(v.energy)||v.energy>ENERGY_MAX||!eight(v.xp)||!eight(v.up)||!v.agents||typeof v.agents!=='object'||Object.values<any>(v.agents).some(m=>!m||!count(m.up)||!count(m.xp)))return 'Condição de atleta inválida.';
 if(c.lock!==null&&(!c.lock||!KINDS.includes(c.lock.kind)||c.lock.day!==day))return 'Agenda do dia inválida.';
 if(!Array.isArray(c.history)||c.history.some((e:any)=>!e||!KINDS.includes(e.kind)||!count(e.points)||!count(e.day)||e.day<1||e.day>day||e.focus!==undefined&&!(Array.isArray(e.focus)&&e.focus.length===5&&e.focus.every((i:unknown)=>count(i)&&(i as number)<8))))return 'Histórico de treino inválido.';
 if(new Set(c.history.map((e:any)=>e.day)).size!==c.history.length)return 'Histórico de treino inválido.';
 if(!c.ai||typeof c.ai!=='object'||Object.entries<any>(c.ai).some(([slot,x])=>!FOUNDERS.some(f=>f.slot===slot)||!x||!count(x.done)||nexusProblem(x.nexus,day)!==null))return 'Organizações da IA inválidas.';
 return agendaProblem(c.agenda,day)??nexusProblem(c.nexus,day);
}
