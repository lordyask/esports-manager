/**
 * INC-09B.0 / 09B.1 · Scrim & Friendly agenda: AI management profiles, the three-day plan (SC-14), opportunities,
 * invitations, answers, reservations and cancellations. Pure and deterministic: the same save always gives the same
 * offers and answers, so reloading never re-rolls anything. Simulated matches are in voluntary.ts (09B.2).
 */
import {sha256} from '../../src/hash.ts';
import {ATHLETES,CATALOG} from './catalog.ts';
import {ovr} from './athletes.ts';
import {CALENDAR,DAYS,dm,officialOn} from './calendar.ts';
import {scheduleOn} from './circuit.ts';
import {AI_REST_BELOW,NIGHT,REST,SESSION_ENERGY,TRAIN_FROM,effective,energyOf} from './condition.ts';
import type {Condition} from './condition.ts';
import {teamStrength,RANKED_ENERGY,RANKED_PER_DAY} from './ascension.ts';
import {FOUNDERS} from './organization.ts';
import type {Competition} from './standings.ts';
import type {PlayerLine} from './engine-adapter.ts';

export type Kind='scrim'|'amistoso';
export const KINDS:readonly Kind[]=['scrim','amistoso'];
export const KIND_LABEL:Record<Kind,string>={scrim:'Scrim',amistoso:'Amistoso'};
/** Days ahead that can be booked: today, tomorrow and the day after. */
export const HORIZON=3;
export const INTERVAL:Record<Kind,number>={scrim:7,amistoso:10},REFUSAL_INTERVAL=3;
/** Energy each starter needs above this value to be booked, and the energy the activity will cost (3 maps × 9; 1 map × 10). */
export const NEEDS_ABOVE:Record<Kind,number>={scrim:48,amistoso:30},COST:Record<Kind,number>={scrim:27,amistoso:10};
export const FRIENDLIES_PER_DAY=2,OFFERS=3;
/** Worst case of an official series: three maps. */
const OFFICIAL_COST=30;

/* ---------------- AI management profiles ---------------- */
export type ProfileId='A'|'B'|'C'|'D';
export type Intent='rest'|'attributes'|'agents'|'ranked'|'scrim'|'amistoso';
export interface Manager {label:string;weights:Record<Exclude<Intent,'rest'>,number>;}
export const PROFILES:Record<ProfileId,Manager>={
 A:{label:'Competitivo',weights:{attributes:20,agents:10,ranked:40,scrim:15,amistoso:15}},
 B:{label:'Desenvolvimento',weights:{attributes:45,agents:25,ranked:10,scrim:15,amistoso:5}},
 C:{label:'Tático',weights:{attributes:20,agents:20,ranked:10,scrim:40,amistoso:10}},
 D:{label:'Equilibrado',weights:{attributes:25,agents:15,ranked:25,scrim:20,amistoso:15}},
};
/** Fixed by slot, three of each, both conferences; independent of which NIGHTFALL the manager replaces. */
export const PROFILE_OF:Record<string,ProfileId>={'N-T3-01':'A','N-T3-02':'B','N-T3-03':'C','N-T3-04':'D','N-T3-05':'A','N-T3-06':'B','S-T3-01':'C','S-T3-02':'D','S-T3-03':'A','S-T3-04':'B','S-T3-05':'C','S-T3-06':'D'};

/* ---------------- State ---------------- */
export type Status='recebido'|'confirmado'|'recusado'|'cancelado'|'expirado'|'encerrado'|'iniciado'|'parcial'|'concluido';
export interface Invite {id:string;kind:Kind;slot:string;from:'manager'|'rival';created:number;date:number;status:Status;closed?:number;reason?:string;}
export interface Offers {day:number;scrim:string[];amistoso:string[];}
/** INC-09B.2: what the manager asks of the team in one simulated Scrim map (SC-07). */
export type Directive={mode:'equilibrado'|'ofensivo'|'defensivo'}|{mode:'especifica';attack:string;defense:string}|{mode:'composicao';agents:string[]};
export type {PlayerLine} from './engine-adapter.ts';
/** One simulated map. Team A is always the manager's. `attack`/`defense` are the manager's rounds won and lost on each side. */
export interface VMap {/** Balance rule of this map; absent before DBO-04-B. A session keeps the rule of its first map. */balance?:string;no:number;seed:number;attacker:'A'|'B';a:number;b:number;directive:Directive|null;attack:[number,number];defense:[number,number];players:PlayerLine[];points:number;}
export interface MatchRecord {id:string;mechanics:string;engine:string;repertory:string;maps:VMap[];}
export const MAPS:Record<Kind,number>={scrim:3,amistoso:1};
export interface Agenda {invites:Invite[];offers:Offers|null;matches:MatchRecord[];}
export const emptyAgenda=():Agenda=>({invites:[],offers:null,matches:[]});
/** Statuses that keep a pair and a date taken. */
const TAKEN:readonly Status[]=['confirmado','iniciado','parcial','concluido'];
const HELD:readonly Status[]=['iniciado','parcial','concluido'];

