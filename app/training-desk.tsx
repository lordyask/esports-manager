'use client';
import {useEffect,useRef,useState} from 'react';
import {previewRound,type RoundRecord} from '../lib/game';
import {startGuide,playGuideRound,nextGuideRound,firstContact,roundFact,feintFeedback,type Guide} from '../lib/guided-training';
import {areas,defensePlacements} from '../lib/plan-preview';
import {ATTACKS,DEFENSES} from '../src/strategies';
import type {Plan} from '../src/economy';
import type {TeamPlan} from '../src/tactical-types';
import {PlanPreviewDialog} from './plan-preview-dialog';
import {PreparationPlans} from './preparation-plans';
import './training-desk.css';

const buys={eco:'Eco',semi:'Semi Eco',full:'Forte'};
const weapons={basic:'Básica',intermediate:'Intermediária',main:'Principal',precision:'Precisão'};
const format=(n:number)=>n.toLocaleString('pt-BR')+' cr.';
const questions=[
 ['Como dou uma ordem?','Na Preparação, abra Configurar ataque ou Configurar defesa. Escolha o plano e a instrução. No ataque, selecione A ou B. Ver prévia na Doca V2 mostra os destinos.'],
 ['Quando vale fazer Eco?','Use Eco para reservar créditos para outra rodada. Equipamento preservado continua disponível. Eco pode comprar proteção e utilitários dentro do orçamento. Confira o gasto previsto.'],
 ['Como comparo Semi Eco e Forte?','Semi Eco procura arma intermediária, até 25 de proteção e duas cargas. Forte procura arma principal ou de precisão, até 50 de proteção e três cargas. O custo depende do equipamento que o atleta já tem.'],
 ['Por que a finta para B começa em A?','O plano pressiona o lado oposto. A partir de 18 segundos de ação, se um atacante vivo tiver alcançado o Corredor A ou o ponto A, o time pode receber a ordem de girar para B.'],
 ['Como reforço um ponto?','Em Configurar defesa, altere a posição de um atleta e consulte a planta. Todos nascem na base. Restaurar distribuição padrão devolve os destinos da estratégia escolhida.'],
 ['Onde vejo o que aconteceu no round?','Depois de jogar, consulte o retorno da rodada. Na partida oficial, abra o relatório para conferir os acontecimentos registrados. Uma ordem de rotação e uma chegada são eventos distintos.']
];
function Manual(){
 const [example,setExample]=useState(false);
 return <div className="guide-manual">{questions.map(([q,a],index)=><details key={q} onToggle={index===3?e=>setExample(e.currentTarget.open):undefined}><summary>{q}</summary><p>{a}</p>
 {index===3&&example&&<FintaExample/>}</details>)}</div>;
}
function FintaExample(){
 const [g]=useState(startGuide);
 return <PlanPreviewDialog side="attack" plan={{...g.plan,attack:'feint',site:'B'}} players={guidePlayers(g)} instruction="Sem complemento" order=""/>;
}
function guidePlayers(g:Guide){
 return g.session.profiles.filter(p=>p.team==='A').map(p=>({id:p.id,name:g.session.names[p.id],agent:p.agent}));
}
const directions=[
 'Escolha o ponto da Execução rápida e confira na planta para onde o time vai.',
 'Consulte os créditos e escolha Eco para poupar com o mesmo plano ofensivo.',
 'Escolha a finta para B e consulte as duas fases na prévia.',
 'Em Contenção, transfira um atleta do Armazém A para B. Confira a planta antes de manter ou restaurar.',
 'Compare o gasto previsto e escolha o pacote que deseja levar para este round.',
 'Defina as suas ordens de defesa, ajuste as posições e escolha a compra.'
];
function spend(purchases:RoundRecord['purchases']['A']){return purchases.reduce((s,p)=>s+p.cost,0);}
function Feedback({g,before}:{g:Guide;before:number}){
 const r=g.session.records.at(-1)!;
 const spent=spend(r.purchases.A),plan=r.command.plans.A;
 const players=guidePlayers(g);
 const assigned=defensePlacements(plan,players);
 return <section className="guide-feedback"><h3>{r.result.winner==='A'?'Vitória':'Derrota'} no round {g.round}</h3>
 <p>{g.round===3?feintFeedback(r.result.events):g.round<=2?'Ponto '+plan.site+' · '+roundFact(r,g.session.names):DEFENSES[plan.defense].name+' · '+(firstContact(r)??'Primeiro contato sem setor documentado.')}</p>
 {g.round===4&&<ul>{players.map(p=><li key={p.id}>{p.name} · {areas[assigned[p.id]]}</li>)}</ul>}
 {[2,5,6].includes(g.round)&&<><p><strong>{buys[r.command.buys as Plan]} · gasto efetivo de {format(spent)}</strong></p>
 <p>Dos {format(before)} disponíveis, sobraram {format(before-spent)} antes da recompensa do round.</p>
 <ul>{r.equipment.A.map(p=><li key={p.id}><b>{g.session.names[p.id]}</b> · {weapons[p.weapon]} · proteção {p.shield} · {p.charges.filter(Boolean).length} cargas</li>)}</ul></>}
 </section>;
}
function Lesson({exit,returnHint}:{exit:()=>void;returnHint:string}){
 const [g,setGuide]=useState(startGuide);
 const [buy,setBuy]=useState<Plan|null>('eco');
 const [selectedFeint,setSelectedFeint]=useState(false);
 const [before,setBefore]=useState(0);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus();},[g.round,g.played]);
 const side=g.round<4?'attack':'defense';
 const players=guidePlayers(g);
 const placements=defensePlacements(g.plan,players);
 const setPlan=(plan:TeamPlan)=>setGuide({...g,plan});
 const advance=()=>{const next=nextGuideRound(g);setGuide(next);setBuy(next.round===2||next.round===5?null:'eco');};
 const balance=g.session.state.teams.A.reduce((sum,a)=>sum+a.credits,0);
 const preview=(p:Plan)=>format(spend(previewRound(g.session,p).purchases.A));
 const complete=g.round===6&&g.played;
 return <><span className="eyebrow">Treino guiado · Doca V2 · {side==='attack'?'Ataque':'Defesa'}</span>
 <h2 ref={heading} tabIndex={-1}>{complete?'Treino concluído':'Round '+g.round+' de 6'}</h2>
 {g.round===4&&!g.played&&<p className="notice">Agora você assume a defesa. No circuito, as equipes trocam de lado a cada seis rounds.</p>}
 {g.played?<><Feedback g={g} before={before}/>{complete?<><p>{returnHint}</p><button className="primary" onClick={exit}>Voltar à Central</button></>:<button className="primary" onClick={advance}>Próximo round</button>}</>:<>
 <p>{directions[g.round-1]}</p>
 {g.round===1&&<label className="field">Ponto de ataque<select value={g.plan.site} onChange={e=>setPlan({...g.plan,site:e.target.value as 'A'|'B'})}><option>A</option><option>B</option></select></label>}
 {g.round===3&&<button aria-pressed={selectedFeint} className="secondary" onClick={()=>{setPlan({...g.plan,attack:'feint',site:'B'});setSelectedFeint(true);}}>{ATTACKS.feint.name} · Ponto B</button>}
 {g.round===4&&<><label className="field">Transferir do Armazém A para B<select value={Object.keys(g.plan.defenseAssignments??{})[0]??''} onChange={e=>setPlan({...g.plan,defenseAssignments:e.target.value?{[e.target.value]:'B'}:{}})}><option value="">Manter Contenção padrão</option>{players.filter(p=>defensePlacements({...g.plan,defenseAssignments:undefined},players)[p.id]==='A').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
 <p>{players.map(p=>p.name+' · '+areas[placements[p.id]]).join(' / ')}</p><button className="secondary" onClick={()=>setPlan({...g.plan,defenseAssignments:{}})}>Restaurar distribuição padrão</button></>}
 {(g.round===1||g.round===4||g.round===3&&selectedFeint)&&<PlanPreviewDialog plan={g.plan} side={side} players={players} instruction="Sem complemento" order=""/>}
 {g.round===6&&<PreparationPlans fixedSide="defense" plan={g.plan} players={players} disabled={false} onChange={setPlan}/>}
 {[2,5,6].includes(g.round)&&<fieldset><legend>Compra do time</legend><p>Disponível · {format(balance)}{g.round===5&&' · Crédito didático incluído neste round: '+format(g.grant)}</p>
 {(g.round===2?['eco'] as const:g.round===5?['semi','full'] as const:['eco','semi','full'] as const).map(p=><label key={p}><input type="radio" name="guide-buy" checked={buy===p} onChange={()=>setBuy(p)}/> {buys[p]} · gasto previsto {preview(p)}</label>)}</fieldset>}
 <button className="primary" disabled={!buy||(g.round===3&&!selectedFeint)} onClick={()=>{if(buy){setBefore(balance);setGuide(playGuideRound(g,g.plan,buy));}}}>Jogar round {g.round}</button>
 </>}
 <details className="guide-help"><summary>Manual do Treinador</summary><Manual/></details>
 {!complete&&<button className="secondary" onClick={exit}>Sair do treino e voltar à Central</button>}
 </>;
}
export function TrainingDesk({offer,dismissOffer,disabled,returnHint}:{offer:boolean;dismissOffer:()=>void;disabled:boolean;returnHint:string}){
 const [section,setSection]=useState<'manual'|'lesson'|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const manual=useRef<HTMLButtonElement>(null);
 function enter(next:'manual'|'lesson'){setSection(next);if(!dialog.current?.open)dialog.current?.showModal();if(offer)dismissOffer();}
 function exit(){dialog.current?.close();setSection(null);manual.current?.focus();}
 return <>{offer&&<section className="panel guide-offer"><span className="eyebrow">Antes da estreia · Doca V2</span><h2>Treino guiado</h2><p>Experimente seis rounds com elenco e créditos de treino. Ao repetir pelo Manual, você começa no round 1.</p><div className="button-row"><button className="primary" disabled={disabled} onClick={()=>enter('lesson')}>Jogar treino guiado</button><button className="secondary" disabled={disabled} onClick={()=>{dismissOffer();manual.current?.focus();}}>Seguir para o circuito</button></div></section>}
 <button className="secondary guide-access" ref={manual} disabled={disabled} onClick={()=>enter('manual')}>Manual do Treinador</button>
 <dialog className="guide-dialog" aria-label="Centro de treino" ref={dialog} onCancel={e=>{if(e.target===e.currentTarget){e.preventDefault();exit();}}}>
 {section==='manual'&&<><h2>Manual do Treinador</h2><Manual/><p>O treino usa elenco e créditos próprios. Cada tentativa começa no round 1.</p><div className="button-row"><button autoFocus className="primary" onClick={()=>enter('lesson')}>Jogar treino guiado</button><button className="secondary" onClick={exit}>Voltar à Central</button></div></>}
 {section==='lesson'&&<Lesson exit={exit} returnHint={returnHint}/>}</dialog></>;
}
