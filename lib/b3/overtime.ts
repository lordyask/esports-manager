import {sha256} from '../../src/hash.ts';
import type {Decider} from '../../src/map.ts';

/**
 * Direction rule of 21/12: overtime is won by two rounds up to 20–20; at 20–20 the next round decides (21–20).
 * No map exceeds 41 rounds, whatever the series format. Results record the rule; maps without it are historical.
 */
export const OT_RULE='ot-wb2-20x20-sd';
export const OT_TIE=20;
export const MAX_ROUNDS=OT_TIE*2+1;
/** Side of the decisive round: a reproducible draw from the map seed, so neither slot A nor the map's first attacker is favoured. */
export const decisiveAttacker=(seed:number):'A'|'B'=>parseInt(sha256(`decider:${seed}`).slice(0,2),16)%2?'B':'A';
export const deciderFor=(seed:number):Decider=>({tie:OT_TIE,attacking:decisiveAttacker(seed)});
/** A final score reachable under the rule: 13 with at most 11, win by two on an even overtime round, or 21–20. */
export function legalScore(a:number,b:number):boolean{
 const hi=Math.max(a,b),lo=Math.min(a,b);
 return (hi===13&&lo>=0&&lo<=11)||(hi>=14&&hi<=OT_TIE+1&&hi-lo===2&&(hi+lo)%2===0)||(hi===OT_TIE+1&&lo===OT_TIE);
}
