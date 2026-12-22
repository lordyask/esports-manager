/** Glue between the career clock and the squad condition: the manager's daily activity and the AI clubs' routine. */
import {ATHLETES,CATALOG} from './catalog.ts';
import type {Athlete} from './athletes.ts';
import {AI_REST_BELOW,TRAIN_FROM,TRAIN_MIN_ABOVE,agentSession,attributeSession,closeDay,energyOf,masteryOf} from './condition.ts';
import type {Condition,Entry,Study} from './condition.ts';
import {officialOn} from './calendar.ts';
import {scheduleOn} from './circuit.ts';
import {pickAgents} from './engine-adapter.ts';
import {FOUNDERS} from './organization.ts';
import type {Competition} from './standings.ts';

/** AI routine on a free day: two attribute sessions and one agent session in every three, focus rotating. */
export const AI_FOCUS=[0,2,3] as const;
const squadOf=(ids:readonly string[])=>ids.map(id=>ATHLETES.get(id)!).filter(Boolean);
/** The agents each starter plays in official series, with their founding familiarity. */
const studiesOf=(team:readonly Athlete[]):Study[]=>pickAgents(team).map((p,i)=>({athlete:team[i],agent:p.agent,base:p.familiarity}));

function aiActivity(c:Condition,day:number,index:number,ids:readonly string[]):{condition:Condition;rest:boolean}{
 if(ids.some(id=>energyOf(c,id)<AI_REST_BELOW))return {condition:c,rest:true};
 if(day<TRAIN_FROM)return {condition:c,rest:false};
 const k=day+index,team=squadOf(ids);
 return {condition:k%3===2?agentSession(c,studiesOf(team)):attributeSession(c,team,AI_FOCUS[Math.floor(k/3)%AI_FOCUS.length]),rest:false};
}
/** Closes `day` for the 12 organizations. The manager's squad takes the slot `mine`. */
export function settleNight(condition:Condition,day:number,competition:Competition,mine:string,roster:readonly string[]):Condition{
 const played=new Set([...competition.results,...competition.cup].filter(r=>r.day===day).flatMap(r=>[r.a,r.b]));
 let now=condition;
 const clubs=FOUNDERS.map((f,index)=>{
  const athletes=f.slot===mine?roster:CATALOG.clubs[f.slot]??[];
  let rest=false;
  if(!played.has(f.slot)){
   if(f.slot===mine)rest=condition.lock?.day===day&&condition.lock.kind==='rest';
   else{const x=aiActivity(now,day,index,athletes);now=x.condition;rest=x.rest;}
  }
  return {id:f.slot,athletes,rest};
 });
 return closeDay(now,clubs);
}
/** Why the manager cannot choose to rest today, or null. */
export function restProblem(condition:Condition,day:number,competition:Competition,mine:string):string|null{
 if(condition.lock?.day===day)return condition.lock.kind==='rest'?'O descanso de hoje já está definido.':'A atividade de hoje já foi feita.';
 if(officialOn(day)||scheduleOn(day,competition).some(f=>f.a===mine||f.b===mine))return 'Hoje é dia de partida oficial.';
 return null;
}
/** Why the squad cannot train today, or null. */
export function trainProblem(condition:Condition,day:number,competition:Competition,mine:string,roster:readonly string[]):string|null{
 const base=restProblem(condition,day,competition,mine);if(base)return base;
 if(day<TRAIN_FROM)return 'Os treinos começam em 04/01, depois da fundação.';
 if(roster.some(id=>energyOf(condition,id)<=TRAIN_MIN_ABOVE))return `Há titular com energia ${TRAIN_MIN_ABOVE} ou menos. Descanse antes de treinar.`;
 return null;
}
const record=(c:Condition,e:Entry):Condition=>({...c,lock:{day:e.day,kind:e.kind},history:[...c.history,e]});
export function chooseRest(condition:Condition,day:number,competition:Competition,mine:string):Condition{
 return restProblem(condition,day,competition,mine)?condition:record(condition,{day,kind:'rest',points:0});
}
export type Choice={kind:'attributes';attribute:number}|{kind:'agents';agents:string[]};
/** Runs the manager's session (no side effect). `agents` follows the roster order. Throws a player-readable reason. */
export function train(condition:Condition,day:number,competition:Competition,mine:string,roster:readonly string[],choice:Choice):Condition{
 const problem=trainProblem(condition,day,competition,mine,roster);if(problem)throw new Error(problem);
 const team=squadOf(roster);
 if(choice.kind==='attributes'){
  if(!Number.isInteger(choice.attribute)||choice.attribute<0||choice.attribute>7)throw new Error('Escolha o atributo do treino.');
  const next=attributeSession(condition,team,choice.attribute);
  const points=team.reduce((n,a)=>n+(next.athletes[a.id].up[choice.attribute]-(condition.athletes[a.id]?.up[choice.attribute]??0)),0);
  return record(next,{day,kind:'attributes',attribute:choice.attribute,points});
 }
 if(choice.agents.length!==team.length)throw new Error('Escolha um agente para cada titular.');
 const studies=team.map((a,i):Study=>{const at=[a.main,a.second,a.third].indexOf(choice.agents[i]);if(at<0)throw new Error(`Agente fora do repertório de ${a.nick}.`);return {athlete:a,agent:choice.agents[i],base:[85,65,45][at]};});
 const next=agentSession(condition,studies);
 const points=studies.reduce((n,s)=>n+masteryOf(next,s.athlete.id,s.agent).up-masteryOf(condition,s.athlete.id,s.agent).up,0);
 return record(next,{day,kind:'agents',agents:[...choice.agents],points});
}
