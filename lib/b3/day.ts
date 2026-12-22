/** Glue between the career clock and the squad condition: who played today, and whether the manager may rest. */
import {CATALOG} from './catalog.ts';
import {closeDay} from './condition.ts';
import type {Condition} from './condition.ts';
import {officialOn} from './calendar.ts';
import {scheduleOn} from './circuit.ts';
import {FOUNDERS} from './organization.ts';
import type {Competition} from './standings.ts';

/** Closes `day` for the 12 organizations. The manager's squad takes the slot `mine`. */
export function settleNight(condition:Condition,day:number,competition:Competition,mine:string,roster:readonly string[]):Condition{
 const played=new Set([...competition.results,...competition.cup].filter(r=>r.day===day).flatMap(r=>[r.a,r.b]));
 return closeDay(condition,day,FOUNDERS.map(f=>({id:f.slot,manager:f.slot===mine,played:played.has(f.slot),athletes:f.slot===mine?roster:CATALOG.clubs[f.slot]??[]})));
}
/** Why the manager cannot choose to rest today, or null. */
export function restProblem(condition:Condition,day:number,competition:Competition,mine:string):string|null{
 if(condition.lock?.day===day)return 'O descanso de hoje já está definido.';
 if(officialOn(day)||scheduleOn(day,competition).some(f=>f.a===mine||f.b===mine))return 'Hoje é dia de partida oficial.';
 return null;
}
export const chooseRest=(condition:Condition,day:number,competition:Competition,mine:string):Condition=>
 restProblem(condition,day,competition,mine)?condition:{...condition,lock:{day,kind:'rest'}};
