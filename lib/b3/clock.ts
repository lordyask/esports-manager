import {CALENDAR,DAYS,dateOf,dm,eventsOn,nextOfficial,officialDays,officialOn,startsOn} from './calendar.ts';
import type {CalEvent} from './calendar.ts';
import {processPayments} from './finance.ts';
import type {Finance} from './finance.ts';
import {CONFERENCES} from './countries.ts';
import {FOUNDERS,replacedSlot} from './organization.ts';
import type {Organization} from './organization.ts';
import {CONFIRM_DAY,confirmation,emptyCompetition,fixturesOnDay} from './standings.ts';
import type {Competition,SeriesResult} from './standings.ts';
import type {Conference} from './countries.ts';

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
/** Automatic enrollment notice. The organization is enrolled by the game; the manager does not register by hand. */
export function enrollment(org:Pick<Organization,'name'|'conference'>):Message{
 const rounds=CALENDAR.filter(e=>e.kind==='challenger').sort((a,b)=>a.day-b.day).map(e=>dm(e.day)).join(', ');
 const rivals=FOUNDERS.filter(f=>f.conference===org.conference&&f.slot!==replacedSlot(org.conference)).map(f=>f.name).join(', ');
 return {id:'enroll',day:1,kind:'event',title:'Inscrição confirmada na Challenger League',body:`${org.name} foi inscrita automaticamente na Challenger League ${CONFERENCES[org.conference].name}. Adversários da conferência: ${rivals}. São 5 rodadas em turno único (${rounds}), séries BO3 na Doca V2. A classificação é confirmada em ${dm(CONFIRM_DAY)}: o top 3 vai à Masters e o 4º ao 6º à Rivals.`,read:false};
}
/** The official series that stops the clock today, or null. */
export function blocker(c:Clock):CalEvent|null{const e=officialOn(c.day);return e&&!c.resolved.includes(e.day)?e:null;}
export type Advance={ok:true;clock:Clock;finance:Finance;inbox:Message[];competition:Competition;paid:number}|{ok:false;reason:string};
export interface Me {id:string;conf:Conference;name:(id:string)=>string;}

/** Moves the career to the next day. Pure: the same inputs always give the same result and payments/messages are never duplicated. */
export function advanceDay(clock:Clock,finance:Finance,inbox:readonly Message[],competition:Competition=emptyCompetition(),me?:Me):Advance{
 if(clock.day>=DAYS)return {ok:false,reason:'A First Journey chegou ao fim (12/03).'};
 const b=blocker(clock);
 if(b)return {ok:false,reason:`Partida oficial pendente: ${b.title} (${dm(b.day)}). A simulação de partidas chega no próximo incremento.`};
 const day=clock.day+1,res=processPayments(finance,dateOf(day)),out=[...inbox],has=(id:string)=>out.some(m=>m.id===id);
 const add=(m:Omit<Message,'read'>)=>{if(!has(m.id))out.push({...m,read:false});};
 if(me&&!has('enroll')){const e=enrollment({name:me.name(me.id),conference:me.conf});add({id:e.id,day:e.day,kind:e.kind,title:e.title,body:e.body});}
 if(res.paid>0){
  const entries=res.finance.ledger.filter(e=>e.kind==='salary'&&!finance.ledger.some(x=>x.id===e.id)),total=-entries.reduce((n,e)=>n+e.amount,0);
  add({id:`pay:${dateOf(day)}`,day,kind:'payment',title:'Folha salarial paga',body:`${fmt(total)} cr pagos em ${dm(day)}. Saldo: ${fmt(res.finance.balance)} cr.`});
 }
 for(const e of startsOn(day))if(e.notify)add({id:`evt:${e.id}`,day,kind:'event',title:e.title,body:e.detail});
 let comp=competition;
 if(day===CONFIRM_DAY&&Object.keys(comp.confirmed).length===0){
  const n=confirmation('north',comp.results),s=confirmation('south',comp.results);
  if(n&&s){
   comp={...comp,confirmed:{north:n,south:s}};
   const mine=me?comp.confirmed[me.conf]:undefined,pos=mine&&me?mine.table.indexOf(me.id)+1:0;
   if(mine&&me)add({id:'class:confirmed',day,kind:'event',title:'Classificação confirmada',body:`${pos}º lugar na Challenger League ${CONFERENCES[me.conf].name}. Destino: ${pos<=3?'Masters':'Rivals'}.${mine.unresolved?' Há empate persistente: posição compartilhada, ainda sem regra oficial de desempate.':''}`});
  }
 }
 const tomorrow=officialOn(day+1);
 if(tomorrow)add({id:`rem:${tomorrow.day}`,day,kind:'event',title:`Amanhã: ${tomorrow.title}`,body:`Série oficial em ${dm(tomorrow.day)}. Prepare o elenco.`});
 return {ok:true,clock:{day,resolved:[...clock.resolved]},finance:res.finance,inbox:out,competition:comp,paid:res.paid};
}
/** Records the official series of the current day and settles the day. All six series must be present and new. */
export function recordDay(clock:Clock,comp:Competition,results:readonly SeriesResult[],me?:Me):{clock:Clock;competition:Competition;message:Message|null}{
 const fx=fixturesOnDay(clock.day);
 if(!fx.length)throw new Error('Não há série oficial neste dia.');
 if(clock.resolved.includes(clock.day))throw new Error('O dia oficial já foi concluído.');
 if(results.length!==fx.length||fx.some(f=>!results.some(r=>r.id===f.id))||comp.results.some(r=>r.day===clock.day))throw new Error('Resultados incompletos para o dia oficial.');
 const mine=me?results.find(r=>r.a===me.id||r.b===me.id):undefined;
 let message:Message|null=null;
 if(mine&&me){
  const first=mine.a===me.id,opp=first?mine.b:mine.a,won=mine.winner===me.id;
  const wm=mine.maps.filter(m=>first?m.a>m.b:m.b>m.a).length,lm=mine.maps.length-wm;
  const scores=mine.maps.map(m=>first?`${m.a}-${m.b}`:`${m.b}-${m.a}`).join(', ');
  message={id:`res:${mine.id}`,day:clock.day,kind:'event',title:`${won?'Vitória':'Derrota'} na ${mine.round}ª rodada`,body:`${me.name(me.id)} ${wm}–${lm} ${me.name(opp)} (${scores}). Simulação automática com o repertório provisório.`,read:false};
 }
 return {clock:{day:clock.day,resolved:[...clock.resolved,clock.day]},competition:{...comp,results:[...comp.results,...results]},message};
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