export interface Ctx {condition:Condition;day:number;competition:Competition;mine:string;roster:readonly string[];salt:string;}
export interface Note {id:string;day:number;kind:'agenda';title:string;body:string;}
export interface Change {condition:Condition;notes:Note[];}

const hash=(text:string)=>parseInt(sha256(text).slice(0,8),16);
export const nameOf=(slot:string)=>FOUNDERS.find(f=>f.slot===slot)?.name??slot;
const rosterOf=(x:Ctx,slot:string):readonly string[]=>slot===x.mine?x.roster:CATALOG.clubs[slot]??[];
/** Mean OVR of the five as they are today in this career. */
export const squadOvr=(x:Ctx,slot:string)=>{const t=rosterOf(x,slot).map(id=>ATHLETES.get(id)!).filter(Boolean);return t.reduce((n,a)=>n+ovr(effective(a,x.condition)),0)/(t.length||1);};
const lowest=(x:Ctx,slot:string)=>Math.min(...rosterOf(x,slot).map(id=>energyOf(x.condition,id)));
const live=(x:Ctx)=>x.condition.agenda.invites.filter(i=>i.status==='confirmado');

/* ---------------- Plan (SC-14) ---------------- */
/** A day that no voluntary activity can use. Knockout days stay reserved until the fixtures are known. */
export function officialFor(x:Ctx,slot:string,date:number):boolean{
 if(officialOn(date))return true;
 const fx=scheduleOn(date,x.competition);
 if(fx.some(f=>f.a===slot||f.b===slot))return true;
 return !fx.length&&CALENDAR.some(e=>e.official==='qualified'&&e.day===date);
}
/** The organization's own intention for a day, before energy and commitments: a weighted draw that never changes on reload. */
export function draw(salt:string,slot:string,date:number):Exclude<Intent,'rest'>{
 let roll=hash(`plan:${salt}:${slot}:${date}`)%100;
 for(const [intent,w] of Object.entries(PROFILES[PROFILE_OF[slot]].weights)){if(roll<w)return intent as Exclude<Intent,'rest'>;roll-=w;}
 return 'attributes';
}
export interface Day {date:number;intent:Intent|'official';/** lowest energy expected among the starters when the day starts */energy:number;confirmed:boolean;}
const spend=(intent:Intent)=>intent==='attributes'||intent==='agents'?SESSION_ENERGY:intent==='ranked'?RANKED_ENERGY*RANKED_PER_DAY:intent==='scrim'||intent==='amistoso'?COST[intent]:0;
/**
 * Three days ahead for one AI organization. Official days come first, then confirmed commitments, then rest when the
 * projected energy is low, then the profile's intention. An intention is not a commitment: an invitation may replace it.
 */
export function plan(x:Ctx,slot:string):Day[]{
 const out:Day[]=[];let energy=lowest(x,slot);
 for(let date=x.day;date<x.day+HORIZON&&date<=DAYS;date++){
  const booked=live(x).filter(i=>i.slot===slot&&i.date===date);
  const intent:Day['intent']=officialFor(x,slot,date)?'official':booked.length?booked[0].kind:energy<AI_REST_BELOW?'rest':date<TRAIN_FROM?'rest':draw(x.salt,slot,date);
  out.push({date,intent,energy,confirmed:booked.length>0});
  const cost=intent==='official'?OFFICIAL_COST:booked.length?booked.reduce((n,i)=>n+COST[i.kind],0):spend(intent as Intent);
  energy=Math.min(100,Math.max(0,energy-cost)+(intent==='rest'?REST:NIGHT));
 }
 return out;
}

