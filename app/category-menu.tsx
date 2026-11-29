'use client';
import type {Workspace} from '../lib/game';
import {currentFixture,dayClosed,nextFixture} from '../lib/career-state';
import {pendingNpc} from '../lib/circuit-state';
import {opponentFor} from '../lib/opponents';
import {analysts} from '../lib/staff';
import {UiIcon} from './ui-icons';

// Array positions are the existing navigation tab IDs.
const DESTINATIONS = [
 {name:'Visão geral',icon:'home',description:'Resumo da organização e do próximo compromisso.',action:'Ver resumo'},
 {name:'Elenco',icon:'players',description:'Titulares, funções e atributos individuais.',action:'Consultar elenco'},
 {name:'Preparação',icon:'tactics',description:'Composição, adversário e planos de ataque e defesa.',action:'Abrir preparação'},
 {name:'Partida',icon:'match',description:'Placar, compras e decisões de cada round.',action:'Abrir confronto'},
 {name:'Relatório',icon:'report',description:'Eventos e desempenho do confronto.',action:'Ler relatório'},
 {name:'Treinamento',icon:'training',description:'Sessão coletiva ou individual para desenvolver os titulares.',action:'Ver treino'},
 {name:'Agentes',icon:'agents',description:'Habilidades e familiaridade dos atletas com cada agente.',action:'Consultar agentes'},
 {name:'Histórico',icon:'history',description:'Partidas salvas e opções de importação e exportação.',action:'Abrir histórico'},
 {name:'Calendário',icon:'calendar',description:'Agenda, treinos e avanço dos dias da carreira.',action:'Ver calendário'},
 {name:'Circuito',icon:'report',description:'Agenda das equipes, resultados e classificação.',action:'Consultar circuito'},
 {name:'Finanças',icon:'finance',description:'Caixa, contratos e lançamentos da organização.',action:'Ver finanças'},
 {name:'Acervo',icon:'history',description:'Carreiras anteriores preservadas para consulta.',action:'Consultar acervo'},
 {name:'Staff',icon:'players',description:'Analistas de desempenho, negociação e relatórios.',action:'Consultar staff'},
];
export const MENU_LABELS = DESTINATIONS.map(item => item.name);
export const MENU_GROUPS=[
 {id:'central',name:'Central de comando',icon:'home',summary:'Visão geral e Calendário',tabs:[0,8]},
 {id:'team',name:'Equipe',icon:'players',summary:'Elenco, Treinamento e Agentes',tabs:[1,5,6,12]},
 {id:'competition',name:'Competição',icon:'match',summary:'Circuito, Preparação e Partida',tabs:[9,2,3]},
 {id:'records',name:'Resultados e gestão',icon:'report',summary:'Relatório, Histórico, Finanças, Acervo e Staff',tabs:[4,7,10,11,12]},
];
export type MenuGroup=typeof MENU_GROUPS[number];
export const groupForTab=(tab:number)=>MENU_GROUPS.find(group=>group.tabs.includes(tab))??MENU_GROUPS[0];

type Access={disabled:boolean;unavailable:(tab:number)=>string|undefined;onOpenTab:(tab:number)=>void};
type NextStep = {tab:number; detail:string};

