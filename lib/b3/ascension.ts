/**
 * INC-09A: the manager's Ranked activity (placement series and regular BO1 queue) on top of the Training Core.
 * Each draw depends only on the organization and on the number of the series or match, so reloading never re-rolls a result.
 */
import {sha256} from '../../src/hash.ts';
import {ATHLETES} from './catalog.ts';
import {ovr} from './athletes.ts';
import type {Athlete} from './athletes.ts';
import {officialOn} from './calendar.ts';
import {scheduleOn} from './circuit.ts';
import {pickAgents} from './engine-adapter.ts';
import {TRAIN_FROM,TRAIN_MIN_ABOVE,UNIT,addXp,baseXp,effective,energyOf,fatigueOf,masteryOf,vital} from './condition.ts';
import type {Condition} from './condition.ts';
import {PLACEMENT_OPPONENTS,nextMmr,nextRank,npDelta,placementNp,queueOpponent,rankOf,winChance} from './nexus.ts';
import type {Competition} from './standings.ts';
import type {Nexus} from './nexus.ts';

export const PLACEMENT_ENERGY=5,PLACEMENT_MIN_ABOVE=50,RANKED_ENERGY=8,RANKED_PER_DAY=3;
/** Ranked XP, percent of the base XP: each finished placement series, then the 1st, 2nd and 3rd queue match of a day. */
export const PLACEMENT_XP=25,QUEUE_XP:readonly number[]=[25,20,20];
/** How the XP is split: Mira 40, Movimentação 25, Leitura 20, Emocional 15. */
export const RANKED_SHARE:readonly (readonly [number,number])[]=[[0,40],[1,25],[3,20],[7,15]];

/**
 * Strength of the five starters in ranked: average OVR with trained attributes, plus the trained familiarity of the
 * agent each one plays (+10 ≈ +0.9 OVR, as measured in the engine), minus the same tiredness penalty the engine applies.
 */
export function teamStrength(roster:readonly string[],c:Condition):number{
 const team=roster.map(id=>ATHLETES.get(id)!),picks=pickAgents(team);
 return team.reduce((n,a,i)=>{
  const tired=Math.max(0,fatigueOf(energyOf(c,a.id))-40)/60*.10;
  return n+(ovr(effective(a,c))+.09*masteryOf(c,a.id,picks[i].agent).up)*(1-tired);
 },0)/team.length;
}
const roll=(salt:string,key:string)=>parseInt(sha256(`nexus:${salt}:${key}`).slice(0,8),16)/2**32;
export const placementDone=(c:Condition)=>c.nexus.placement.length>=PLACEMENT_OPPONENTS.length;
export const matchesOn=(c:Condition,day:number)=>c.nexus.matches.filter(m=>m.day===day).length;

/** Why the manager cannot play the next placement series or queue match today, or null. */
export function rankedProblem(c:Condition,day:number,competition:Competition,mine:string,roster:readonly string[]):string|null{
 if(c.lock?.day===day&&c.lock.kind!=='ranked')return c.lock.kind==='rest'?'Hoje é dia de descanso.':'A atividade de hoje já foi feita.';
 if(officialOn(day)||scheduleOn(day,competition).some(f=>f.a===mine||f.b===mine))return 'Hoje é dia de partida oficial.';
 if(day<TRAIN_FROM)return 'A Ascensão Nexus abre em 04/01, depois da fundação.';
 if(c.nexus.placement.some(s=>s.day===day))return 'Uma série classificatória por dia. Avance o dia.';
 if(matchesOn(c,day)>=RANKED_PER_DAY)return `As ${RANKED_PER_DAY} partidas ranqueadas de hoje já foram jogadas.`;
 const min=placementDone(c)?TRAIN_MIN_ABOVE:PLACEMENT_MIN_ABOVE;
 if(roster.some(id=>energyOf(c,id)<=min))return `Há titular com energia ${min} ou menos. Descanse antes de jogar.`;
 return null;
}
const spend=(c:Condition,team:readonly Athlete[],cost:number):Condition=>({...c,athletes:{...c.athletes,...Object.fromEntries(team.map(a=>{const v=vital(c,a.id);return [a.id,{...v,energy:Math.max(0,v.energy-cost)}];}))}});
const reward=(c:Condition,team:readonly Athlete[],percent:number):Condition=>({...c,athletes:{...c.athletes,...Object.fromEntries(team.map(a=>[a.id,addXp(a,vital(c,a.id),RANKED_SHARE.map(([i,share])=>[i,Math.round(baseXp(a.potential)*UNIT*percent*share/10000)] as const))]))}});
/** Keeps one history line per day, adding the attribute points won and the NP change of the day. */
function log(c:Condition,day:number,before:Condition,team:readonly Athlete[],delta:number):Condition{
 const won=(x:Condition)=>team.reduce((n,a)=>n+vital(x,a.id).up.reduce((s,v)=>s+v,0),0);
 const old=c.history.find(e=>e.day===day);
 const entry={day,kind:'ranked' as const,points:(old?.points??0)+won(c)-won(before),delta:(old?.delta??0)+delta};
 return {...c,lock:{day,kind:'ranked'},history:[...c.history.filter(e=>e.day!==day),entry]};
}
/**
 * One placement series or one queue match of any organization: energy, XP and NP follow the same rules for everyone.
 * Returns the squad condition (energy and XP) and the organization's new Ascensão state.
 */
