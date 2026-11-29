'use client';
import type {ReactNode} from 'react';
import type {Workspace} from '../lib/game';
import {PLAYERS,MAP_NAMES} from '../lib/game';
import {growthFor} from '../lib/development';
import {currentFixture,nextFixture,dayClosed} from '../lib/career-state';
import {pendingNpc} from '../lib/circuit-state';
import {cashCents,clubFinance} from '../lib/club-finance';
import {opponentFor} from '../lib/opponents';
import {MENU_GROUPS} from './category-menu';
import {UiIcon} from './ui-icons';

type Props={workspace:Workspace;busy:boolean;onCategory:(index:number)=>void;onOpen:(tab:number)=>void;onReport:(id:string)=>void};
const money=(cents:number)=>(cents/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+' cr.';
const decimal=(v:number)=>v.toLocaleString('pt-BR',{maximumFractionDigits:1});
function Title({children,icon}:{children:ReactNode;icon?:string}){return <div className="arena-title">{icon&&<UiIcon name={icon}/>}<h2>{children}</h2><span aria-hidden="true">///</span></div>;}

function RecentMatches({workspace,busy,onReport}:Pick<Props,'workspace'|'busy'|'onReport'>) {
 const matches = (workspace.career?.circuit?.matches ?? [])
  .filter(match => match.a === 'user' && match.result)
  .sort((a,b) => b.day - a.day)
  .slice(0,5);
 return <section className="arena-panel arena-recent">
  <Title icon="history">Últimos confrontos</Title>
  {matches.length ? <ul>{matches.map(match => {
   const {winner,score} = match.result!;
   const outcome = winner === null ? 'Empate' : winner === 'A' ? 'Vitória' : 'Derrota';
   return <li key={match.id}><button type="button" disabled={busy} onClick={()=>onReport(match.id)}>
    <span><strong>{opponentFor(match.b).name}</strong><small>Dia {match.day} · {MAP_NAMES[match.map]}</small></span>
    <span>{outcome} <b>{score.A} × {score.B}</b></span>
    <UiIcon name="arrow"/><span className="sr-only">Abrir relatório</span>
   </button></li>;
  })}</ul> : <p className="arena-empty">Os resultados oficiais aparecem após a estreia da organização.</p>}
 </section>;
}

function FinanceSummary({workspace,busy,onOpen}:Pick<Props,'workspace'|'busy'|'onOpen'>) {
 const career = workspace.career, circuit = career?.circuit;
 const finance = circuit?.finance;
 // Only unpaid payroll and operating costs are commitments at this point.
 const remaining = career && finance ? clubFinance(career.roster,28).ledger.filter(entry =>
  entry.day > finance.closedThrough && (entry.kind === 'salary' || entry.kind === 'operation')) : [];
 const due = remaining[0]?.day;
 const nextCost = remaining.filter(entry=>entry.day===due).reduce((sum,entry)=>sum-entry.cents,0);
 const cash = finance ? cashCents(finance) : 0;
 const projected = remaining.reduce((sum,entry)=>sum+entry.cents,cash);
 return <section className="arena-panel arena-finance">
  <Title icon="finance">Finanças</Title>
  {finance ? <>
   <div className="arena-finance-row"><span>{circuit?.closed?'Caixa final':'Caixa disponível'}</span><strong className="arena-cash">{money(cash)}</strong></div>
   {due && <p className="arena-obligation">Salários e operação · Dia {due}<b>{money(nextCost)}</b></p>}
   {!circuit?.closed && <p className="arena-obligation">Projeção com despesas contratadas<b>{money(projected)}</b></p>}
  </> : <p className="arena-empty">{career?'Caixa indisponível nesta agenda.':'Finanças disponíveis após a inscrição.'}</p>}
  <button type="button" className="arena-link" disabled={busy} onClick={()=>onOpen(10)}>Consultar finanças <UiIcon name="arrow"/></button>
 </section>;
}

/** Arena Premium C + blue accents B. Callbacks and data retain the existing gameplay contract. */
export function CommandHome({workspace:w,busy,onCategory,onOpen,onReport}:Props){
 const c=w.career,s=w.session,next=c?nextFixture(c):undefined,today=c?currentFixture(c):undefined;
 const active=!!s&&s.state.phase!=='finished',complete=!!c?.agendaCompleted,processing=!!c&&!!pendingNpc(c);
 const full=w.draft.selected.length===5,closed=c?dayClosed(c):!!w.development?.used;
 const trainBlocked=busy||!full||closed||!!s||complete;
 const selected=w.draft.selected.map(id=>PLAYERS.find(p=>p.id===id)!).filter(Boolean);
 const teamOverall=selected.length?selected.reduce((sum,p)=>sum+growthFor(w.development,p.id).attrs.reduce((a,b)=>a+b,0)/8,0)/selected.length:null;
 const enemyId=active?s.metadata?.opponentId:next?.opponentId,enemy=enemyId?opponentFor(enemyId):undefined;
 const map=active?s.map:next?.map;
 const primary=active?{label:'Continuar partida',tab:3}:processing?{label:'Concluir rodada',tab:8}:complete?{label:'Ver circuito',tab:9}:today&&!s?{label:'Preparar confronto',tab:2}:c?{label:'Abrir calendário',tab:8}:full?{label:'Iniciar meu circuito',tab:8}:{label:'Montar meu elenco',tab:1};
 const trainingStatus=!full?'Escolha cinco titulares':complete?'Ciclo concluído':active?'Partida em andamento':s?'Avance pelo calendário':closed?'Treino de hoje encerrado':'Treino disponível';
 const trainedDays=c?.days.filter(day=>day.status==='trained').length;
 const help=complete?'Consulte a classificação final no Circuito.':processing?'Conclua a rodada para avançar o calendário.':active?'Continue a partida para concluir o confronto.':today?'Revise a preparação antes de iniciar o confronto de hoje.':next?`Próximo jogo no dia ${next.day}. Avance pelo Calendário quando estiver pronto.`:full?'Consulte o Calendário para iniciar o circuito.':'Escolha os titulares em Equipe.';
 const base=process.env.NEXT_PUBLIC_BASE_PATH??'';
 const stageArt=map==='cume'?'tactical-stage.webp':'arena-dock.webp';
 return <section className="arena-home" aria-label="Menu principal e painel da organização">
  <div className="arena-heading"><h1>Central de comando</h1><p>{w.draft.org}<span>{c?`DIA ${c.day} / 28`:'SUA PRÓXIMA CONQUISTA COMEÇA AQUI'}</span></p></div>
  <div className="arena-grid">
   <nav className="arena-areas" aria-label="Categorias do menu principal"><span className="arena-section-label">NEXUS / ÁREAS DE GESTÃO</span>{MENU_GROUPS.map((group,i)=><button type="button" key={group.id} className={`arena-area ${i===0?'arena-area-leading':''}`} onClick={()=>onCategory(i)} disabled={busy}><span className="arena-area-icon"><UiIcon name={group.icon}/></span><span><strong>{group.name}</strong><small>{['Resumo e calendário','Elenco, treino e agentes','Circuito e partidas','Análise, finanças e arquivos'][i]}</small></span><UiIcon name="arrow"/></button>)}<div className="arena-signature" aria-hidden="true"><span>CONNECT.</span><span>DOMINATE.</span><span>ASCEND.</span><i/></div><button type="button" className="arena-nav-calendar" disabled={busy} onClick={()=>onOpen(8)}><UiIcon name="calendar"/><span>Abrir calendário</span><UiIcon name="arrow"/></button></nav>
   <div className="arena-center">
    <section className="arena-panel arena-stage" aria-label="Próximo passo da carreira"><img className="arena-stage-bg" src={`${base}/brand/${stageArt}`} width={1672} height={941} alt="" aria-hidden="true" fetchPriority="high"/><div className="arena-stage-content"><Title>{active?'Partida em andamento':processing?'Fechamento da rodada':complete?'Ciclo encerrado':next?'Próximo jogo':'Assuma o comando'}</Title>{active||(!processing&&!complete&&next)?<><div className="arena-versus"><strong>{w.draft.tag}</strong><span>{active?`${s.state.score.A} : ${s.state.score.B}`:'×'}</span><strong>{enemy?.tag??'TESTE'}</strong></div><p className="arena-map"><UiIcon name="tactics"/>{map?MAP_NAMES[map]:''}<span>{active?[s.metadata?.careerDay && `Dia ${s.metadata.careerDay}`,enemy?.name,`Round ${s.state.rounds+1}`].filter(Boolean).join(' · '):`Dia ${next!.day} · ${enemy?.name??''}`}</span></p></>:<div className="arena-intro"><h2>{processing?'Conclua a rodada.':complete?'Seu ciclo está registrado.':'Construa sua organização.'}</h2><p>{processing?'Seu resultado está preservado. Processe os demais jogos.':complete?'Confira a classificação, os resultados e suas finanças.':'Escolha cinco titulares. Prepare sua estratégia. Assuma o próximo desafio.'}</p></div>}<button type="button" className="arena-button arena-gold arena-next" disabled={busy} onClick={()=>onOpen(primary.tab)}><span aria-hidden="true">»</span>{primary.label}<UiIcon name="arrow"/></button></div></section>
    <div className="arena-middle"><section className="arena-panel arena-routine" style={{backgroundImage:`linear-gradient(135deg,#0087c808,#0b0b0da8),url('${base}/brand/tactical-stage.webp')`}}><Title icon="training">Rotina da equipe</Title><div className="arena-routine-body"><UiIcon name="training"/><div><h3>{trainingStatus}</h3>{trainedDays!==undefined&&<p>{trainedDays} {trainedDays===1?'dia de treino concluído':'dias de treino concluídos'} no ciclo</p>}<p id="arena-training-help">{help}</p></div></div><button type="button" className="arena-button arena-gold" disabled={trainBlocked} aria-describedby="arena-training-help" onClick={()=>onOpen(5)}><UiIcon name="training"/>{c?'Treinar hoje':'Abrir treinamento'}<UiIcon name="arrow"/></button></section><RecentMatches workspace={w} busy={busy} onReport={onReport}/></div>
    <div className="arena-bottom"><section className="arena-panel arena-team"><Title icon="players">Estado da equipe</Title><div className="arena-team-body"><div className="arena-rating"><small>GERAL</small><strong>{teamOverall===null?'—':decimal(teamOverall)}</strong></div><div className="arena-team-info"><strong>{selected.length} / 5 titulares</strong><button type="button" className="arena-link" disabled={busy} onClick={()=>onOpen(1)}>Gerenciar elenco <UiIcon name="arrow"/></button></div></div></section><FinanceSummary workspace={w} busy={busy} onOpen={onOpen}/></div>
   </div>
  </div>
 </section>;
}