function nextStep(group:MenuGroup, workspace:Workspace):NextStep | undefined {
 const {career,session,draft} = workspace;
 const fixture = career && nextFixture(career);
 switch (group.id) {
  case 'competition':
   if (session && session.state.phase !== 'finished') {
    return {tab:3, detail:`Partida em andamento. Prepare o round ${session.state.rounds + 1}.`};
   }
   if (career && pendingNpc(career)) return {tab:9, detail:'Seu resultado está salvo. Conclua os outros jogos desta rodada.'};
   if (career?.circuit?.closed) return {tab:9, detail:'Circuito encerrado. Consulte a classificação final.'};
   if (career && currentFixture(career) && !session) return {tab:2, detail:'Dia de jogo. Revise a composição e o plano antes do confronto.'};
   if (career?.circuit && fixture) return {tab:9, detail:`Seu próximo confronto é contra ${opponentFor(fixture.opponentId).name}, no dia ${fixture.day}.`};
   if (!career && !session && draft.selected.length === 5) return {tab:2, detail:'Os cinco titulares estão definidos. Revise agentes, funções e estratégia.'};
   return;
  case 'records':
   if (session?.records.length || (!session && (workspace.previous || workspace.legacyReport))) {
    return {tab:4, detail:'Há rounds registrados. Consulte os eventos e o desempenho do confronto.'};
   }
   if (workspace.history?.length) return {tab:7, detail:'Há partidas salvas para consultar ou exportar.'};
   if (career?.circuit) return {tab:10, detail:'Consulte o saldo do clube e os compromissos do circuito.'};
   if (workspace.archives?.length) return {tab:11, detail:'Há registros de carreiras anteriores disponíveis.'};
   return;
  case 'central':
   if (career?.agendaCompleted) return {tab:8, detail:'Agenda concluída. Consulte os confrontos e os treinos deste ciclo.'};
   if (career) return {tab:8, detail:`Dia ${career.day} de 28. Consulte a agenda da organização.`};
   return;
  case 'team':
   if (draft.selected.length < 5) return {tab:1, detail:`Elenco com ${draft.selected.length} de 5 titulares. Complete a escalação.`};
   if (!session && !workspace.development?.used && !career?.agendaCompleted && !(career && dayClosed(career))) {
    return {tab:5, detail:'Há uma sessão de treino disponível para o elenco.'};
   }
   return {tab:1, detail:'Os cinco titulares estão definidos. Consulte seus perfis e atributos.'};
 }
}

export function CategoryMenu({group,workspace,onOpenTab,disabled,unavailable}:{group:MenuGroup;workspace:Workspace}&Access) {
 const next = nextStep(group, workspace);
 const tabs = next ? [next.tab, ...group.tabs.filter(tab => tab !== next.tab)] : group.tabs;
 return <section className="category-menu" aria-label={`Menus de ${group.name}`}>
  <header className="category-heading"><h1>{group.name}</h1></header>
  <div className="category-grid">
   {tabs.map(tab => {
    let item = DESTINATIONS[tab];
    if(tab===12){
     const c=workspace.career,hire=c?.circuit?.staff?.hire;
     if(hire)item={...item,description:analysts[hire.id].name+' · Vínculo até o fim do primeiro circuito.',action:'Ver relatórios'};
     else if(c?.circuit?.closed)item={...item,description:'Primeiro circuito encerrado sem contratação.'};
     else if(c?.fixtures[0]?.result)item={...item,description:'Uma vaga para acompanhar o primeiro circuito.',action:'Comparar analistas'};
     else item={...item,description:'A vaga de Analista de Desempenho abre após sua primeira partida oficial.'};
    }
    const reason = unavailable(tab);
    const recommended = tab === next?.tab && !reason;
    return <button key={tab} type="button" className={`category-card${recommended ? ' recommended' : ''}`}
     disabled={disabled || !!reason} onClick={() => onOpenTab(tab)}>
     <span className="category-card-title"><strong>{item.name}</strong><UiIcon name={item.icon}/></span>
     {recommended && <span className="category-step">Próximo passo</span>}
     <span className="category-card-description">{recommended ? next.detail : item.description}</span>
     <span className={reason ? 'category-card-reason' : 'category-card-open'}>
      {reason ?? item.action}{!reason && <UiIcon name="arrow"/>}
     </span>
    </button>;
   })}
  </div>
 </section>;
}

export function CategoryTabs({group,tab,onOpenTab,disabled,unavailable}:{group:MenuGroup;tab:number}&Access){
 return <nav className="category-tabs" aria-label={`Menus de ${group.name}`}>
  {group.tabs.map(index=><button type="button" key={index} className={tab===index?'active':''} aria-current={tab===index?'page':undefined} disabled={disabled||!!unavailable(index)} onClick={()=>onOpenTab(index)} title={unavailable(index)}><UiIcon name={DESTINATIONS[index].icon}/>{MENU_LABELS[index]}</button>)}
 </nav>;
}
