import {MECHANICS} from '../../src/content.ts';
import {AGENTS} from '../../src/abilities.ts';
import type {Agent} from '../../src/abilities.ts';
import type {Attributes} from '../../src/rules.ts';
import type {Profile,TeamPlan,SimEvent} from '../../src/tactical-types.ts';
import {deciderFor} from './overtime.ts';
import {B3_BALANCE} from './balance.ts';
import {CATALOG} from './catalog.ts';
import {createMap,attackingTeam} from '../../src/map.ts';
import {advanceSession,automaticBuys} from '../game.ts';
import type {Session} from '../game.ts';
import type {Athlete} from './athletes.ts';

/**
 * INC-04 technical proof. Connects the founding catalog (v0.2) to the existing Beta 2 engine WITHOUT changing the engine.
 * Extension points used: `Profile` (input), `createMap`, `advanceSession` with a `RoundCommand` carrying a `TeamPlan` per side.
 * Strategy selection is intentionally external (`plans`), because the strategy system is being redesigned.
 */
export const ROLE:Record<Athlete['role'],NonNullable<Profile['role']>>={Entry:'Entry','Second Entry':'Second',Support:'Support',Anchor:'Anchor',Lurker:'Lurker','Main OP':'Main OP'};
const FAMILIARITY=[85,65,45];
const known=(a:string):a is Agent=>(AGENTS as readonly string[]).includes(a);

/** Founding squads keep the line-up the balance was validated with (preferred agent first, first free wins). */
const FOUNDING=new Set(Object.values(CATALOG.clubs).map(ids=>ids.join()));
function firstFree(team:readonly Athlete[]):{agent:Agent;familiarity:number}[]|null{
 const used=new Set<string>(),out:{agent:Agent;familiarity:number}[]=[];
 for(const a of team){
  const order=[a.main,a.second,a.third],i=order.findIndex(x=>known(x)&&!used.has(x));if(i<0)return null;
  used.add(order[i]);out.push({agent:order[i] as Agent,familiarity:FAMILIARITY[i]});
 }
 return out;
}
/**
 * One agent per athlete, never repeated inside a team: the combination with the highest total founding familiarity.
 * Fixed tie-break: the first athlete of the roster keeps the preferred agent, then the second, and so on. Training is not
 * considered, so the default line-up never changes during a career.
 */
