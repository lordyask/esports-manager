import {sha256} from '../../src/hash.ts';
import {ATTACKS,DEFENSES} from '../../src/strategies.ts';
import type {TeamPlan,AttackPlan,DefensePlan} from '../../src/tactical-types.ts';

/**
 * PROVISIONAL repertory (id "provisional-1"). It exists only to validate the integration of the engine with the competitions.
 * It is NOT the strategic experience of the First Journey: the Tactical System Overhaul will replace it.
 * Deterministic, uses only strategies that exist in the current engine, and is decoupled from the competition structure:
 * the runner receives a `PlanProvider`, so swapping it changes nothing else.
 */
export interface PlanProvider {id:string;plan(club:string,side:'A'|'B',round:number):TeamPlan;}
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
