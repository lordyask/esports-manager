import {CALENDAR,DAYS,dateOf,dm,eventsOn,nextOfficial,officialOn,startsOn} from './calendar.ts';
import type {CalEvent} from './calendar.ts';
import {payWinBonuses,processPayments} from './finance.ts';
import type {Finance} from './finance.ts';
import {CONFERENCES} from './countries.ts';
import {FOUNDERS,replacedSlot} from './organization.ts';
import type {Organization} from './organization.ts';
import {CONFIRM_DAY,emptyCompetition} from './standings.ts';
import type {Competition,CupResult,SeriesResult} from './standings.ts';
import {EVENTS,STAGE_LABEL,bracket,confirmation,nextFor,phase,played,regional,scheduleOn} from './circuit.ts';
import type {Conference} from './countries.ts';

/** The career clock. Independent from the real clock: it only moves when the manager advances a day. */
export interface Clock {day:number;/** official days already settled; INC-05 fills this when series exist */resolved:number[];}
export type MessageKind='welcome'|'event'|'payment'|'agenda';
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
/** The official series that stop the clock today, or null. */
export function blocker(c:Clock,comp:Competition=emptyCompetition()):{id?:string;title:string;day:number}|null{
 if(c.resolved.includes(c.day))return null;
 const done=played(comp),open=scheduleOn(c.day,comp).filter(f=>!done.has(f.id));
 const scheduled=officialOn(c.day);
 return scheduled??(open.length?{title:STAGE_LABEL(open[0]),day:c.day}:null);
}
export type Advance={ok:true;clock:Clock;finance:Finance;inbox:Message[];competition:Competition;paid:number}|{ok:false;reason:string};
export interface Me {id:string;conf:Conference;name:(id:string)=>string;}

type Note=Omit<Message,'read'>;
/** Adds the classification of a conference once it can be confirmed (28/01, or the day its tiebreak ends). */
function confirm(comp:Competition,day:number,me:Me|undefined,add:(m:Note)=>void):Competition{
 let out=comp;
 for(const c of ['north','south'] as const){
  if(day<CONFIRM_DAY||out.confirmed[c])continue;
  const done=confirmation(c,out);if(!done)continue;
  out={...out,confirmed:{...out.confirmed,[c]:done}};
  if(me&&me.conf===c){const pos=done.table.indexOf(me.id)+1;add({id:'class:confirmed',day,kind:'event',title:'Classificação confirmada',body:`${pos}º lugar na Challenger League ${CONFERENCES[c].name}. Destino: ${pos<=3?'Masters':'Rivals'}.`});}
 }
 return out;
}