/* ---------------- Availability ---------------- */
/** Lowest energy expected on `date`, counting nights, official series and confirmed commitments in between. */
function projected(x:Ctx,slot:string,date:number,skip?:string):number{
 if(slot!==x.mine){
  const booked=live(x).filter(i=>i.id!==skip);
  return plan({...x,condition:{...x.condition,agenda:{...x.condition.agenda,invites:booked}}},slot).find(d=>d.date===date)?.energy??0;
 }
 let energy=lowest(x,slot);
 for(let d=x.day;d<date;d++){
  const cost=officialFor(x,slot,d)?OFFICIAL_COST:live(x).filter(i=>i.date===d&&i.id!==skip).reduce((n,i)=>n+COST[i.kind],0);
  energy=Math.min(100,Math.max(0,energy-cost)+NIGHT);
 }
 return energy;
}
/** Broad reason why this pair cannot book `kind` on `date`, or null. `skip` ignores one invitation (the one being validated). */
export function dateProblem(x:Ctx,kind:Kind,slot:string,date:number,skip?:string):string|null{
 if(date<x.day||date>=x.day+HORIZON||date>=DAYS)return 'Fora da janela de agendamento.';
 if(date<TRAIN_FROM)return 'As atividades começam em 04/01.';
 if(officialFor(x,x.mine,date)||officialFor(x,slot,date))return 'Data reservada a competição oficial.';
 const today=x.condition.agenda.invites.filter(i=>TAKEN.includes(i.status)&&i.id!==skip&&i.date===date),lock=x.condition.lock;
 // A second Amistoso on the same day is allowed; any other activity already done closes the day.
 if(date===x.day&&lock?.day===date&&!(kind==='amistoso'&&lock.kind==='amistoso'))return 'Sua equipe já fez a atividade de hoje.';
 if(today.some(i=>i.kind!==kind))return 'Sua agenda já tem outra categoria nessa data.';
 if(today.filter(i=>i.kind===kind).length>=(kind==='scrim'?1:FRIENDLIES_PER_DAY))return 'Sua agenda está completa nessa data.';
 if(today.some(i=>i.slot===slot))return 'Já existe compromisso com este rival nessa data.';
 const mineBooked=today.filter(i=>i.status==='confirmado').reduce((n,i)=>n+COST[i.kind],0);
 if(projected(x,x.mine,date,skip)-mineBooked<=NEEDS_ABOVE[kind])return 'Sua equipe não terá energia suficiente.';
 if(projected(x,slot,date,skip)<=NEEDS_ABOVE[kind])return 'O rival não está disponível nessa data.';
 const same=x.condition.agenda.invites.filter(i=>i.slot===slot&&i.kind===kind&&i.id!==skip);
 if(same.some(i=>TAKEN.includes(i.status)&&Math.abs(date-i.date)<INTERVAL[kind]))return 'Intervalo de repetição contra este rival.';
 if(same.some(i=>i.status==='cancelado'&&i.date===date))return 'Esta data com o rival foi cancelada.';
 return null;
}
/** Why no request can be sent to this rival now (independent of the date), or null. */
export function requestProblem(x:Ctx,kind:Kind,slot:string):string|null{
 const same=x.condition.agenda.invites.filter(i=>i.slot===slot&&i.kind===kind);
 if(same.some(i=>i.status==='recusado'&&x.day-(i.closed??i.created)<REFUSAL_INTERVAL))return `Recusado há pouco: novo pedido em até ${REFUSAL_INTERVAL} dias.`;
 if(same.some(i=>i.from==='manager'&&i.created===x.day))return 'Você já solicitou este rival hoje.';
 if(same.some(i=>i.status==='recebido'))return 'Há um convite deste rival aguardando sua resposta.';
 return null;
}
export const datesFor=(x:Ctx,kind:Kind,slot:string)=>Array.from({length:HORIZON},(_,i)=>x.day+i).filter(d=>!dateProblem(x,kind,slot,d));

/* ---------------- Relationship ---------------- */
export type Level='Neutro'|'Cordial'|'Parceiro de treino';
/** One point per completed activity (a Scrim session is one), at most one per pair every seven days. */
export function relationPoints(a:Agenda,slot:string):number{
 let points=0,last=-7;
 for(const d of a.invites.filter(i=>i.slot===slot&&(i.status==='concluido'||i.status==='parcial')).map(i=>i.date).sort((p,q)=>p-q))if(d-last>=7){points++;last=d;}
 return points;
}
export const levelOf=(points:number):Level=>points>=5?'Parceiro de treino':points>=2?'Cordial':'Neutro';
const bonus=(a:Agenda,slot:string)=>{const p=relationPoints(a,slot);return p>=5?10:p>=2?5:0;};

