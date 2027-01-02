'use client';
import {useEffect,useRef,useState} from 'react';
import {localName} from '../../lib/local-environment';
import type {ReactNode} from 'react';
import {CONFERENCES,countryById,flag} from '../../lib/b3/countries';
import {FOUNDERS,replacedSlot} from '../../lib/b3/organization';
import type {Organization} from '../../lib/b3/organization';
import {ATHLETES,CATALOG,athleteById} from '../../lib/b3/catalog';
import {ovr,ovrShown} from '../../lib/b3/athletes';
import {ECONOMY,profileOf,salaryOf} from '../../lib/b3/economy';
import {totalCost} from '../../lib/b3/finance';
import type {Finance} from '../../lib/b3/finance';
import {marketFor} from '../../lib/b3/market';
import Emblem from './emblem';
import {effective,energyOf} from '../../lib/b3/condition';
import type {Condition} from '../../lib/b3/condition';
import {restProblem,trainProblem} from '../../lib/b3/day';
import type {Choice} from '../../lib/b3/day';
import Training from './training';
import Ranked from './ranked';
import {rankedProblem} from '../../lib/b3/ascension';
import {CalendarView,Inbox} from './calendar-view';
import {Competitions} from './competitions';
import type {Sec} from './competitions';
import {DebriefCard,DebriefView,NewsCard,NewsRoom} from './news';
import {newsroom} from '../../lib/b3/news';
import {debrief as debriefOf} from '../../lib/b3/debrief';
import {DAYS,dm,nextOfficial} from '../../lib/b3/calendar';
import {standings} from '../../lib/b3/standings';
import {EVENTS,STAGE_LABEL,bracket,nextFor,phase,phaseFixtures,played,regional,scheduleOn} from '../../lib/b3/circuit';
import type {Competition} from '../../lib/b3/standings';
import {blocker,unread} from '../../lib/b3/clock';
import type {Clock,Message} from '../../lib/b3/clock';
import {Roster} from './market';
import FinancialHub from './finance-hub';
import type {FinView} from './finance-hub';
import {MarketHub,StaffHub} from './hubs';
import MatchExperience from './match';
import type {Live} from '../../lib/b3/live';
import {decided} from '../../lib/b3/live';
import type {Own} from '../../lib/b3/advance';
import AgendaScreen from './agenda';
import {JourneyCard,JourneyView} from './journey';
import {journey} from '../../lib/b3/journey';
import type {Go} from '../../lib/b3/journey';
import {TRIAL_NAME,trialRival} from '../../lib/b3/trial';
import type {Trial} from '../../lib/b3/trial';
import {athleteCareer} from '../../lib/b3/history';
import TeamLogo,{hasLogo} from './team-logo';
import type {AgendaActions} from './agenda';
import {KIND_LABEL,bookedOn,nameOf as clubName} from '../../lib/b3/agenda';
import type {Kind} from '../../lib/b3/agenda';
import './central.css';

/** Central de Comando, direção artística oficial Umbra (19/12/2026). Everything shown is real game data except what is explicitly marked "Em desenvolvimento". */
type Tab='central'|'elenco'|'treinamento'|'mercado'|'staff'|'financas'|'calendario';
const ICON:Record<Tab,string>={
 central:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 elenco:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
 treinamento:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
 mercado:'M7 7h13l-4-4M17 17H4l4 4',
 staff:'M9 3h6v4H9zM8 5H5v16h14V5h-3M9 12h6M9 16h4',
 financas:'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l12-4v4M17 14h.01',
 calendario:'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
};
const TABS:{id:Tab;label:string;short:string}[]=[{id:'central',label:'Central',short:'Central'},{id:'elenco',label:'Elenco',short:'Elenco'},{id:'treinamento',label:'Treinamento',short:'Treino'},{id:'mercado',label:'Mercado',short:'Mercado'},{id:'staff',label:'Staff',short:'Staff'},{id:'financas',label:'Finanças',short:'Finanças'},{id:'calendario',label:'Calendário',short:'Agenda'}];
const SEASON_DAYS=DAYS;
const DECLINE_KEY=localName('ttt.fast.decline');
const fmt=(n:number)=>n.toLocaleString('pt-BR');
const Icon=({d,size=22}:{d:string;size?:number})=><svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>;
const Soon=({children='Em desenvolvimento'}:{children?:string})=><span className="u-soon">{children}</span>;

