'use client';
import {useState} from 'react';
import {HORIZON,KIND_LABEL,dateProblem,datesFor,levelOf,nameOf,relationPoints,requestProblem,squadOvr,todayOffers} from '../../lib/b3/agenda';
import type {Ctx,Invite,Kind} from '../../lib/b3/agenda';
import {FOUNDERS} from '../../lib/b3/organization';
import {CONFERENCES} from '../../lib/b3/countries';
import {dm} from '../../lib/b3/calendar';
import type {Directive} from '../../lib/b3/agenda';
import {PlayCard,Report} from './agenda-match';

export interface AgendaActions {onRequest:(kind:Kind,slot:string,date:number)=>void;onRespond:(id:string,accept:boolean)=>void;onCancel:(id:string)=>void;onPlay:(id:string,directive:Directive|null)=>void;onFinish:(id:string)=>void;}
const LEAD:Record<Kind,string>={scrim:'Sessão privada de três mapas contra outra organização. Custa 27 de energia por titular.',amistoso:'Partida única e pública na sua carreira. Custa 10 de energia por titular; até dois rivais por dia.'};
const founder=(slot:string)=>FOUNDERS.find(f=>f.slot===slot)!;
const when=(date:number,today:number)=>date===today?'Hoje':date===today+1?`Amanhã · ${dm(date)}`:dm(date);
/** Monogram: the founding organizations have no approved logo yet. */
const Mono=({tag}:{tag:string})=><svg className="u-mono" width="48" height="48" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 3L97 50 50 97 3 50Z" fill="#141024" stroke="#5B8CFF" strokeWidth="3"/><text x="50" y="58" textAnchor="middle" fontSize="22" fontWeight="800" fill="#e7e2ff">{tag}</text></svg>;

