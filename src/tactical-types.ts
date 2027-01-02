import type {Attributes,MapId,Range,Sector,Team,Weapon} from './rules.ts';
import type {Actor,RoundEvent,RoundResult} from './round.ts';
import type {Agent,Slot} from './abilities.ts';
import {MAP_CATALOG} from './maps.ts';
export type AttackPlan='fast'|'control'|'split'|'feint';
export type DefensePlan='aggressive'|'balanced'|'retake'|'reading';
export const CURRENT_TACTICAL_POLICY='doca-v2-tactical-r7';
export type TacticalPolicy='doca-v2-tactical-r4'|'doca-v2-tactical-r5'|'doca-v2-tactical-r6'|typeof CURRENT_TACTICAL_POLICY;
export type MovementPolicy='legacy-r1'|'require-ready-r2';
export type TacticalRole='Entry'|'Second'|'Support'|'Anchor'|'Lurker'|'Main OP';
export interface TeamPlan {attack:AttackPlan;defense:DefensePlan;site:'A'|'B';/** Motor r2: the defense reinforces this site. */expect?:'A'|'B';attackInstruction?:'none'|'trade'|'utility'|'preserve';defenseInstruction?:'none'|'trade'|'cautious'|'resources';defenseAssignments?:Record<string,'A'|'B'|'mid'|'gallery'>;}
export interface Profile {id:string;team:Team;agent:Agent;attrs:Attributes;agentFamiliarity:number;mapFamiliarity:number;morale:number;fatigue:number;weapon:Weapon;shield:number;charges:[boolean,boolean,boolean];ult:number;igl?:boolean;role?:TacticalRole;/** 1 in the preferred role; less when improvised (motor r2). */roleFit?:number;}
export interface Buff {kind:'blind'|'disorient'|'speed'|'position'|'slow'|'temporary';until:number;value:number;}
export interface Movement {from:Sector;to:Sector;remaining:number;initial?:number;updated:number;factor:number;token:number;delay:number;step?:boolean;}
export interface Unit extends Actor {roleFit?:number;igl?:boolean;role?:TacticalRole;agent:Agent;attrs:Attributes;agentFamiliarity:number;mapFamiliarity:number;morale:number;fatigue:number;weapon:Weapon;buffs:Buff[];readyAt:number;action:ActionState|null;movement:Movement|null;shotToken:number;shotTarget:string|null;nextDecision:number;}
export interface ActionState {kind:'plant'|'defuse'|'cast'|'destroy';token:number;slot?:Slot;target?:string;sector?:Sector;edge?:[Sector,Sector];edges?:[Sector,Sector][];device?:string;}
export interface Area {id:string;kind:'smoke'|'zone'|'slow'|'safe'|'scan'|'sensor'|'alarm'|'trap'|'delay'|'confinement'|'barrier';team:Team;owner:string;sector:Sector;until:number;edges:string[];value:number;active:boolean;}
export interface Sighting {id:string;sector:Sector;until:number;trackingUntil?:number;tracker?:string;source:string;}
export interface PublicSelf {id:string;team:Team;agent:Agent;sector:Sector;movement?:{from:Sector;to:Sector}|null;neutralizing?:string;life:number;shield:number;charges:[boolean,boolean,boolean];ult:number;usedUlt:boolean;ready:boolean;busy:boolean;action:string|null;role?:TacticalRole;slot?:number;tactical:{entry:number;retake:number;reading:number;communication:number;discipline:number};}
export interface Observation {/** motor r2 */r2?:{focus:{site:'A'|'B';count:number}|null;lurker:string|null};retreatEdge?:string;effects?:{id:string;kind:string;sector:Sector;edges:string[];target?:string;capacity?:number;until:number}[];now:number;self:PublicSelf;allies:PublicSelf[];visible:{id:string;sector:Sector;action:string|null;visibleExits?:string[]}[];known:{id:string;sector:Sector}[];presence:{sector:Sector;present:boolean}[];devices:{id:string;kind:string;sector:Sector}[];blocked:string[];planted:{sector:Sector;deadline:number}|null;attacking:Team;map:MapId;plan:TeamPlan;attackTarget:'A'|'B';feintShifted?:boolean;}
export type Decision={kind:'wait'}|{kind:'move';to:Sector;intent?:'preserve'}|{kind:'plant'|'defuse'}|{kind:'destroy';device:string}|{kind:'cast';slot:Slot;sector?:Sector;target?:string;edge?:[Sector,Sector];edges?:[Sector,Sector][]};
export interface SimEvent extends RoundEvent {sector?:Sector;ability?:string;amount?:number;team?:Team;}
export interface SimulationResult extends RoundResult {events:SimEvent[];kills:Record<string,number>;rng:{combat:number;decisions:number};processed:number;abilityUses:Record<string,number>;}
/** Versioned balance rule of a session. Absent = the engine exactly as before. DBO-04-B (candidate, Doca V2 only). */
export const BALANCE_DBO04B='dbo04-b-r1';
/** Motor r2: keeps DBO-04-B and adds the rules of motor-r2.ts. */
export const BALANCE_R2='b3-motor-r2';
/** Motor r3: the motor r2 with the rules of motor-r3.ts. */
export const BALANCE_R3='b3-motor-r3';
export type Balance=typeof BALANCE_DBO04B|typeof BALANCE_R2|typeof BALANCE_R3;
export const knownBalance=(b:unknown):b is Balance=>b===BALANCE_DBO04B||b===BALANCE_R2||b===BALANCE_R3;
export const DBO04B={secondPreparationMs:2500,fastSpacingMs:650,defensiveRecoveryMs:500,defensivePositioning:1.05} as const;
export interface SimulationOptions {balance?:Balance;/** Motor r3: teams with nothing to gain from saving weapons (last round before a reset, map point against). */allIn?:Team[];map:MapId;attacking:Team;seed:number;plans:Record<Team,TeamPlan>;tacticalPolicy?:TacticalPolicy;movementPolicy?:MovementPolicy;teamwork?:Partial<Record<Team,number>>;ai?:boolean;autoFire?:boolean;initial?:Partial<Record<string,{sector?:Sector;life?:number}>>;script?:{at:number;actor:string;decision:Decision}[];}
export const rangeFor=(map:MapId,sector:Sector):Range=>sector==='mid'?'medium':MAP_CATALOG[map].range;