function step(c:Condition,n:Nexus,day:number,roster:readonly string[],salt:string):{condition:Condition;nexus:Nexus}{
 const team=roster.map(id=>ATHLETES.get(id)!);
 if(n.placement.length<PLACEMENT_OPPONENTS.length){
  const series=n.placement.length,opponent=PLACEMENT_OPPONENTS[series];
  let now=c,won=0,lost=0;
  while(won<3&&lost<3){
   if(roll(salt,`placement:${series}:${won+lost}`)<winChance(teamStrength(roster,now),opponent))won++;else lost++;
   now=spend(now,team,PLACEMENT_ENERGY);
  }
  const placement=[...n.placement,{day,opponent,won,lost}];
  const np=placement.length===PLACEMENT_OPPONENTS.length?placementNp(placement):null;
  return {condition:reward(now,team,PLACEMENT_XP),nexus:{...n,placement,np,rank:np===null?null:rankOf(np),peakRank:np===null?null:rankOf(np)}};
 }
 const index=n.matches.length,strength=teamStrength(roster,c),today=n.matches.filter(m=>m.day===day).length;
 const opponent=queueOpponent(n.np!,strength,n.mmr,roll(salt,`queue:${index}:opponent`));
 const won=roll(salt,`queue:${index}:result`)<winChance(strength,opponent);
 const delta=npDelta(n.np!,opponent,won),np=Math.max(0,n.np!+delta),rank=nextRank(n.rank!,np);
 return {condition:reward(spend(c,team,RANKED_ENERGY),team,QUEUE_XP[today]),nexus:{...n,np,rank,peakRank:Math.max(n.peakRank!,rank),mmr:nextMmr(n.mmr,opponent,won),matches:[...n.matches,{day,opponent,won,delta,np,rank}]}};
}
/** Plays the next step of Ascensão Nexus for the manager (no side effect). Throws a player-readable reason. */
export function playRanked(c:Condition,day:number,competition:Competition,mine:string,roster:readonly string[],salt:string):Condition{
 const problem=rankedProblem(c,day,competition,mine,roster);if(problem)throw new Error(problem);
 const next=step(c,c.nexus,day,roster,salt);
 return log({...next.condition,nexus:next.nexus},day,c,roster.map(id=>ATHLETES.get(id)!),(next.nexus.np??0)-(c.nexus.np??next.nexus.np??0));
}
/**
 * The Ranked day of an AI organization: one placement series, or up to three queue matches while every starter keeps
 * at least `keep` energy (the AI planner never plays itself into the rest zone before a match).
 */
export function aiRanked(c:Condition,n:Nexus,day:number,roster:readonly string[],salt:string,keep:number):{condition:Condition;nexus:Nexus}{
 let out=step(c,n,day,roster,salt);
 if(n.placement.length<PLACEMENT_OPPONENTS.length)return out;
 for(let i=1;i<RANKED_PER_DAY&&roster.every(id=>energyOf(out.condition,id)>=keep);i++)out=step(out.condition,out.nexus,day,roster,salt);
 return out;
}