/** Scrim and Amistoso (INC-09B.1): opportunities, invitations and reservations. No recommendation or acceptance hints (SC-13). */
export default function AgendaScreen({kind,x,busy,onBack,onRequest,onRespond,onCancel,onPlay,onFinish}:{kind:Kind;x:Ctx;busy:boolean;onBack:()=>void}&AgendaActions){
 const [chosen,setChosen]=useState<Record<string,number>>({});
 const agenda=x.condition.agenda,offers=todayOffers(x)[kind];
 const received=agenda.invites.filter(i=>i.kind===kind&&i.status==='recebido');
 const todays=agenda.invites.filter(i=>i.kind===kind&&i.date===x.day&&(i.status==='confirmado'||i.status==='iniciado'));
 const reports=agenda.matches.map(m=>({m,i:agenda.invites.find(v=>v.id===m.id)!})).filter(r=>r.i.kind===kind).reverse();
 const booked=agenda.invites.filter(i=>i.kind===kind&&i.status==='confirmado'&&i.date>x.day).sort((a,b)=>a.date-b.date);
 const log=agenda.invites.filter(i=>i.kind===kind&&i.status!=='recebido'&&i.status!=='confirmado'&&i.status!=='iniciado'&&i.status!=='concluido').slice(-6).reverse();
 const info=(slot:string)=>{const f=founder(slot),p=relationPoints(agenda,slot);
  return <div className="u-rival-id"><Mono tag={f.tag}/><div><b>{f.name}</b><small>Conferência {CONFERENCES[f.conference].name} · Tier 3 · OVR médio {Math.round(squadOvr(x,slot))}{p>=2?` · ${levelOf(p)}`:''}</small></div></div>;};
 const STATUS:Record<Invite['status'],string>={recebido:'Aguardando',confirmado:'Confirmado',recusado:'Recusado',cancelado:'Cancelado',expirado:'Expirado',encerrado:'Encerrado sem partida',iniciado:'Em andamento',parcial:'Parcial',concluido:'Concluído'};
 return <section className="u-glass u-tr" aria-labelledby="u-trm">
  <button className="u-link" onClick={onBack}>← Centro de treinamento</button>
  <div className="u-rowb"><h1 id="u-trm" className="u-h1">{KIND_LABEL[kind]}</h1><span className="u-soon">Partidas por simulação</span></div>
  <p className="u-sub">{LEAD[kind]}</p>

  {todays.length>0&&<><h2 className="u-h">Partida de hoje</h2>{todays.map(i=><PlayCard key={i.id} invite={i} x={x} busy={busy} onPlay={onPlay} onFinish={onFinish} onCancel={onCancel}>{info(i.slot)}</PlayCard>)}</>}

  {reports.length>0&&<><h2 className="u-h">{kind==='scrim'?'Relatórios privados':'Relatórios'}</h2>{reports.slice(0,5).map((r,n)=><Report key={r.m.id} invite={r.i} record={r.m} open={n===0&&r.i.date===x.day}/>)}</>}

  {received.length>0&&<><h2 className="u-h">Convites recebidos</h2><ul className="u-offers">{received.map(i=>{const problem=dateProblem(x,kind,i.slot,i.date,i.id);
   return <li key={i.id}>{info(i.slot)}<p className="u-sub">Propõe {when(i.date,x.day).toLowerCase()}. Responda hoje; recusar não tem custo.</p>
    <div className="u-actions u-left"><button className="u-btn u-primary" disabled={!!problem||busy} aria-disabled={!!problem||busy} onClick={()=>onRespond(i.id,true)}>Aceitar</button><button className="u-btn" disabled={busy} onClick={()=>onRespond(i.id,false)}>Recusar</button></div>
    {problem&&<small role="status">{problem}</small>}</li>;})}</ul></>}

  <h2 className="u-h">Oportunidades de hoje</h2>
  {offers.length===0?<p className="u-sub" role="status">Nenhuma organização disponível hoje. Calendário, energia, agenda e intervalos entre confrontos limitam as opções; volte amanhã ou escolha outra atividade.</p>:
  <ul className="u-offers">{offers.map(slot=>{
   const mine=agenda.invites.filter(i=>i.kind===kind&&i.slot===slot&&i.created===x.day&&i.from==='manager').pop();
   const blocked=requestProblem(x,kind,slot),dates=datesFor(x,kind,slot),date=dates.includes(chosen[slot])?chosen[slot]:dates[0];
   const why=blocked??(dates.length?null:Array.from({length:HORIZON},(_,i)=>dateProblem(x,kind,slot,x.day+i)).find(p=>p&&!p.startsWith('Fora')&&!p.startsWith('As atividades'))??'Sem data disponível.');
   return <li key={slot}>{info(slot)}
    {mine?<p className={`u-answer ${mine.status==='recusado'?'no':'yes'}`} role="status">{mine.status==='recusado'?`Pedido para ${dm(mine.date)} recusado.`:mine.status==='cancelado'?`Reserva de ${dm(mine.date)} cancelada.`:`Pedido aceito para ${dm(mine.date)}.`}</p>:
     why?<small role="status">{why}</small>:<>
     <div role="radiogroup" aria-label={`Data contra ${nameOf(slot)}`} className="u-dates">{dates.map(d=><button key={d} role="radio" aria-checked={d===date} className={`u-opt${d===date?' on':''}`} onClick={()=>setChosen(c=>({...c,[slot]:d}))}>{when(d,x.day)}</button>)}</div>
     <button className="u-btn u-primary" disabled={busy} aria-disabled={busy} onClick={()=>onRequest(kind,slot,date)}>Solicitar</button></>}
   </li>;})}</ul>}

  <h2 className="u-h">Próximas reservas</h2>
  {booked.length===0?<p className="u-sub">Nenhuma reserva.</p>:<ul className="u-offers">{booked.map(i=><li key={i.id}>{info(i.slot)}<p className="u-sub">{when(i.date,x.day)}</p><button className="u-btn" disabled={busy} onClick={()=>onCancel(i.id)}>Cancelar reserva</button></li>)}</ul>}

  {log.length>0&&<><h2 className="u-h">Respostas e encerramentos recentes</h2><ul className="u-events">{log.map(i=><li key={i.id}><b>{nameOf(i.slot)}</b><span>{dm(i.date)}{i.reason?` · ${i.reason}`:''}</span><em>{STATUS[i.status]}</em></li>)}</ul></>}
 </section>;
}
