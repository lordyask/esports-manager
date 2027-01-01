import type {Sector} from './rules.ts';
import type {DefensePlan,TacticalRole} from './tactical-types.ts';
/**
 * Motor r2 (Doca V2): defensive memory, roles and in-game leadership. Applied only to sessions that carry BALANCE_R2, so a match
 * recorded under an earlier rule is always replayed exactly as it was.
 */
export const R2={
 /** Team memory of the site under pressure: reaction before a rotation and how long it is kept after the last sighting. */
 reactBaseMs:1800,reactPerPointMs:14,/** the reserve of a Retomada and the forward group of an Agressiva answer sooner */react:{balanced:1,reading:1,retake:.4,aggressive:0} as Record<DefensePlan,number>,
 /** Score of the defenders holding the middle in an Agressiva. */
 forward:15,
 holdBaseMs:10000,holdPerPointMs:80,
 /** An Anchor leaves the site before the plant only when this many opponents are seen at the other one. */
 anchorLeaves:4,
 /** Score points of each role in its own situation (1 point = 0.5% of hit chance). */
 entry:9,second:12,support:5,anchor:8,lurker:15,mainOp:9,
 tradeMs:4000,lurkMs:10000,
 /** Replace the DBO-04-B values, which compensated the defenders that kept walking back. */
 defensiveRecoveryMs:1000,defensivePositioning:1,fastSpacingMs:1100,
 /** In a Controle, this many go through the middle (in approach order); the others wait on the main route. */
 control:3,
 /** A repeated role yields less: first, second, then nothing. */
 repeat:[1,.5,0,0,0],
 /** Coordination lost by the whole team for each repeated role. */
 crowd:1.3,
 supportCastMs:150,supportDuration:.25,
 /** Per attribute point away from 50: composure when outnumbered or hurt, communication beside a teammate, discipline while holding, utility while an own ability is active. */
 composure:.12,communication:.1,discipline:.08,utility:.2,
 /** Score while an acceleration is active: harder to follow in a duel. */
 agility:20,
 /** Collective score from the leader, per index point away from 50. */
 leader:.03,
 /** Every attribute now counts somewhere, so the base score weighs less, to contain blowouts. */
 base:.65,
 /** Outside a Controle the order of the manager stands: once per round, on seeing this many defenders in the chosen site, a good leader may call the other one. */
 crowded:3,
 fallenLeader:.8,noLeader:.7,
} as const;
/** Ability numbers of the motor r2. Names, kinds and costs do not change. */
export const TUNED:Record<string,{cast?:number;duration?:number;value?:number}>={
 'Aceleração':{cast:250},'Salto tático':{cast:250,duration:6000,value:32},'Cortina curta':{cast:250},
 'Clarão':{cast:500,duration:1500},'Carga de ruptura':{value:2800},
 'Nuvem':{cast:250},'Linha opaca':{cast:250},'Zona incandescente':{value:1600},
 'Plano Prismático':{cast:250},'Desvio':{value:1600},'Ângulo Morto':{duration:6000},
};
type Member={id:string;role?:TacticalRole;slot?:number};
const byRole=(order:TacticalRole[])=>(a:Member,b:Member)=>order.indexOf(a.role??'Support')-order.indexOf(b.role??'Support')||(a.slot??0)-(b.slot??0);
const HOLD:TacticalRole[]=['Anchor','Main OP','Support','Second','Entry','Lurker'];
const APPROACH:TacticalRole[]=['Lurker','Entry','Support','Second','Main OP','Anchor'];
/** Who holds each place: Anchors on the sites, Lurker in the middle. */
export const defenseOrder=<T extends Member>(team:readonly T[]):T[]=>[...team].sort(byRole(HOLD));
/** Even positions take the flank in a divided attack: Lurker, Support and Main OP; Entry and Second Entry open the main route. */
export const attackOrder=<T extends Member>(team:readonly T[]):T[]=>[...team].sort(byRole(APPROACH));
type Spot='A'|'B'|'mid'|'gallery';
const SPOTS:Record<DefensePlan,readonly Spot[]>={balanced:['A','B','A','B','mid'],reading:['A','B','A','B','mid'],retake:['A','B','gallery','gallery','gallery'],aggressive:['A','B','mid','mid','mid']};
/** Default places of a plan, in the order of defenseOrder. Expecting a site moves the last one to it. */
export const defenseSpots=(plan:{defense:DefensePlan;expect?:'A'|'B'}):readonly Spot[]=>plan.expect?[...SPOTS[plan.defense].slice(0,4),plan.expect]:SPOTS[plan.defense];
const ZONE_A:Sector[]=['A','cover_a','corridor_a','reception','link_a','gallery_a'],ZONE_B:Sector[]=['B','cover_b','corridor_b','maintenance','link_b','gallery_b'];
export const zoneOf=(s:Sector):'A'|'B'|null=>ZONE_A.includes(s)?'A':ZONE_B.includes(s)?'B':null;
/** Quality of the in-game leader: reading, communication, discipline and composure. */
export const leadership=(attrs:readonly number[])=>attrs[3]*.35+attrs[5]*.30+attrs[6]*.20+attrs[7]*.15;