export function pickAgents(team:readonly Athlete[]):{agent:Agent;familiarity:number}[]{
 const validated=FOUNDING.has(team.map(a=>a.id).join())?firstFree(team):null;if(validated)return validated;
 type Pick={agent:Agent;familiarity:number};
 let best:Pick[]|null=null,top=-1;
 const search=(at:number,picks:Pick[],total:number)=>{
  if(at===team.length){if(total>top){best=picks;top=total;}return;}
  const a=team[at];
  [a.main,a.second,a.third].forEach((x,i)=>{if(known(x)&&!picks.some(p=>p.agent===x))search(at+1,[...picks,{agent:x,familiarity:FAMILIARITY[i]}],total+FAMILIARITY[i]);});
 };
 search(0,[],0);
 if(!best)throw new Error(`Estes atletas não têm ${team.length} agentes diferentes entre os que conhecem. Troque um deles.`);
 return best;
}
/** Agents picked by the manager, following the roster order: each from the athlete's own three and never repeated. */
export function chosenAgents(team:readonly Athlete[],chosen:readonly string[]):{agent:Agent;familiarity:number}[]{
 if(chosen.length!==team.length||new Set(chosen).size!==chosen.length)throw new Error('Cada titular precisa de um agente diferente.');
 return team.map((a,i)=>{const at=[a.main,a.second,a.third].indexOf(chosen[i]);if(at<0||!known(chosen[i]))throw new Error(`Agente fora do repertório de ${a.nick}.`);return {agent:chosen[i] as Agent,familiarity:FAMILIARITY[at]};});
}
export function toProfiles(team:readonly Athlete[],side:'A'|'B',fatigue?:(id:string)=>number,trained?:(id:string,agent:string)=>number,chosen?:readonly string[]):Profile[]{
 const picks=chosen?chosenAgents(team,chosen):pickAgents(team);
 return team.map((a,i)=>({id:`${side}:${a.id}`,team:side,agent:picks[i].agent,role:ROLE[a.role],igl:a.igl,attrs:[...a.attrs] as Attributes,agentFamiliarity:Math.min(100,picks[i].familiarity+(trained?.(a.id,picks[i].agent)??0)),mapFamiliarity:50,morale:70,fatigue:fatigue?.(a.id)??10,weapon:a.role==='Main OP'?'precision' as const:'basic' as const,shield:0,charges:[false,false,false] as [boolean,boolean,boolean],ult:0}));
}
/** Eliminations and deaths of one map, counted from the engine events as they happen (no replay is stored). */
export interface PlayerLine {id:string;team:'A'|'B';k:number;d:number;}
export function tally(){
 const kills:Record<string,number>={},deaths:Record<string,number>={};
 return {
  // `eliminated`: actor is the victim, target is who eliminated.
  add(events:readonly SimEvent[]){for(const e of events)if(e.kind==='eliminated'&&e.actor){deaths[e.actor]=(deaths[e.actor]??0)+1;if(e.target)kills[e.target]=(kills[e.target]??0)+1;}},
  lines:(a:readonly Athlete[],b:readonly Athlete[]):PlayerLine[]=>([['A',a],['B',b]] as const).flatMap(([team,list])=>list.map(x=>({id:x.id,team,k:kills[`${team}:${x.id}`]??0,d:deaths[`${team}:${x.id}`]??0}))),
 };
}
export interface MapOutcome {session:Session;scoreA:number;scoreB:number;winner:'A'|'B';rounds:number;}
/** Plays one full map between two athlete lists. Deterministic for the same inputs. `plan` is called each round for each side. */
export function simulateMap(a:readonly Athlete[],b:readonly Athlete[],o:{id:string;seed:number;initialAttack?:'A'|'B';plan:(side:'A'|'B',round:number)=>TeamPlan;fatigue?:(id:string)=>number;trained?:(id:string,agent:string)=>number;/** Agents of team A. */agentsA?:readonly string[];/** `null` runs the engine without the balance rule (controls and tests). */balance?:typeof B3_BALANCE|null;onRound?:(attacking:'A'|'B',winner:'A'|'B',events:readonly SimEvent[])=>void}):MapOutcome{
 const profiles=[...toProfiles(a,'A',o.fatigue,o.trained,o.agentsA),...toProfiles(b,'B',o.fatigue,o.trained)];
 const names=Object.fromEntries([...a.map(x=>[`A:${x.id}`,x.nick]),...b.map(x=>[`B:${x.id}`,x.nick])]);
 const accounts=(t:'A'|'B')=>profiles.filter(p=>p.team===t).map(p=>({id:p.id,credits:1000,weapon:p.weapon,shield:0,charges:p.charges,ult:0}));
 let s:Session={mechanics:structuredClone(MECHANICS),id:o.id,map:'doca-v2',seed:o.seed,profiles,names,state:createMap(accounts('A'),accounts('B'),o.initialAttack??'A',undefined,deciderFor(o.seed)),records:[]};
 const balance=o.balance===undefined?B3_BALANCE:o.balance;if(balance)s.balance=balance;
 while(s.state.phase!=='finished'){
  const attacking=attackingTeam(s.state);
  s=advanceSession(s,{id:`${o.id}:round:${s.state.rounds}`,revision:s.state.rounds,buys:automaticBuys(s),plans:{A:o.plan('A',s.state.rounds),B:o.plan('B',s.state.rounds)}});
  if(o.onRound){const r=s.records[s.records.length-1].result;o.onRound(attacking,r.winner as 'A'|'B',r.events as SimEvent[]);}
 }
 const sc=s.state.score as unknown as Record<'A'|'B',number>;
 return {session:s,scoreA:sc.A,scoreB:sc.B,winner:s.state.winner as 'A'|'B',rounds:s.state.rounds};
}
