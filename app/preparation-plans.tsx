'use client';
import {AGENTS, type Agent} from '../src/abilities';
import {useEffect,useRef,useState} from 'react';
import {ATTACKS, DEFENSES, ATTACK_INSTRUCTIONS, DEFENSE_INSTRUCTIONS, validateStrategy} from '../src/strategies';
import type {TeamPlan} from '../src/tactical-types';
import './preparation.css';

const areas = {A:'Armazém A', B:'Atracadouro B', mid:'Inspeção', gallery:'Galeria de Serviço'} as const;
type Area = keyof typeof areas;
type Side = 'attack' | 'defense';
const positions = Object.keys(areas) as Area[];
// Starting destinations in agent slot order, as in decideDocaV2.
const defaults:Record<TeamPlan['defense'],Area[]> = {
 balanced:['A','B','A','B','mid'], reading:['A','B','A','B','mid'],
 aggressive:['A','B','mid','mid','mid'], retake:['A','B','gallery','gallery','gallery']
};
const notes = {
 fast:['Avance pelo caminho disponível até o ponto escolhido.', 'O ponto já é o destino ao sair da base. Um inimigo visível na posição atual ou no próximo trecho pode interromper o avanço.'],
 control:['Ocupe o meio para ler a defesa antes de escolher a entrada.', 'Nos primeiros 15 s, quem está no eixo central busca a Inspeção. A partir de 10 s, com informação válida e presença desigual nos pontos, a Leitura do IGL influencia a chance de chamar o ponto menos ocupado.'],
 split:['Envie um grupo pela Ligação e o outro pelo Corredor do mesmo ponto.', 'Antes de 35 s, as vagas alternam entre Ligação e Corredor. Quem chega ao acesso aguarda alguém vivo do outro grupo em um dos acessos ou no ponto.'],
 feint:['Pressione o lado oposto antes de girar para o ponto escolhido.', 'A rotação é liberada a partir de 18 s de ação, depois que um atacante vivo alcançar o corredor ou o ponto da finta.'],
 balanced:['Ocupe os pontos e mantenha um atleta na Inspeção pelo padrão do plano.', 'A distribuição inicial pode ser ajustada. Informações sobre mais inimigos em uma das rotas podem mudar o destino.'],
 aggressive:['Dispute a Inspeção com três atletas na distribuição padrão.', 'A pressão parte da base. A equipe pode mudar de destino quando os contatos conhecidos indicam mais adversários em uma das rotas.'],
 reading:['Segure as posições e aguarde evidência para deslocar a defesa.', 'Com mais contatos associados a uma rota, a rotação exige ao menos dois contatos conhecidos ou 30 s de ação.'],
 retake:['Deixe uma reserva na Galeria para reagir ao ponto pressionado.', 'Por padrão três atletas recebem a Galeria. Após o plantio os defensores buscam o ponto confirmado, respeitando passagens e ações disponíveis.']
} satisfies Record<TeamPlan['attack'] | TeamPlan['defense'], [string,string]>;
const attackOrders = {none:'', trade:'Até 15 s, um atacante isolado pode aguardar companhia antes de avançar.', utility:'A saída da base pode esperar até 1,5 s. Usar uma habilidade depende de recursos e oportunidade.', preserve:'Antes do plantio, com menos de 35 de vida e visão pessoal de um adversário, o atleta tenta recuar um trecho em direção à base.'};
const defenseOrders = {none:'', trade:'A ordem é registrada. A política atual da Doca V2 não define um deslocamento defensivo específico para trades.', cautious:'Para girar ao lado com maior presença conhecida, aguarde dois contatos ou 30 s de ação.', resources:'Antes do plantio, a seleção inicial de habilidades reserva os slots superiores para a retomada.'};
export function PreparationPlans({plan,players,disabled,onChange}:{
 plan:TeamPlan;players:{id:string;name:string;agent:Agent}[];disabled:boolean;onChange:(plan:TeamPlan)=>void
}){
 const [side,setSide]=useState<Side|null>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  if(side){
   heading.current?.focus({preventScroll:true});
   heading.current?.scrollIntoView({block:'nearest'});
  }
 },[side]);
 const attack=side==='attack', catalog=attack?ATTACKS:DEFENSES;
 const chosen=attack?plan.attack:plan.defense;
 const strategy=attack?ATTACKS[plan.attack]:DEFENSES[plan.defense];
 const order=attack?attackOrders[plan.attackInstruction??'none']:defenseOrders[plan.defenseInstruction??'none'];
 const field=attack?'attackInstruction':'defenseInstruction';
 const instructions=attack?ATTACK_INSTRUCTIONS:DEFENSE_INSTRUCTIONS;
 const slotOrder=[...players].sort((a,b)=>AGENTS.indexOf(a.agent)-AGENTS.indexOf(b.agent));
 const assigned=(i:number)=>plan.defenseAssignments?.[players[i].id]??defaults[plan.defense][slotOrder.indexOf(players[i])];
 const count=(area:Area)=>players.filter((_,i)=>assigned(i)===area).length;
 function selectStrategy(value:string){
  const next={...plan,[attack?'attack':'defense']:value};
  try{validateStrategy(next);}catch{next[field]='none';}onChange(next);
 }
 function move(id:string,area:string){
  const defenseAssignments={...plan.defenseAssignments};
  if(area==='auto') delete defenseAssignments[id]; else defenseAssignments[id]=area as Area;
  onChange({...plan,defenseAssignments});
  requestAnimationFrame(()=>document.getElementById('placement-'+id)?.focus());
 }
 return <section className="prep-plans" aria-label="Planos da equipe">
 <div className="prep-summaries">{(['attack','defense'] as const).map(key=>{
  const offensive=key==='attack', label=offensive?'ataque':'defesa';
  return <section className="panel" key={key}><span className="eyebrow">{label}</span>
  <h2>{offensive?ATTACKS[plan.attack].name:DEFENSES[plan.defense].name}</h2>
  <p>{offensive?ATTACK_INSTRUCTIONS[plan.attackInstruction??'none']:DEFENSE_INSTRUCTIONS[plan.defenseInstruction??'none']}</p>
  <p className="small">{offensive?'Ponto '+plan.site:positions.map(a=>areas[a]+' · '+count(a)).join(' / ')}</p>
  <button className="secondary" aria-expanded={side===key} aria-controls="prep-editor" onClick={()=>setSide(side===key?null:key)}>Configurar {label}</button></section>;
 })}</div>
 {side&&<section className="panel" id="prep-editor"><h2 tabIndex={-1} ref={heading}>Estratégias de {attack?'ataque':'defesa'}</h2>
 <div className="prep-catalog">{Object.entries(catalog).map(([key,entry])=><button className="prep-option" key={key} aria-pressed={chosen===key} disabled={disabled} onClick={()=>selectStrategy(key)}><strong>{entry.name}</strong><span>{notes[key as keyof typeof notes][0]}</span></button>)}</div>
 <div className="prep-reading"><strong>{strategy.name}</strong><p>{strategy.strong} <b>Risco</b> · {strategy.weak}</p>
 {chosen==='control'&&<p>A Leitura do IGL influencia a revisão do ponto com base nos contatos conhecidos.</p>}
 <details key={chosen}><summary>Detalhes técnicos</summary><p>{notes[chosen][1]}</p>{chosen!=='control'&&<p>A escolha da rota depende das ordens e da situação observada. O motor não atribui um peso de atributo específico a essa rota.</p>}</details></div>
 <div className="prep-fields"><label className="field"><span>Instrução complementar</span><select value={plan[field]??'none'} disabled={disabled} onChange={e=>onChange({...plan,[field]:e.target.value})}>{Object.entries(instructions).map(([v,name])=>{
 let blocked=false;try{validateStrategy({...plan,[field]:v});}catch{blocked=true;}
 return <option key={v} disabled={blocked} value={v}>{name}</option>;
 })}</select></label>
 {attack&&<label className="field"><span>Ponto de ataque</span><select disabled={disabled} value={plan.site} onChange={e=>onChange({...plan,site:e.target.value as 'A'|'B'})}><option>A</option><option>B</option></select></label>}</div>
 {order&&<p className="small">{order}</p>}
 {!attack&&<><h3>Distribuição defensiva inicial</h3><div className="prep-distribution">{positions.map(area=><section key={area}><h4>{areas[area]} · {count(area)} {count(area)===1?'atleta':'atletas'}</h4>
 {players.map((p,i)=>assigned(i)===area&&<label className="field" key={p.id}><span>{p.name}</span><select id={'placement-'+p.id} aria-label={'Posição defensiva de '+p.name} disabled={disabled} value={plan.defenseAssignments?.[p.id]??'auto'} onChange={e=>move(p.id,e.target.value)}><option value="auto">Padrão do plano</option>{positions.map(a=><option key={a} value={a}>{areas[a]}</option>)}</select></label>)}</section>)}</div>
 <button className="secondary" disabled={disabled} onClick={()=>{const next={...plan};delete next.defenseAssignments;onChange(next);}}>Restaurar distribuição padrão</button></>}
 </section>}</section>;
}