/* ---------------- Opportunities ---------------- */
const form=(c:Competition,slot:string)=>{const r=[...c.results,...c.cup].filter(m=>m.a===slot||m.b===slot).slice(-5);return r.length?r.filter(m=>m.winner===slot).length/r.length:.5;};
/**
 * Up to three rivals the manager may ask today. Being listed only means a request can be sent; the rival may refuse.
 * The list ignores today's invitations, so answers never bring in a new name. No rival is invented when it is empty.
 */
export function offersFor(x:Ctx,kind:Kind):string[]{
 const before={...x,condition:{...x.condition,agenda:{...x.condition.agenda,offers:null,invites:x.condition.agenda.invites.filter(i=>i.created<x.day)}}};
 const mine=squadOvr(before,x.mine);
 const scored=FOUNDERS.filter(f=>f.slot!==x.mine).map(f=>{
  const dates=datesFor({...before,condition:{...before.condition,lock:null}},kind,f.slot);
  if(!dates.length||requestProblem(before,kind,f.slot))return null;
  const gap=Math.abs(squadOvr(before,f.slot)-mine),same=f.conference===FOUNDERS.find(o=>o.slot===x.mine)!.conference;
  const score=38*Math.max(0,1-gap/15)+18*(PROFILES[PROFILE_OF[f.slot]].weights[kind]/40)+12*form(x.competition,f.slot)+10*(dates.length/HORIZON)+12*(same?1:.5)+hash(`offer:${x.salt}:${x.day}:${kind}:${f.slot}`)%20;
  return {slot:f.slot as string,score,relation:bonus(before.condition.agenda,f.slot)};
 }).filter((c):c is NonNullable<typeof c>=>!!c).sort((a,b)=>b.score-a.score||a.slot.localeCompare(b.slot));
 const top=scored.slice(0,OFFERS);
 // The relationship may bring in at most one of the three.
 const friend=scored.filter(c=>c.relation>0).sort((a,b)=>b.relation-a.relation||b.score-a.score)[0];
 if(friend&&!top.includes(friend)&&top.length===OFFERS)top[OFFERS-1]=friend;
 return top.map(c=>c.slot);
}
export function todayOffers(x:Ctx):Offers{
 const stored=x.condition.agenda.offers;
 return stored&&stored.day===x.day?stored:{day:x.day,scrim:offersFor(x,'scrim'),amistoso:offersFor(x,'amistoso')};
}

/* ---------------- Requests, answers, cancellations ---------------- */
/** Internal. Never shown: the interface has no acceptance probability, interest level or recommendation (SC-13). */
export function acceptance(x:Ctx,kind:Kind,slot:string,date:number):number{
 const w=PROFILES[PROFILE_OF[slot]].weights,diff=teamStrength(rosterOf(x,slot),x.condition)-teamStrength(x.roster,x.condition);
 const gap=diff>0?-Math.min(30,3*diff):Math.min(10,-diff);
 const window=plan(x,slot).find(d=>d.date===date)?.intent===kind?20:0;
 return Math.round(Math.min(95,Math.max(5,45+w[kind]+gap+window+bonus(x.condition.agenda,slot))));
}
const withAgenda=(x:Ctx,agenda:Agenda):Condition=>({...x.condition,agenda});
const note=(x:Ctx,id:string,title:string,body:string):Note=>({id,day:x.day,kind:'agenda',title,body});
const label=(i:Pick<Invite,'kind'|'slot'|'date'>)=>`${KIND_LABEL[i.kind]} contra ${nameOf(i.slot)} em ${dm(i.date)}`;
const idOf=(day:number,kind:Kind,slot:string,date:number)=>`${day}:${kind}:${slot}:${date}`;

