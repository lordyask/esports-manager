import {sha256} from '../../src/hash.ts';
import {ATTACKS,DEFENSES} from '../../src/strategies.ts';
import type {TeamPlan,AttackPlan,DefensePlan} from '../../src/tactical-types.ts';

/**
 * First PROVISIONAL repertory (id "provisional-1"). It exists only to validate the integration of the engine with the competitions.
 * It is NOT the strategic experience of the First Journey: the Tactical System Overhaul will replace it.
 * Deterministic, uses only strategies that exist in the current engine, and is decoupled from the competition structure:
 * the runner receives a `PlanProvider`, so swapping it changes nothing else.
 */
export interface PlanProvider {id:string;/** `match` identifies the map; providers that vary by map use it. */plan(club:string,side:'A'|'B',round:number,match?:string):TeamPlan;}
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
export const REPERTORY:PlanProvider={
 id:'provisional-2',
 plan(club,_side,round,match=''){
  const own=PROVISIONAL.plan(club,'A',0),key=`${match}:${club}:${round}`;
  return {attack:mixed(ATTACK_SHARE,own.attack,`attack:${key}`),defense:mixed(DEFENSE_SHARE,own.defense,`defense:${key}`),site:roll(`site:${key}`,2)?'A':'B'};
 },
};
/** Repertory of a match already started: it ends with the one it began with. */
export const repertoryOf=(id?:string):PlanProvider=>id===PROVISIONAL.id?PROVISIONAL:REPERTORY;
