import {sha256} from '../../src/hash.ts';
import {ATTACKS,DEFENSES} from '../../src/strategies.ts';
import type {TeamPlan,AttackPlan,DefensePlan} from '../../src/tactical-types.ts';

/**
 * First PROVISIONAL repertory (id "provisional-1"). It exists only to validate the integration of the engine with the competitions.
 * It is NOT the strategic experience of the First Journey: the Tactical System Overhaul will replace it.
 * Deterministic, uses only strategies that exist in the current engine, and is decoupled from the competition structure:
 * the runner receives a `PlanProvider`, so swapping it changes nothing else.
 */
export interface PlanProvider {id:string;/** `match` identifies the map; providers that vary by map use it. */plan(club:string,side:'A'|'B',round:number,match?:string,/** what the opponent already showed in this map, oldest first */past?:readonly Shown[]):TeamPlan;}
/** A plan the opponent used in a round of this map, and whether it was attacking. */
export interface Shown {attacked:boolean;plan:TeamPlan;}
const pick=<T extends string>(keys:readonly T[],club:string,salt:string):T=>keys[parseInt(sha256(`${salt}:${club}`).slice(0,8),16)%keys.length];
const ATTACK_KEYS=Object.keys(ATTACKS) as AttackPlan[],DEFENSE_KEYS=Object.keys(DEFENSES) as DefensePlan[];
export const PROVISIONAL:PlanProvider={
 id:'provisional-1',
 plan(club,_side,round){
  // Identity (attack and defense style) is stable per club; the target site alternates by round with a club-specific phase.
  const phase=parseInt(sha256(`site:${club}`).slice(0,2),16)%2;
  return {attack:pick(ATTACK_KEYS,club,'attack'),defense:pick(DEFENSE_KEYS,club,'defense'),site:(round+phase)%2===0?'A':'B'};
 },
};

/**
 * Second provisional repertory. Measured on Doca V2 (24 thousand rounds with random plans), the fixed pairs of the first one
 * decided more than the athletes: control × pressão avançada wins 15% of the attacks and control × retomada 81%, and each
 * club repeated one pair for the whole season. Here every club mixes the strategies round by round around shares close to the
 * equilibrium of that table, and keeps a style: 25% of its rounds always use its signature.
 */
const ATTACK_SHARE:readonly (readonly [AttackPlan,number])[]=[['fast',20],['control',20],['split',35],['feint',25]];
const DEFENSE_SHARE:readonly (readonly [DefensePlan,number])[]=[['balanced',40],['aggressive',20],['retake',10],['reading',30]];
const SIGNATURE=25;
const roll=(key:string,n:number)=>parseInt(sha256(key).slice(0,8),16)%n;
function mixed<T extends string>(shares:readonly (readonly [T,number])[],signature:T,key:string):T{
 if(roll(`${key}:style`,100)<SIGNATURE)return signature;
 let left=roll(`${key}:mix`,100);
 for(const [k,share] of shares){if(left<share)return k;left-=share;}
 return shares[0][0];
}
export const MIXED:PlanProvider={
 id:'provisional-2',
 plan(club,_side,round,match=''){
  const own=PROVISIONAL.plan(club,'A',0),key=`${match}:${club}:${round}`;
  return {attack:mixed(ATTACK_SHARE,own.attack,`attack:${key}`),defense:mixed(DEFENSE_SHARE,own.defense,`defense:${key}`),site:roll(`site:${key}`,2)?'A':'B'};
 },
};
/**
 * Third repertory, measured on the motor r2. It mixes around the equilibrium of the new table and answers an opponent that
 * repeats itself: with the same plan in 3 of the last 4 rounds of that side, most of the next answers are the plan that beats it,
 * and the defense reinforces a site attacked that often. It reads only rounds already played in this map, so a resumed match
 * gives the same answers.
 */
const ATTACK_SHARE_3:readonly (readonly [AttackPlan,number])[]=[['fast',24],['control',28],['split',31],['feint',17]];
const DEFENSE_SHARE_3:readonly (readonly [DefensePlan,number])[]=[['balanced',30],['aggressive',30],['retake',17],['reading',23]];
export const AGAINST_ATTACK:Record<AttackPlan,DefensePlan>={fast:'retake',control:'reading',split:'retake',feint:'aggressive'};
export const AGAINST_DEFENSE:Record<DefensePlan,AttackPlan>={balanced:'split',aggressive:'fast',retake:'control',reading:'split'};
const WINDOW=4,REPEATED=3,ANSWER=60,REINFORCE=35;
/** The value seen in at least 3 of the last 4 rounds. */
export function habit<T>(seen:readonly T[]):T|null{
 const last=seen.slice(-WINDOW);return last.find(v=>last.filter(x=>x===v).length>=REPEATED)??null;
}
export const REPERTORY:PlanProvider={
 id:'adaptive-3',
 plan(club,side,round,match='',past=[]){
  const own=PROVISIONAL.plan(club,'A',0),key=`${match}:${club}:${round}`;
  const plan:TeamPlan={attack:mixed(ATTACK_SHARE_3,own.attack,`attack:${key}`),defense:mixed(DEFENSE_SHARE_3,own.defense,`defense:${key}`),site:roll(`site:${key}`,2)?'A':'B'};
  const attacks=past.filter(p=>p.attacked).map(p=>p.plan),defenses=past.filter(p=>!p.attacked).map(p=>p.plan);
  const attack=habit(attacks.map(p=>p.attack)),defense=habit(defenses.map(p=>p.defense)),site=habit(attacks.map(p=>p.site));
  if(attack&&roll(`answer:${key}`,100)<ANSWER)plan.defense=AGAINST_ATTACK[attack];
  if(defense&&roll(`exploit:${key}`,100)<ANSWER)plan.attack=AGAINST_DEFENSE[defense];
  if(site&&roll(`expect:${key}`,100)<REINFORCE)plan.expect=site;
  return plan;
 },
};
/** Repertory of a match already started: it ends with the one it began with. */
export const repertoryOf=(id?:string):PlanProvider=>id===PROVISIONAL.id?PROVISIONAL:id===MIXED.id?MIXED:REPERTORY;
