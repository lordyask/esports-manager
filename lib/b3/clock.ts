import {DAYS,dateOf,dm,eventsOn,nextOfficial,officialDays,officialOn,startsOn} from './calendar.ts';
import type {CalEvent} from './calendar.ts';
import {processPayments} from './finance.ts';
import type {Finance} from './finance.ts';
import {CONFERENCES} from './countries.ts';
import type {Organization} from './organization.ts';

/** The career clock. Independent from the real clock: it only moves when the manager advances a day. */
export interface Clock {day:number;/** official days already settled; INC-05 fills this when series exist */resolved:number[];}
export type MessageKind='welcome'|'event'|'payment';
export interface Message {id:string;day:number;kind:MessageKind;title:string;body:string;read:boolean;}
export const newClock=():Clock=>({day:1,resolved:[]});
const fmt=(n:number)=>n.toLocaleString('pt-BR');

export function welcome(org:Pick<Organization,'name'|'conference'>):Message{
 const first=nextOfficial(1)!;
 return {id:'welcome',day:1,kind:'welcome',title:'Organização criada',body:`Parabéns! ${org.name} foi criada e já está inscrita na Challenger League ${CONFERENCES[org.conference].name}, a sua primeira competição. A primeira rodada é em ${dm(first.day)}.`,read:false};
}
/** The official series that stops the clock today, or null. */
export function blocker(c:Clock):CalEvent|null{const e=officialOn(c.day);return e&&!c.resolved.includes(e.day)?e:null;}
export type Advance={ok:true;clock:Clock;finance:Finance;inbox:Message[];paid:number}|{ok:false;reason:string};

/** Moves the career to the next day. Pure: the same inputs always give the same result and payments/messages are never duplicated. */
export function advanceDay(clock:Clock,finance:Finance,inbox:readonly Message[]):Advance{
 if(clock.day>=DAYS)return {ok:false,reason:'A First Journey chegou ao fim (12/03).'};
 const b=blocker(clock);
 if(b)return {ok:false,reason:`Partida oficial pendente: ${b.title} (${dm(b.day)}). A simulação de partidas chega no próximo incremento.`};
 const day=clock.day+1,res=processPayments(finance,dateOf(day)),out=[...inbox],has=(id:string)=>out.some(m=>m.id===id);
 const add=(m:Omit<Message,'read'>)=>{if(!has(m.id))out.push({...m,read:false});};
 if(res.paid>0){
  const entries=res.finance.ledger.filter(e=>e.kind==='salary'&&!finance.ledger.some(x=>x.id===e.id)),total=-entries.reduce((n,e)=>n+e.amount,0);
  add({id:`pay:${dateOf(day)}`,day,kind:'payment',title:'Folha salarial paga',body:`${fmt(total)} cr pagos em ${dm(day)}. Saldo: ${fmt(res.finance.balance)} cr.`});
 }
 for(const e of startsOn(day))if(e.notify)add({id:`evt:${e.id}`,day,kind:'event',title:e.title,body:e.detail});
 const tomorrow=officialOn(day+1);
 if(tomorrow)add({id:`rem:${tomorrow.day}`,day,kind:'event',title:`Amanhã: ${tomorrow.title}`,body:`Série oficial em ${dm(tomorrow.day)}. Prepare o elenco.`});
 return {ok:true,clock:{day,resolved:[...clock.resolved]},finance:res.finance,inbox:out,paid:res.paid};
}
export const unread=(inbox:readonly Message[])=>inbox.filter(m=>!m.read).length;

/** Save-integrity check. Returns a reason or null. */
export function clockProblem(c:any,finance:Finance|null,inbox:any):string|null{
 if(!c||typeof c!=='object'||!Number.isInteger(c.day)||c.day<1||c.day>DAYS)return 'Relógio inválido.';
 if(!Array.isArray(c.resolved)||c.resolved.some((d:unknown)=>!Number.isInteger(d)||!officialDays().includes(d as number)||(d as number)>c.day)||new Set(c.resolved).size!==c.resolved.length)return 'Partidas resolvidas inválidas.';
 for(const d of officialDays())if(officialOn(d)&&d<c.day&&!c.resolved.includes(d))return 'Partida oficial anterior sem resultado.';
 if(!Array.isArray(inbox)||new Set(inbox.map((m:any)=>m?.id)).size!==inbox.length)return 'Caixa de entrada inválida.';
 for(const m of inbox)if(!m||typeof m.id!=='string'||typeof m.title!=='string'||typeof m.body!=='string'||typeof m.read!=='boolean'||!['welcome','event','payment'].includes(m.kind)||!Number.isInteger(m.day)||m.day<1||m.day>c.day)return 'Mensagem inválida.';
 if(finance&&processPayments(finance,dateOf(c.day)).paid>0)return 'Pagamentos vencidos não processados.';
 return null;
}
export {eventsOn};