/** Moves the career to the next day. Pure: the same inputs always give the same result and payments/messages are never duplicated. */
export function advanceDay(clock:Clock,finance:Finance,inbox:readonly Message[],competition:Competition=emptyCompetition(),me?:Me):Advance{
 if(clock.day>=DAYS)return {ok:false,reason:'A First Journey chegou ao fim (12/03).'};
 const b=blocker(clock,competition);
 if(b)return {ok:false,reason:`Partida oficial pendente: ${b.title} (${dm(b.day)}).`};
 const day=clock.day+1,res=processPayments(finance,dateOf(day)),out=[...inbox],has=(id:string)=>out.some(m=>m.id===id);
 const add=(m:Note)=>{if(!has(m.id))out.push({...m,read:false});};
 if(me&&!has('enroll')){const e=enrollment({name:me.name(me.id),conference:me.conf});add({id:e.id,day:e.day,kind:e.kind,title:e.title,body:e.body});}
 if(res.paid>0){
  const entries=res.finance.ledger.filter(e=>e.kind==='salary'&&!finance.ledger.some(x=>x.id===e.id)),total=-entries.reduce((n,e)=>n+e.amount,0);
  const income=res.finance.ledger.filter(e=>e.kind==='sponsor'&&!finance.ledger.some(x=>x.id===e.id)),received=income.reduce((n,e)=>n+e.amount,0);
  if(entries.length)add({id:`pay:${dateOf(day)}`,day,kind:'payment',title:'Folha salarial paga',body:`${fmt(total)} cr pagos em ${dm(day)}. Saldo: ${fmt(res.finance.balance)} cr.`});
  if(received)add({id:`spn:${dateOf(day)}`,day,kind:'payment',title:'Patrocínio recebido',body:`${fmt(received)} cr creditados em ${dm(day)} (${income.map(e=>e.memo).join('; ')}).`});
 }
 for(const e of startsOn(day))if(e.notify)add({id:`evt:${e.id}`,day,kind:'event',title:e.title,body:e.detail});
 const comp=confirm(competition,day,me,add);
 // Reminder for the day after: the fixed calendar, or a series of the manager that only exists because of results.
 const fixed=officialOn(day+1),extra=me?nextFor(me.id,day+1,comp,day+1):null,title=fixed?.title??(extra?STAGE_LABEL(extra):null);
 if(title)add({id:`rem:${day+1}`,day,kind:'event',title:`Amanhã: ${title}`,body:`Série oficial em ${dm(day+1)}. Prepare o elenco.`});
 return {ok:true,clock:{day,resolved:[...clock.resolved]},finance:res.finance,inbox:out,competition:comp,paid:res.paid};
}
/** Records the official series of the current day and settles the day. All of them must be present and new. */
export function recordDay(clock:Clock,comp:Competition,results:readonly (SeriesResult|CupResult)[],me?:Me,finance?:Finance):{clock:Clock;competition:Competition;messages:Message[];finance:Finance|undefined}{
 const fx=scheduleOn(clock.day,comp);
 if(!fx.length)throw new Error('Não há série oficial neste dia.');
 if(clock.resolved.includes(clock.day))throw new Error('O dia oficial já foi concluído.');
 const done=played(comp);
 if(results.length!==fx.length||fx.some(f=>done.has(f.id)||!results.some(r=>r.id===f.id)))throw new Error('Resultados incompletos para o dia oficial.');
 const day=clock.day,messages:Message[]=[],add=(m:Note)=>{messages.push({...m,read:false});};
 const league=results.filter((r):r is SeriesResult=>!('stage' in r)),cup=results.filter((r):r is CupResult=>'stage' in r);
 let next:Competition={...comp,results:[...comp.results,...league],cup:[...comp.cup,...cup]};
 const mine=me?results.find(r=>r.a===me.id||r.b===me.id):undefined;
 if(mine&&me){
  const first=mine.a===me.id,opp=first?mine.b:mine.a,won=mine.winner===me.id;
  const wm=mine.maps.filter(m=>first?m.a>m.b:m.b>m.a).length,lm=mine.maps.length-wm;
  const scores=mine.maps.map(m=>first?`${m.a}-${m.b}`:`${m.b}-${m.a}`).join(', ');
  const where='stage' in mine?`: ${STAGE_LABEL(mine)}`:` na ${mine.round}ª rodada`;
  add({id:`res:${mine.id}`,day,kind:'event',title:`${won?'Vitória':'Derrota'}${where}`,body:`${me.name(me.id)} ${wm}–${lm} ${me.name(opp)} (${scores}). ${mine.maps.some(m=>m.manual)?'Série comandada por você.':'Simulação automática com o repertório provisório.'}`});
 }
 // The only place official results enter the career, so the only place the win bonus is settled.
 const bonus=me&&finance?payWinBonuses(finance,results,me.id,dateOf(day)):null;
 if(bonus?.paid.length){const total=bonus.paid.reduce((n,e)=>n+e.amount,0);add({id:`spw:${dateOf(day)}`,day,kind:'payment',title:'Bônus de patrocínio',body:`${fmt(total)} cr por vitória oficial (${bonus.paid[0].memo.split(' · ')[0]}). Saldo: ${fmt(bonus.finance.balance)} cr.`});}
 next=confirm(next,day,me,add);
 if(me){
  const names=(ids:readonly string[])=>[...new Set(ids)].map(me.name).join(', ');
  const tables=[{key:me.conf as string,label:`Challenger League ${CONFERENCES[me.conf].name}`,now:regional(me.conf,next),before:regional(me.conf,comp)},...EVENTS.map(e=>({key:e as string,label:e==='masters'?'Masters':'Rivals',now:phase(e,next),before:phase(e,comp)}))];
  for(const t of tables)if(t.now?.fixtures.length&&!t.before?.fixtures.length)
   add({id:`tb:${t.key}`,day,kind:'event',title:`Desempate marcado · ${t.label}`,body:`Os critérios ordinários não separaram ${names(t.now.fixtures.flatMap(f=>[f.a,f.b]))}. Série extra BO3 a partir de ${dm(t.now.fixtures[0].day)}.`});
  for(const e of EVENTS){
   const label=e==='masters'?'Masters':'Rivals',o=phase(e,next)?.order,champ=bracket(e,next).champion;
   if(o?.includes(me.id)&&!phase(e,comp)?.order){const pos=o.indexOf(me.id)+1;add({id:`phase:${e}`,day,kind:'event',title:pos<=4?`Semifinal garantida · ${label}`:`Fim de campanha · ${label}`,body:`${pos}º lugar na fase inicial. ${pos<=4?'Os quatro primeiros disputam as semifinais.':'Apenas os quatro primeiros avançam.'}`});}
   if(champ&&!bracket(e,comp).champion)add({id:`champ:${e}`,day,kind:'event',title:champ===me.id?`Campeão do ${label}!`:`${label}: temos um campeão`,body:`${me.name(champ)} venceu a final do ${label}.`});
  }
 }
 return {clock:{day,resolved:[...clock.resolved,day]},competition:next,messages,finance:bonus?bonus.finance:finance};
}
export const unread=(inbox:readonly Message[])=>inbox.filter(m=>!m.read).length;

/** Save-integrity check. Returns a reason or null. */
export function clockProblem(c:any,finance:Finance|null,inbox:any):string|null{
 if(!c||typeof c!=='object'||!Number.isInteger(c.day)||c.day<1||c.day>DAYS)return 'Relógio inválido.';
 if(!Array.isArray(c.resolved)||c.resolved.some((d:unknown)=>!Number.isInteger(d)||(d as number)>c.day)||new Set(c.resolved).size!==c.resolved.length)return 'Partidas resolvidas inválidas.';
 for(const e of CALENDAR)if(e.official==='all'&&e.day<c.day&&!c.resolved.includes(e.day))return 'Partida oficial anterior sem resultado.';
 if(!Array.isArray(inbox)||new Set(inbox.map((m:any)=>m?.id)).size!==inbox.length)return 'Caixa de entrada inválida.';
 for(const m of inbox)if(!m||typeof m.id!=='string'||typeof m.title!=='string'||typeof m.body!=='string'||typeof m.read!=='boolean'||!['welcome','event','payment','agenda'].includes(m.kind)||!Number.isInteger(m.day)||m.day<1||m.day>c.day)return 'Mensagem inválida.';
 if(finance&&processPayments(finance,dateOf(c.day)).paid>0)return 'Pagamentos vencidos não processados.';
 return null;
}
export {eventsOn};
