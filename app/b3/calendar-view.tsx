'use client';
import {useState} from 'react';
import {CALENDAR,DAYS,dateOf,dm,eventsOn} from '../../lib/b3/calendar';
import type {CalEvent,Category} from '../../lib/b3/calendar';
import type {Clock,Message} from '../../lib/b3/clock';
import type {Finance} from '../../lib/b3/finance';
import {KIND_LABEL,nameOf} from '../../lib/b3/agenda';
import type {Invite} from '../../lib/b3/agenda';

const fmt=(n:number)=>n.toLocaleString('pt-BR');
const CATS:Category[]=['Competição','Treinamento','Finanças'];
const payment=(finance:Finance|null,day:number)=>{
 if(!finance)return 0;const iso=dateOf(day);
 return finance.contracts.reduce((n,c)=>n+c.installments.filter(p=>p.date===iso).reduce((m,p)=>m+p.amount,0),0);
};
const tag=(e:CalEvent)=>e.official==='all'?'Série oficial':e.official==='qualified'?'Oficial · classificados':e.optional?'Opcional':'';

/** Calendar Hub (Umbra 07). Real calendar data and the manager's real payment schedule; nothing here is simulated. */
const ANSWER:Record<string,string>={confirmado:'Convite aceito.',recusado:'Convite recusado.',cancelado:'Reserva cancelada.',expirado:'Convite expirado.',encerrado:'Reserva encerrada.',iniciado:'Em andamento.',parcial:'Sessão parcial.',concluido:'Concluído.'};
export function CalendarView({clock,finance,invites}:{clock:Clock;finance:Finance|null;invites:readonly Invite[]}){
 const reserved=(d:number)=>invites.filter(i=>(i.status==='confirmado'||i.status==='iniciado')&&i.date===d);
 const [page,setPage]=useState(Math.floor((clock.day-1)/28));
 const [sel,setSel]=useState(clock.day);
 const pages=Math.ceil(DAYS/28),from=page*28+1,to=Math.min(DAYS,from+27);
 const days=Array.from({length:to-from+1},(_,i)=>from+i);
 const events=eventsOn(sel),pay=payment(finance,sel);
 const upcoming=CALENDAR.filter(e=>e.day>=clock.day&&(e.official||e.kind==='payment'||e.kind==='confirmation'||e.kind==='review')).sort((a,b)=>a.day-b.day).slice(0,4);
 return <section className="u-glass u-locked" aria-labelledby="u-cal">
  <div className="u-rowb"><h1 id="u-cal" className="u-h1">Calendar Hub</h1><span className="u-soon">First Journey · {clock.day}/{DAYS} dias</span></div>
  <div className="u-rowb"><button className="u-btn" disabled={page===0} onClick={()=>setPage(page-1)}>‹ Anterior</button><b className="u-lav">Dias {String(from).padStart(2,'0')} a {String(to).padStart(2,'0')}</b><button className="u-btn" disabled={page>=pages-1} onClick={()=>setPage(page+1)}>Próximo ›</button></div>
  <div className="u-legend" aria-hidden="true"><span className="d comp"/>Competição<span className="d trn"/>Treinamento<span className="d fin"/>Finanças</div>
  <div className="u-days" role="group" aria-label="Dias da temporada">{days.map(d=>{
   const ev=eventsOn(d),cats=CATS.filter(c=>ev.some(e=>e.cat===c)||(c==='Finanças'&&payment(finance,d)>0)||(c==='Treinamento'&&reserved(d).length>0));
   return <button key={d} className={`u-day${d===clock.day?' today':''}${d<clock.day?' past':''}${d===sel?' sel':''}`} aria-pressed={d===sel} aria-label={`Dia ${d}, ${dm(d)}${d===clock.day?', hoje':''}${cats.length?`, ${cats.join(', ')}`:''}`} onClick={()=>setSel(d)}>
    <b>{d}</b><small>{dm(d)}</small><span className="u-dots" aria-hidden="true">{cats.map(c=><i key={c} className={c==='Competição'?'d comp':c==='Treinamento'?'d trn':'d fin'}/>)}</span></button>;})}</div>
  <h2 className="u-h">Dia {sel} · {dm(sel)}/2027{sel===clock.day?' · hoje':sel<clock.day?' · concluído':''}</h2>
  {events.length===0&&pay===0&&!reserved(sel).length?<p className="u-sub">Sem compromissos neste dia.</p>:<ul className="u-events">
   {events.filter(e=>e.kind!=='payment').map(e=><li key={e.id}><b>{e.title}</b><span>{e.detail}{e.experimental?' Parâmetros experimentais.':''}</span><em>{tag(e)}</em></li>)}
   {reserved(sel).map(i=><li key={i.id}><b>{KIND_LABEL[i.kind]} contra {nameOf(i.slot)}</b><span>Reserva confirmada.</span><em>{KIND_LABEL[i.kind]}</em></li>)}
   {pay>0&&<li><b>Pagamento de salários</b><span>Folha dos contratos do elenco.</span><em>{fmt(pay)} cr</em></li>}
  </ul>}
  <h2 className="u-h">Próximos compromissos</h2>
  <ul className="u-events">{upcoming.map(e=><li key={e.id}><b>{dm(e.day)} · {e.title}</b><span>{e.detail}</span><em>{e.day===clock.day?'hoje':`em ${e.day-clock.day} d`}</em></li>)}</ul>
 </section>;
}

export function Inbox({inbox,invites,busy,onRespond,onReadAll,onClose}:{inbox:Message[];invites:readonly Invite[];busy:boolean;onRespond:(id:string,accept:boolean)=>void;onReadAll:()=>void;onClose:()=>void}){
 const list=[...inbox].reverse(),n=inbox.filter(m=>!m.read).length;
 return <section className="u-glass u-locked" aria-labelledby="u-ib">
  <div className="u-rowb"><h1 id="u-ib" className="u-h1">Caixa de entrada</h1><div className="u-actions"><button className="u-btn" disabled={!n} onClick={onReadAll}>Marcar como lidas</button><button className="u-btn" onClick={onClose}>Fechar</button></div></div>
  {list.length===0?<p className="u-sub">Nenhuma mensagem.</p>:<ul className="u-events u-inbox">{list.map(m=>{const inv=m.kind==='agenda'?invites.find(i=>`ag:${i.id}`===m.id):undefined,open=inv?.status==='recebido'?inv:undefined,done=inv&&!open?ANSWER[inv.status]:'';
   return <li key={m.id} className={m.read?'':'new'}><b>{m.title}</b><span>{m.body}{open&&<span className="u-actions u-left"><button className="u-btn u-primary" disabled={busy} onClick={()=>onRespond(open.id,true)}>Aceitar</button><button className="u-btn" disabled={busy} onClick={()=>onRespond(open.id,false)}>Recusar</button></span>}{done&&<span className="u-answer">{done}</span>}</span><em>Dia {m.day} · {dm(m.day)}</em></li>;})}</ul>}
 </section>;
}
