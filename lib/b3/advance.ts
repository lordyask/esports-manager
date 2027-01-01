/**
 * One career day as a pure step, shared by "Avançar dia" and "Avançar até a próxima decisão", so both always process a day
 * the same way. It never accepts, spends, trains or plays for the manager.
 */
import {bookedOn,endDay,respond,startDay} from './agenda.ts';
import type {Change} from './agenda.ts';
import {ATHLETES} from './catalog.ts';
import {DAYS,dateOf,dm} from './calendar.ts';
import {played,scheduleOn} from './circuit.ts';
import type {AnyFixture} from './circuit.ts';
import {advanceDay,blocker,recordDay} from './clock.ts';
import type {Clock,Me,Message} from './clock.ts';
import {TIRED_BELOW,energyOf} from './condition.ts';
import type {Condition} from './condition.ts';
import {settleNight} from './day.ts';
import {processPayments,status} from './finance.ts';
import type {Finance} from './finance.ts';
import type {Competition,CupResult,SeriesResult} from './standings.ts';

export interface Career {clock:Clock;finance:Finance;inbox:Message[];competition:Competition;condition:Condition;}
export interface Who {me:Me;roster:readonly string[];/** identifies the career in every reproducible draw */salt:string;}
/** Plays the given series and returns the results with the squads after them. The caller loads the engine. */
export type Play=(fixtures:readonly AnyFixture[],condition:Condition)=>Promise<{results:(SeriesResult|CupResult)[];condition:Condition}>;

export const withNew=(list:readonly Message[],add:readonly Message[])=>[...list,...add.filter(m=>!list.some(x=>x.id===m.id))];
export const unreadNotes=(c:Change):Message[]=>c.notes.map(n=>({...n,read:false}));
const open=(c:Career)=>{const done=played(c.competition);return scheduleOn(c.clock.day,c.competition).filter(f=>!done.has(f.id));};

/** The series the manager played; `athletes` are the ten who played it, the only ones that come back changed. */
export interface Own {result:SeriesResult|CupResult;condition:Condition;athletes:readonly string[];}
/** Plays and records the official series still open today. A series already played by the manager enters as it is, in the same write. */
export async function settleOfficial(c:Career,w:Who,play:Play,own?:Own):Promise<{career:Career;count:number}>{
 const today=open(c);if(own&&!today.some(f=>f.id===own.result.id))throw new Error('Esta série já foi registrada.');
 const rest=own?today.filter(f=>f.id!==own.result.id):today,done=rest.length?await play(rest,c.condition):{results:[],condition:c.condition};
 const p=own?{results:today.map(f=>f.id===own.result.id?own.result:done.results.find(r=>r.id===f.id)!),condition:{...done.condition,athletes:{...done.condition.athletes,...Object.fromEntries(own.athletes.map(id=>[id,own.condition.athletes[id]]))}}}:done;
 const d=recordDay(c.clock,c.competition,p.results,w.me,c.finance);
 return {career:{clock:d.clock,finance:d.finance??c.finance,inbox:withNew(c.inbox,d.messages),competition:d.competition,condition:p.condition},count:p.results.length};
}
/** Moves to the next day. Official series that do not involve the manager are settled in the same step. Throws a player-readable reason. */
export async function nextDay(c:Career,w:Who,play:Play):Promise<{career:Career;count:number}>{
 const r=advanceDay(c.clock,c.finance,c.inbox,c.competition,w.me);if(!r.ok)throw new Error(r.reason);
 const ctx={condition:c.condition,day:c.clock.day,competition:c.competition,mine:w.me.id,roster:w.roster,salt:w.salt},closing=endDay(ctx);
 let now:Career={clock:r.clock,finance:r.finance,competition:r.competition,inbox:withNew(r.inbox,unreadNotes(closing)),condition:settleNight(closing.condition,c.clock.day,c.competition,w.me.id,w.roster,w.salt)},count=0;
 const today=open(now);
 if(today.length&&!today.some(f=>f.a===w.me.id||f.b===w.me.id)){const s=await settleOfficial(now,w,play);now=s.career;count=s.count;}
 const opening=startDay({...ctx,condition:now.condition,day:now.clock.day,competition:now.competition});
 return {career:{...now,condition:opening.condition,inbox:withNew(now.inbox,unreadNotes(opening))},count};
}

/** Something of today that only the manager can answer. While it exists the fast advance does not move. */
export function decisionToday(c:Career):string|null{
 const {day}=c.clock,{invites}=c.condition.agenda;
 if(day>=DAYS)return 'fim da First Journey';
 const b=blocker(c.clock,c.competition);if(b)return `partida oficial (${b.title})`;
 if(invites.some(i=>i.status==='recebido'))return 'convite aguardando resposta';
 if(bookedOn(c.condition,day).length||invites.some(i=>i.status==='iniciado'&&i.date===day))return 'partida marcada para hoje';
 return null;
}
/** Warnings that also stop the fast advance after a day. A shortage that was already there does not stop it again. */
export function alertAfter(before:Career,now:Career,w:Who):string|null{
 const tired=w.roster.filter(id=>energyOf(now.condition,id)<TIRED_BELOW);
 if(tired.length)return `energia baixa (${tired.map(id=>ATHLETES.get(id)?.nick??id).join(', ')})`;
 if(status(now.finance).insufficient&&!status(before.finance).insufficient)return 'caixa negativo';
 if(now.finance.balance>=0&&processPayments(now.finance,dateOf(now.clock.day+1)).finance.balance<0)return 'saldo não cobre a folha de amanhã';
 return null;
}
export interface FastResult {days:number;day:number;reason:string;declined:number;}
/** Refuses every invitation still waiting. Only used when the manager turned this on for the fast advance. */
export function declineAll(c:Career,w:Who):{career:Career;count:number}{
 const waiting=c.condition.agenda.invites.filter(i=>i.status==='recebido');
 return {career:{...c,condition:waiting.reduce((condition,i)=>respond({condition,day:c.clock.day,competition:c.competition,mine:w.me.id,roster:w.roster,salt:w.salt},i.id,false).condition,c.condition)},count:waiting.length};
}
/** Repeats the daily step until a decision or an alert. `save` runs after every day, so an interruption never loses or repeats one. */
export async function advanceToDecision(c:Career,w:Who,play:Play,save:(c:Career)=>Promise<void>,decline=false):Promise<FastResult>{
 let now=c,days=0,declined=0;
 const refuse=(x:Career)=>{if(!decline)return x;const r=declineAll(x,w);declined+=r.count;return r.career;};
 now=refuse(c);if(now!==c&&declined)await save(now);
 let reason=decisionToday(now);
 while(!reason){
  const next=refuse((await nextDay(now,w,play)).career);await save(next);days++;
  reason=decisionToday(next)??alertAfter(now,next,w);now=next;
 }
 return {days,day:now.clock.day,reason,declined};
}
const refused=(n:number)=>n?` ${n} ${n===1?'convite recusado':'convites recusados'}.`:'';
export const fastSummary=(r:FastResult)=>(r.days?`Você avançou ${r.days} ${r.days===1?'dia':'dias'} e parou em ${dm(r.day)}: ${r.reason}.`:`Há uma decisão para hoje: ${r.reason}.`)+refused(r.declined);