export default function Central({org,roster,finance,clock,inbox,competition,condition,onRest,onTrain,onRanked,agenda,onSimulate,live,trial,onTrial,onLive,onFinishOfficial,progress,onAdvance,onAdvanceFast,onReadAll,busy,failure,reset}:{org:Organization;roster:string[];finance:Finance|null;clock:Clock;inbox:Message[];competition:Competition;condition:Condition;onRest:()=>void;onTrain:(c:Choice)=>void;onRanked:()=>void;agenda:AgendaActions;onSimulate:()=>void;live:Live|null;trial:Trial|null;onTrial:(t:Trial)=>Promise<void>;onLive:(l:Live)=>Promise<void>;onFinishOfficial:(o:Own)=>Promise<void>;progress:string;onAdvance:()=>void;onAdvanceFast:(decline:boolean)=>void;onReadAll:()=>void;busy:boolean;failure:string;reset:ReactNode}){
 const [tab,setTab]=useState<Tab>('central');
 const [inboxOpen,setInboxOpen]=useState(false);
 const [compOpen,setCompOpen]=useState(false),[compStart,setCompStart]=useState<{sec:Sec;conf:Organization['conference']}|null>(null);
 const [decline,setDeclineState]=useState(()=>{try{return localStorage.getItem(DECLINE_KEY)==='1';}catch{return false;}}),setDecline=(on:boolean)=>{setDeclineState(on);try{localStorage.setItem(DECLINE_KEY,on?'1':'0');}catch{/* the choice lasts for this visit */}};
 const [page,setPage]=useState<'news'|'debrief'|'journey'|null>(null),[proving,setProving]=useState(false);
 const [finView,setFinView]=useState<FinView>('hub');
 const [match,setMatch]=useState<'dossier'|'locker'|'center'|null>(null);
 const TODAY=clock.day,block=blocker(clock,competition),ended=TODAY>=SEASON_DAYS,n=unread(inbox);
 /** A reservation today never disappears silently: starting something else or advancing asks first. */
 const [pending,setPending]=useState<{text:string;ok:string;run:()=>void}|null>(null);
 const booked=bookedOn(condition,TODAY),started=condition.agenda.invites.filter(i=>i.status==='iniciado'&&i.date===TODAY),bookedText=booked.map(i=>`${KIND_LABEL[i.kind]} contra ${clubName(i.slot)}`).join(', ');
 const guard=(run:()=>void)=>{if(!booked.length)return run();setPending({text:`Você tem ${bookedText} confirmado para hoje. Iniciar outra atividade cancela a reserva, sem custo.`,ok:'Cancelar reserva e continuar',run});};
 const advance=()=>{if(!booked.length&&!started.length)return onAdvance();setPending({text:[booked.length?`Você ainda não disputou: ${bookedText}. Ao avançar, a reserva é encerrada sem custo.`:'',started.length?'A Scrim em andamento será encerrada como parcial.':''].filter(Boolean).join(' '),ok:'Avançar mesmo assim',run:onAdvance});};
 const [openMode,setOpenMode]=useState<Kind|null>(null),todayMatch=[...started,...booked][0];
 const go=(t:Tab)=>{setInboxOpen(false);setCompOpen(false);setPage(null);setFinView('hub');setOpenMode(null);setTab(t);};
 const myId=replacedSlot(org.conference),nameOf=(id:string)=>id===myId?org.name:FOUNDERS.find(f=>f.slot===id)?.name??id;
 const news=newsroom({competition,agenda:condition.agenda,mine:myId,name:nameOf}),last=debriefOf(competition,finance,myId),lastSeen=useRef(last?.id);
 // The locker room opens once, right after a new official series of the manager is recorded; afterwards it stays one tap away.
 useEffect(()=>{if(last&&last.id!==lastSeen.current){lastSeen.current=last.id;setInboxOpen(false);setCompOpen(false);setTab('central');setPage('debrief');window.scrollTo(0,0);}},[last]);
 const show=(p:'news'|'debrief'|'journey')=>{setInboxOpen(false);setCompOpen(false);setPage(p);window.scrollTo(0,0);};
 const waiting=condition.agenda.invites.filter(i=>i.status==='recebido').length;
 const tagOf=(id:string)=>FOUNDERS.find(f=>f.slot===id)?.tag??'';
 const done=played(competition),openToday=scheduleOn(TODAY,competition).filter(f=>!done.has(f.id));
 const nextFx=nextFor(myId,TODAY,competition),opponent=nextFx?(nextFx.a===myId?nextFx.b:nextFx.a):null,simPending=!!block&&openToday.length>0;
 // Out of the event: missed the top four, lost the semifinal or already played the final.
 const myEvent=EVENTS.find(e=>phaseFixtures(e,competition).some(f=>f.a===myId||f.b===myId));
 const order=myEvent?phase(myEvent,competition)?.order:null,br=myEvent?bracket(myEvent,competition):null;
 const over=!!order&&!nextFx&&(!order.slice(0,4).includes(myId)||br!.semis.some(f=>competition.cup.some(r=>r.id===f.id&&(r.a===myId||r.b===myId)&&r.winner!==myId))||!!br!.champion);
 const fixed=over?null:nextOfficial(clock.resolved.includes(TODAY)?TODAY+1:TODAY);
 const upcoming=nextFx&&(!fixed||nextFx.day<=fixed.day)?{title:STAGE_LABEL(nextFx),day:nextFx.day}:fixed;
 const hasOpp=!!(opponent&&nextFx&&nextFx.day===upcoming?.day);
 const recent=[...competition.results,...competition.cup].filter(r=>r.human).sort((a,b)=>a.day-b.day).slice(-5).map(r=>r.winner===myId);
 const reg=regional(org.conference,competition);
 const eventTable=myEvent&&competition.cup.some(r=>r.stage==='mr'&&r.group===myEvent)?phase(myEvent,competition):null;
 const sport=eventTable?eventTable.rows:competition.results.some(r=>r.conf===org.conference)?reg?.rows??standings(org.conference,competition.results):null;
 const eventName=myEvent==='masters'?'Masters':'Rivals';
 const base=roster.map(id=>athleteById(id)).filter((a):a is NonNullable<typeof a>=>!!a),ath=base.map(a=>effective(a,condition));
 const energy=Math.round(ath.reduce((n,a)=>n+energyOf(condition,a.id),0)/(ath.length||1));
 const resting=condition.lock?.day===TODAY,restBlock=ended?'A First Journey chegou ao fim.':restProblem(condition,TODAY,competition,myId);
 const trainBlock=ended?'A First Journey chegou ao fim.':trainProblem(condition,TODAY,competition,myId,roster);
 const rankedBlock=ended?'A First Journey chegou ao fim.':rankedProblem(condition,TODAY,competition,myId,roster);
 /** Ascensão Nexus: classified organizations by NP, then those still in placement. Ties keep the founding order. */
 const nexusTable=FOUNDERS.map(f=>{const me=f.slot===myId,n=me?condition.nexus:condition.ai[f.slot]?.nexus;return {id:f.slot,me,name:me?org.name:f.name,np:n?.np??null,rank:n?.rank??null,placed:n?.placement.length??0};}).sort((a,b)=>(b.np??-1)-(a.np??-1)||b.placed-a.placed);
 const payroll=finance?finance.contracts.reduce((n,c)=>n+c.salary,0):base.reduce((n,a)=>n+salaryOf(a),0);
 const balance=finance?finance.balance:ECONOMY.capital;
 const conf=CONFERENCES[org.conference],c=countryById(org.country)!;
 const rivals=FOUNDERS.filter(f=>f.conference===org.conference&&f.slot!==marketFor(CATALOG,org.conference).replaced).map(f=>{
  const ids=CATALOG.clubs[f.slot]??[],list=ids.map(i=>ATHLETES.get(i)!).filter(Boolean);
  return {name:f.name,tag:f.tag,ovr:list.reduce((n,a)=>n+ovr(effective(a,condition)),0)/(list.length||1),payroll:list.reduce((n,a)=>n+salaryOf(a),0)};
 });
 const myOvr=ath.reduce((n,a)=>n+ovr(a),0)/(ath.length||1);
 const table=[{name:org.name,tag:org.tag,ovr:myOvr,payroll,me:true},...rivals.map(r=>({...r,me:false}))].sort((a,b)=>b.ovr-a.ovr);
 const ticker=[`First Journey · 01/01/2027 a 12/03/2027 · ${SEASON_DAYS} dias`,`Conferência ${conf.name} · ${table.length} organizações`,`Capital inicial ${fmt(ECONOMY.capital)} cr · folha ${fmt(payroll)} cr/mês`,'Challenger League, Masters e Rivals · séries BO3 na Doca V2'];
 const pf=finance?profileOf(totalCost(finance)):null;
 const official=simPending&&hasOpp&&nextFx!.day===TODAY;
 const coach=journey({competition,condition,conf:org.conference,mine:myId,roster,day:TODAY,trial});
 const goTo=(g:Go)=>{if(g==='trial')setProving(true);else if(g==='training')go('treinamento');else if(g==='scrim'){go('treinamento');setOpenMode('scrim');}else if(g==='competitions'){setPage(null);setCompStart(null);setCompOpen(true);}else{go('central');setTimeout(()=>document.querySelector('.u-next')?.scrollIntoView({block:'start'}),0);return;}window.scrollTo(0,0);};
 if(proving){const rival=trialRival(org.conference,base);return <MatchExperience org={org} roster={roster} condition={condition} oppId={rival} competition={competition} start="locker" day={TODAY} stage={TRIAL_NAME} official={null} trial={{save:onTrial,first:!trial}} onExit={()=>{setProving(false);window.scrollTo(0,0);}}/>;}
 if(match&&opponent)return <MatchExperience org={org} roster={roster} condition={condition} oppId={opponent} competition={competition} start={match} day={TODAY} stage={STAGE_LABEL(nextFx!)} official={official?{fixture:nextFx!,live,save:onLive,finish:async o=>{await onFinishOfficial(o);setMatch(null);}}:null} onExit={()=>{setMatch(null);window.scrollTo(0,0);}}/>;
 return <div className="u-app">
  <header className="u-glass u-head">
   <div className="u-brand"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l9 10-9 10-9-10z" fill="none" stroke="#C4B5FD" strokeWidth="1.6"/><path d="M12 7l4.5 5-4.5 5-4.5-5z" fill="#8B5CF6"/></svg><span>TTT</span></div>
   <div className="u-season"><span className="u-hide-s">First Journey</span><b>Dia {TODAY} <i>/ {SEASON_DAYS} · {dm(TODAY)}/2027</i></b><div className="u-bar" role="progressbar" aria-label="Progresso da First Journey" aria-valuemin={0} aria-valuemax={SEASON_DAYS} aria-valuenow={TODAY}><div style={{width:`${TODAY/SEASON_DAYS*100}%`}}/></div></div>
   <div className="u-tools">
    <div className="u-chip" aria-label={`Saldo ${fmt(balance)} créditos`}><Icon d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 8v8M9 10.5h6" size={20}/><b>{fmt(balance)} <small>cr</small></b></div>
    <button className={`u-icon-btn u-bell${n?' has':''}`} aria-label={n?`Caixa de entrada: ${n} não lidas`:'Caixa de entrada'} aria-pressed={inboxOpen} onClick={()=>setInboxOpen(o=>!o)}><Icon d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" size={21}/>{n>0&&<i className="u-badge" aria-hidden="true">{n}</i>}</button>
    <button className="u-btn u-primary" disabled={!!block||ended||busy} aria-disabled={!!block||ended||busy} onClick={advance}>{ended?'Fim da jornada':'Avançar dia'}</button>
   </div>
  </header>

  <div className="u-main" id="conteudo">
   {failure&&<p className="b3-err" role="alert">{failure}</p>}
   {block&&<div className="u-glass u-block" role="status"><b>Partida oficial pendente</b><span>{block.title} · {dm(block.day)}. {official?live?decided(live.done)?'Sua série terminou. Conclua a rodada para registrar o resultado.':'Sua série está em andamento e salva.':'Jogue a sua série round a round ou simule a rodada, no cartão Próxima partida.':simPending?'Simule a rodada no cartão Próxima partida.':'O relógio fica parado aqui até o próximo incremento.'}</span></div>}
   {todayMatch&&tab==='central'&&!compOpen&&!inboxOpen&&!page&&<div className="u-glass u-block" role="status"><b>Partida de hoje</b><span>{KIND_LABEL[todayMatch.kind]} contra {clubName(todayMatch.slot)}</span><button className="u-btn u-primary" onClick={()=>{go('treinamento');setOpenMode(todayMatch.kind);}}>Ir para a partida →</button></div>}
   {/* Always present: the page must not move under the pointer when a message appears. */}
   <p className="u-sub u-progress" role="status">{progress}</p>
   {pending&&<div className="u-modal" role="alertdialog" aria-modal="true" aria-label="Reserva confirmada para hoje"><div className="u-glass"><p>{pending.text}</p><div className="u-actions"><button className="u-btn u-primary" onClick={()=>{const run=pending.run;setPending(null);run();}}>{pending.ok}</button><button className="u-btn" autoFocus onClick={()=>setPending(null)}>Voltar</button></div></div></div>}
   {compOpen&&<Competitions start={compStart} org={org} roster={roster} clock={clock} competition={competition} onClose={()=>setCompOpen(false)}/>}
   {inboxOpen&&<Inbox inbox={inbox} invites={condition.agenda.invites} busy={busy} onRespond={agenda.onRespond} onReadAll={onReadAll} onClose={()=>setInboxOpen(false)}/>}
   {tab==='central'&&!compOpen&&page==='news'&&<NewsRoom list={news} org={org} mine={myId} onClose={()=>setPage(null)} onCompetition={n=>{setCompStart({sec:n.id.split(':').some(x=>x==='masters'||x==='rivals')?'interconf':'challenger',conf:n.confs[0]});setCompOpen(true);setPage(null);window.scrollTo(0,0);}}/>}
   {tab==='central'&&!compOpen&&page==='debrief'&&last&&<DebriefView d={last} org={org} mine={myId} nameOf={nameOf} onClose={()=>setPage(null)} onRival={hasOpp?()=>setMatch('dossier'):null} onTraining={()=>go('treinamento')} onNews={()=>show('news')}/>}
   {tab==='central'&&!compOpen&&page==='journey'&&<JourneyView j={coach} trial={trial} nameOf={nameOf} onGo={goTo} onClose={()=>setPage(null)}/>}
   {tab==='central'&&!compOpen&&!page&&<div className="u-grid">
    <section className="u-glass u-org" aria-labelledby="u-org-t">
     <h2 id="u-org-t" className="u-h">Sua organização</h2>
     <div className="u-emblem"><span aria-hidden="true" className="u-aura"/><Emblem emblem={org.emblem} size={120} label={`Emblema de ${org.name}`}/></div>
     <div><div className="u-name">{org.name} <span className="b3-tag">{org.tag}</span></div><div className="u-sub">{flag(c.iso)} {c.name} · Conferência {conf.name}</div><div className="u-sub">Tier 3 · Substitui NIGHTFALL ({org.replaces})</div></div>
     <div className="u-recent"><div className="u-sub">Desempenho recente</div><div className="u-form" aria-label={recent.length?`Últimas séries: ${recent.map(w=>w?'vitória':'derrota').join(', ')}`:'Sem partidas disputadas'}>{[0,1,2,3,4].map(i=>{const w=recent[i];return <span key={i} className={w===undefined?'':w?'w':'l'}>{w===undefined?'–':w?'V':'D'}</span>;})}</div><div className="u-sub">{recent.length?`${recent.filter(Boolean).length} vitória(s) em ${recent.length} série(s)`:'Nenhuma partida disputada ainda'}</div></div>
     <button className="u-link" onClick={()=>go('elenco')}>Ver elenco →</button>
    </section>

    <section className="u-glass u-next" aria-labelledby="u-next-t">
     <div className="u-rowb"><h2 id="u-next-t" className="u-h">Próxima partida</h2>{official&&<span className="u-soon">{live?'Em andamento':'Hoje'}</span>}</div>
     <div className="u-bigtitle">{upcoming?upcoming.title:'Sem partida oficial'}</div>
     {upcoming&&<div className="u-sub u-center">{dm(upcoming.day)}/2027 · {upcoming.day===TODAY?'hoje':`em ${upcoming.day-TODAY} dia${upcoming.day-TODAY>1?'s':''}`}</div>}
     <div className="u-vs">
      <div className="u-team"><Emblem emblem={org.emblem} size={104} label={`Emblema de ${org.name}`}/><span>{org.name}</span></div>
      <span className="u-vs-t" aria-hidden="true">VS</span>
      <div className="u-team u-rival">{hasOpp&&hasLogo(tagOf(opponent!))?<TeamLogo tag={tagOf(opponent!)} size={104}/>:<svg width="104" height="104" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4L92 50 50 96 8 50Z" fill="#191529" stroke="#5B8CFF" strokeWidth="2"/><path d="M50 18L78 50 50 82 22 50Z" fill="#1E2A5E"/></svg>}<span>{opponent&&nextFx&&nextFx.day===upcoming?.day?nameOf(opponent):'Adversário a definir'}</span></div>
     </div>
     <div className="u-sub u-center">{opponent&&nextFx&&nextFx.day===upcoming?.day?'Confronto oficial da First Journey':over?'Sua campanha nesta competição terminou':'Sem confronto agendado'}</div>
     <div className="u-actions"><button className="u-btn" disabled={!hasOpp} aria-disabled={!hasOpp} onClick={()=>setMatch('dossier')}>Analisar adversário</button>{!official&&<button className="u-btn" disabled={!hasOpp} aria-disabled={!hasOpp} onClick={()=>setMatch('locker')}>Partida de demonstração</button>}{!live&&<button className="u-btn" disabled={!simPending||busy} aria-disabled={!simPending||busy} onClick={onSimulate}>{busy&&progress?'Simulando…':'Simular rodada'}</button>}</div>
     {official&&<button className="u-btn u-primary u-fast" disabled={busy} onClick={()=>setMatch(live?'center':'locker')}>{live?decided(live.done)?'Concluir a rodada':'Continuar partida oficial':'Jogar partida oficial'}</button>}
     {!block&&!ended&&<button className="u-btn u-fast" disabled={busy} onClick={()=>onAdvanceFast(decline)}>Avançar até a próxima decisão</button>}
     {!block&&!ended&&<div className="u-sub u-center">{progress||'Passa os dias e para em partida oficial, convite, alerta de energia ou de caixa.'}</div>}
     {!block&&!ended&&<label className="u-check"><input type="checkbox" checked={decline} onChange={e=>setDecline(e.target.checked)}/>Recusar convites de Scrim e Amistoso no caminho</label>}
     {waiting>0&&!block&&!ended&&<button className="u-btn u-primary u-fast" onClick={()=>{setInboxOpen(true);window.scrollTo(0,0);}}>{waiting===1?'Ver convite →':`Ver ${waiting} convites →`}</button>}
     {simPending&&<div className="u-sub u-center">Ao simular, a equipe segue o plano padrão dela.</div>}
    </section>

    <JourneyCard j={coach} onOpen={()=>show('journey')} onGo={goTo}/>
    <DebriefCard d={last} nameOf={nameOf} onOpen={()=>show('debrief')}/>
    <NewsCard list={news} org={org} mine={myId} onOpen={()=>show('news')}/>

    <section className="u-glass u-comp" aria-labelledby="u-comp-t">
     <h2 id="u-comp-t" className="u-h">Competição atual</h2>
     <div className="u-lav">{eventTable?eventName:`Conferência ${conf.name}`}</div>
     {sport?<ol className="u-table" aria-label={eventTable?`Classificação do ${eventName}`:'Classificação esportiva da conferência'}>{sport.map(r=><li key={r.id} className={r.id===myId?'me':''}><span>{r.tied?`${r.rank}*`:r.rank}</span><b>{nameOf(r.id)}</b><em>{r.wins}V {r.losses}D</em></li>)}</ol>
     :<ol className="u-table" aria-label="Ranking de força por OVR médio do elenco">{table.map((r,i)=><li key={r.tag} className={r.me?'me':''}><span>{i+1}</span><b>{r.name}</b><em>OVR {r.ovr.toFixed(1).replace('.',',')}</em></li>)}</ol>}
     <div className="u-sub">{sport?`Classificação esportiva (${eventTable?eventName:'Challenger League'}). * posição compartilhada.`:'Ranking de força por OVR médio. Ainda não é classificação esportiva: não há séries disputadas.'}</div>
     <button className="u-link" onClick={()=>{setCompStart(null);setCompOpen(true);}}>Ver competições e rankings →</button>
    </section>

    <section className="u-glass u-squad" aria-labelledby="u-sq-t">
     <h2 id="u-sq-t" className="u-h">Meu elenco</h2>
     <ul className="u-orbs">{ath.map(a=><li key={a.id}><span className="u-orb" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="38" r="20" fill="#4A3F6B"/><path d="M10 100C10 76 28 64 50 64S90 76 90 100Z" fill="#4A3F6B"/></svg><i>{ovrShown(a)}</i></span><b>{a.nick}</b><small>{a.role}{a.igl?' · IGL':''}</small></li>)}</ul>
     <button className="u-link" onClick={()=>go('elenco')}>Gerenciar elenco →</button>
    </section>

    <section className="u-glass u-train" aria-labelledby="u-tr-t">
     <div className="u-rowb"><h2 id="u-tr-t" className="u-h">Treinamento</h2></div>
     <div className="u-ring" role="img" aria-label={`Energia média do elenco: ${energy} de 100`}><svg viewBox="0 0 150 150"><circle cx="75" cy="75" r="64" fill="none" stroke="#221C38" strokeWidth="8"/><circle cx="75" cy="75" r="64" fill="none" stroke={energy<60?'#F59E0B':'#8B5CF6'} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${energy*4.02} 402`} transform="rotate(-90 75 75)"/></svg><b>{energy}</b></div>
     <div className="u-sub u-center">Energia média do elenco{resting?condition.lock?.kind==='rest'?' · descanso marcado hoje':condition.lock?.kind==='ranked'?' · Ranked jogada hoje':condition.lock?.kind==='scrim'?' · Scrim disputada hoje':condition.lock?.kind==='amistoso'?' · Amistoso disputado hoje':' · treino feito hoje':''}</div>
     <button className="u-btn u-primary" onClick={()=>go('treinamento')}>Ver Centro de treinamento →</button>
    </section>

    <section className="u-glass u-fin" aria-labelledby="u-fin-t">
     <h2 id="u-fin-t" className="u-h">Finanças</h2>
     <div className="u-money">{fmt(balance)}<small>cr</small></div>
     <div className="u-sub">Saldo disponível{pf?` · Perfil ${pf.id} · ${pf.label}`:''}</div>
     <div className="u-sub">Folha mensal {fmt(payroll)} cr</div>
     <button className="u-link" onClick={()=>go('financas')}>Consultar orçamento →</button>
    </section>
   </div>}

   {tab==='elenco'&&<><div className="u-glass u-bar-info"><h1 className="u-h1">Meu elenco</h1><span>5 atletas · Folha mensal <b>{fmt(payroll)} cr</b> · Idade média <b>{(ath.reduce((n,a)=>n+a.age,0)/(ath.length||1)).toFixed(0)} anos</b></span></div><Roster ids={roster} view={a=>effective(a,condition)} career={id=>athleteCareer(athleteById(id)!,myId,competition,condition)} nameOf={nameOf}/></>}
   {tab==='financas'&&!compOpen&&<FinancialHub finance={finance} org={org} day={TODAY} view={finView} onView={setFinView} onCalendar={()=>go('calendario')}/>}
   {tab==='calendario'&&<CalendarView clock={clock} finance={finance} invites={condition.agenda.invites}/>}
   {tab==='treinamento'&&<Training start={openMode} ath={ath} base={base} condition={condition} day={TODAY} restBlock={restBlock} trainBlock={trainBlock} onRest={()=>guard(onRest)} onTrain={c=>guard(()=>onTrain(c))} busy={busy} agenda={(kind:Kind,back:()=>void)=><AgendaScreen kind={kind} x={{condition,day:TODAY,competition,mine:myId,roster,salt:`${org.name}|${org.tag}`}} busy={busy} onBack={back} {...agenda}/>} ranked={back=><Ranked roster={roster} condition={condition} day={TODAY} table={nexusTable} block={rankedBlock} onPlay={()=>guard(onRanked)} onBack={back} busy={busy}/>}/>}
   {tab==='mercado'&&<MarketHub/>}
   {tab==='staff'&&<StaffHub/>}
   <div className="u-foot">{reset}</div>
  </div>

  <div className="u-glass u-live"><span className="u-live-t"><i aria-hidden="true"/>TTT LIVE</span><div className="u-ticker" aria-label="Informações da temporada"><div className="u-track">{[...ticker,...ticker].map((t,i)=><span key={i}>{t}<em aria-hidden="true"> ◆ </em></span>)}</div></div></div>

  <nav aria-label="Navegação principal" className="u-glass u-nav">{TABS.map(t=><button key={t.id} aria-label={t.label} className={`u-tab${tab===t.id?' on':''}`} aria-current={tab===t.id?'page':undefined} onClick={()=>go(t.id)}><Icon d={ICON[t.id]} size={24}/><span className="u-t-full">{t.label}</span><span className="u-t-short" aria-hidden="true">{t.short}</span></button>)}</nav>
 </div>;
}