/** The manager asks one of today's opportunities. The answer is immediate, recorded and fixed for this career. */
export function request(x:Ctx,kind:Kind,slot:string,date:number):Change&{accepted:boolean}{
 const offers=todayOffers(x);
 if(!offers[kind].includes(slot))throw new Error('Este rival não está entre as oportunidades de hoje.');
 const problem=requestProblem(x,kind,slot)??dateProblem(x,kind,slot,date);if(problem)throw new Error(problem);
 const accepted=hash(`answer:${x.salt}:${x.day}:${kind}:${slot}:${date}`)%100<acceptance(x,kind,slot,date);
 const invite:Invite={id:idOf(x.day,kind,slot,date),kind,slot,from:'manager',created:x.day,date,status:accepted?'confirmado':'recusado',...(accepted?{}:{closed:x.day})};
 const condition=withAgenda(x,{...x.condition.agenda,offers,invites:[...x.condition.agenda.invites,invite]});
 return {accepted,condition,notes:[note(x,`ag:${invite.id}`,accepted?`${KIND_LABEL[kind]} confirmado`:`Pedido de ${KIND_LABEL[kind]} recusado`,accepted?`${label(invite)}. A reserva não bloqueia sua agenda até a atividade começar.`:`${nameOf(slot)} não aceitou o pedido para ${dm(date)}. A recusa não tem custo.`)]};
}
function settle(x:Ctx,id:string,status:Status,reason?:string):Condition{
 return withAgenda(x,{...x.condition.agenda,invites:x.condition.agenda.invites.map(i=>i.id===id?{...i,status,closed:x.day,...(reason?{reason}:{})}:i)});
}
/** Answer to an invitation received from a rival. Revalidated at the moment of acceptance. */
export function respond(x:Ctx,id:string,accept:boolean):Change{
 const i=x.condition.agenda.invites.find(v=>v.id===id);
 if(!i||i.status!=='recebido')throw new Error('Este convite não está mais disponível.');
 if(accept){const problem=dateProblem(x,i.kind,i.slot,i.date,i.id);if(problem)throw new Error(problem);}
 return {condition:settle(x,id,accept?'confirmado':'recusado'),notes:[]};
}
/** The manager cancels before the start: no energy, XP, credits or relationship cost. */
export function cancel(x:Ctx,id:string,reason='Cancelado pelo manager.'):Change{
 const i=x.condition.agenda.invites.find(v=>v.id===id);
 if(!i||i.status!=='confirmado')throw new Error('Não há reserva confirmada para cancelar.');
 return {condition:settle(x,id,'cancelado',reason),notes:[note(x,`cancel:${id}`,`${KIND_LABEL[i.kind]} cancelado`,`${label(i)}. ${reason} Sem custo de energia, XP ou créditos.`)]};
}
export const bookedOn=(c:Condition,day:number)=>c.agenda.invites.filter(i=>i.status==='confirmado'&&i.date===day);

/* ---------------- Day turn ---------------- */
/** Before the night: a session left in the middle ends as partial; a reservation never played ends without cost. */
export function endDay(x:Ctx):Change{
 let condition=x.condition;const notes:Note[]=[];
 for(const i of condition.agenda.invites){
  if(i.status==='recebido')condition=settle({...x,condition},i.id,'expirado');
  if(i.status==='iniciado'&&i.date<=x.day)condition=settle({...x,condition},i.id,'parcial','Encerrada no fim do dia.');
  if(i.status==='confirmado'&&i.date<=x.day){
   condition=settle({...x,condition},i.id,'encerrado','Não disputada.');
   notes.push(note(x,`end:${i.id}`,`Reserva de ${KIND_LABEL[i.kind]} encerrada`,`${label(i)}: a partida não foi disputada. Sem custo de energia, XP ou créditos.`));
  }
 }
 return {condition,notes};
}
/**
 * Start of a day: a confirmed commitment only falls for an objective cause (official fixture or energy), the offers of
 * the day are frozen and rivals with a Scrim or Amistoso window may invite the manager (at most one of each).
 */
export function startDay(x:Ctx):Change{
 let now=x;const notes:Note[]=[];
 for(const i of live(x)){
  const official=officialFor(now,now.mine,i.date)||officialFor(now,i.slot,i.date);
  const tired=i.date===now.day&&(lowest(now,now.mine)<=NEEDS_ABOVE[i.kind]||lowest(now,i.slot)<=NEEDS_ABOVE[i.kind]);
  if(!official&&!tired)continue;
  const c=cancel(now,i.id,official?'Uma competição oficial passou a ocupar a data.':'Indisponibilidade física.');
  now={...now,condition:c.condition};notes.push(...c.notes);
 }
 const offers={day:now.day,scrim:offersFor(now,'scrim'),amistoso:offersFor(now,'amistoso')};
 let invites=now.condition.agenda.invites;
 for(const kind of KINDS){
  const free={...now,condition:{...now.condition,lock:null,agenda:{...now.condition.agenda,offers,invites}}};
  const found=FOUNDERS.filter(f=>f.slot!==now.mine&&!requestProblem(free,kind,f.slot)).flatMap(f=>{
   const window=plan(free,f.slot).find(d=>d.intent===kind&&!d.confirmed&&!dateProblem(free,kind,f.slot,d.date));
   return window?[{slot:f.slot as string,date:window.date,order:hash(`invite:${now.salt}:${now.day}:${kind}:${f.slot}`)}]:[];
  }).sort((a,b)=>a.order-b.order)[0];
  // A rival with a window does not always knock: about one day in three.
  if(!found||found.order%100>=35)continue;
  const invite:Invite={id:idOf(now.day,kind,found.slot,found.date),kind,slot:found.slot,from:'rival',created:now.day,date:found.date,status:'recebido'};
  invites=[...invites,invite];
  notes.push(note(now,`ag:${invite.id}`,`Convite de ${KIND_LABEL[kind]}: ${nameOf(found.slot)}`,`${nameOf(found.slot)} propõe ${KIND_LABEL[kind]} em ${dm(found.date)}. Responda hoje; recusar não tem custo.`));
 }
 return {condition:{...now.condition,agenda:{...now.condition.agenda,offers,invites}},notes};
}

/* ---------------- Integrity ---------------- */
const STATUSES=['recebido','confirmado','recusado','cancelado','expirado','encerrado','iniciado','parcial','concluido'];
export function agendaProblem(a:any,day:number):string|null{
 if(!a||typeof a!=='object'||!Array.isArray(a.invites))return 'Agenda de atividades inválida.';
 const slot=(s:unknown)=>FOUNDERS.some(f=>f.slot===s),int=(n:unknown)=>Number.isInteger(n)&&(n as number)>=1;
 for(const i of a.invites)if(!i||typeof i.id!=='string'||!KINDS.includes(i.kind)||!slot(i.slot)||(i.from!=='manager'&&i.from!=='rival')||!int(i.created)||i.created>day||!int(i.date)||i.date<i.created||i.date>=i.created+HORIZON||!STATUSES.includes(i.status))return 'Convite inválido.';
 if(new Set(a.invites.map((i:Invite)=>i.id)).size!==a.invites.length)return 'Convite repetido.';
 if(!Array.isArray(a.matches))return 'Partidas de treino inválidas.';
 const count=(n:unknown)=>Number.isInteger(n)&&(n as number)>=0,pair=(p:any)=>Array.isArray(p)&&p.length===2&&p.every(count);
 for(const m of a.matches){
  const i=m&&a.invites.find((v:Invite)=>v.id===m.id);
  if(!i||!HELD.includes(i.status)||typeof m.mechanics!=='string'||typeof m.engine!=='string'||typeof m.repertory!=='string'||!Array.isArray(m.maps)||!m.maps.length||m.maps.length>MAPS[i.kind as Kind]||(i.status==='concluido'&&m.maps.length!==MAPS[i.kind as Kind])
   ||m.maps.some((r:any,n:number)=>!r||r.no!==n+1||!count(r.a)||!count(r.b)||r.a===r.b||!pair(r.attack)||!pair(r.defense)||r.attack[0]+r.defense[0]!==r.a||r.attack[1]+r.defense[1]!==r.b||!count(r.points)||!Array.isArray(r.players)||r.players.length!==10||r.players.some((p:any)=>!p||!ATHLETES.has(p.id)||!count(p.k)||!count(p.d))))return 'Partida de treino inválida.';
 }
 if(new Set(a.matches.map((m:MatchRecord)=>m.id)).size!==a.matches.length||a.invites.some((i:Invite)=>HELD.includes(i.status)&&i.status!=='concluido'&&!a.matches.some((m:MatchRecord)=>m.id===i.id)))return 'Partida de treino sem registro.';
 const o=a.offers;
 if(o!==null&&(!o||!int(o.day)||o.day>day||![o.scrim,o.amistoso].every((l:unknown)=>Array.isArray(l)&&l.length<=OFFERS&&l.every(slot))))return 'Oportunidades inválidas.';
 return null;
}
