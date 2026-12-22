'use client';
import {useState} from 'react';
import type {ReactNode} from 'react';
import {ATTRIBUTES,familiarAgents} from '../../lib/b3/athletes';
import type {Athlete} from '../../lib/b3/athletes';
import {MODES,REGISTERABLE,planProblem} from '../../lib/b3/training';
import type {ModeId,Plan} from '../../lib/b3/training';
import {AGENT_XP,ENERGY_MAX,MATCH_MAP,NIGHT,REST,SESSION_ENERGY,TIRED_BELOW,UNIT,atCeiling,baseXp,energyOf,masteryOf,pointCost,pointsWon,vital} from '../../lib/b3/condition';
import type {Condition} from '../../lib/b3/condition';
import type {Choice} from '../../lib/b3/day';
import {agentCost} from '../../lib/development';
import {dm} from '../../lib/b3/calendar';

/** Hub de Treinamento (Umbra 03.x). INC-08B: energia, descanso, atributos, agentes e histórico são reais. Ranked, Scrim e Amistoso ainda não têm efeito. */
export default function Training({ath,base,rivals,condition,day,restBlock,trainBlock,onRest,onTrain,busy,ranked}:{ath:Athlete[];base:Athlete[];rivals:string[];condition:Condition;day:number;restBlock:string|null;trainBlock:string|null;onRest:()=>void;onTrain:(c:Choice)=>void;busy:boolean;ranked:(back:()=>void)=>ReactNode}){
 const [study,setStudy]=useState<Record<string,string>>({});
 const [mode,setMode]=useState<ModeId|null>(null);
 const [plans,setPlans]=useState<Plan[]>([]);
 const [picked,setPicked]=useState<string[]>([]);
 const [target,setTarget]=useState<string>('');
 const [msg,setMsg]=useState('');
 const open=(m:ModeId|null)=>{setMode(m);setPicked([]);setTarget('');setMsg('');};
 const m=MODES.find(x=>x.id===mode);
  const plan:Plan|null=mode?{mode,athletes:picked,target:target||undefined}:null;
 const problem=plan?planProblem(plan):null,canRegister=!!plan&&!problem;
 const nick=(id:string)=>ath.find(a=>a.id===id)?.nick??id;
 const register=()=>{if(!plan||planProblem(plan))return;setPlans(p=>[...p,plan]);setMsg('Plano registrado nesta sessão. Ainda não há efeito sobre os atletas.');setTarget('');};
 const radio=(label:string,on:boolean,set:()=>void,key:string)=><button key={key} role="radio" aria-checked={on} className={`u-opt${on?' on':''}`} onClick={set}>{label}</button>;

 const resting=condition.lock?.day===day&&condition.lock.kind==='rest',trained=condition.lock?.day===day&&condition.lock.kind!=='rest';
 const playedRanked=condition.lock?.day===day&&condition.lock.kind==='ranked';
 const energy=Math.round(ath.reduce((n,a)=>n+energyOf(condition,a.id),0)/(ath.length||1));
 const restAction=<><button className="u-btn u-primary" disabled={!!restBlock||busy} aria-disabled={!!restBlock||busy} onClick={onRest}>{resting?'Descanso marcado ✓':'Descansar hoje'}</button>
  <p className="u-sub" role="status" style={{margin:0}}>{resting?`Ao avançar o dia, cada titular recupera ${REST} de energia.`:restBlock??`Sem descanso, a noite devolve ${NIGHT}. Com descanso, ${REST}.`}</p></>;

 const Ico=(d:string)=><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>;
 const ICONS:Record<string,string>={scrim:'M4 4l16 16M20 4L4 20M4 4h4M4 4v4M20 4h-4M20 4v4',amistoso:'M3 17l5-10 4 7 3-5 6 8',agentes:'M12 3l8 9-8 9-8-9z',atributos:'M5 19L19 5M10 5h9v9',descanso:'M20 14a8 8 0 1 1-10-10 6 6 0 0 0 10 10z'};
 const STATE:Record<ModeId,string>={ranked:'Jogar',scrim:'Depende das partidas',amistoso:'Depende das partidas',agentes:'Treinar',atributos:'Treinar',descanso:'Descansar'};
 if(!m)return <section className="u-glass u-tr" aria-labelledby="u-trh">
  <div className="u-rowb"><h1 id="u-trh" className="u-h1">Centro de treinamento</h1><span className="u-soon">Scrim e Amistoso em desenvolvimento</span></div>
  <div className="u-tr-top">
   <div className="u-ranked"><div className="u-ranked-art" aria-hidden="true"><svg width="120" height="120" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="3"><path d="M60 8l52 52-52 52L8 60z"/><path d="M60 34l26 26-26 26-26-26z" fill="currentColor" opacity=".55"/></svg></div>
    <div className="u-ranked-b"><div><h2 className="u-hero-h">Ranked</h2><p className="u-sub">Ascensão Nexus · ambiente competitivo ranqueado.</p></div><button className="u-btn u-primary" onClick={()=>open('ranked')}>Acessar lobby →</button></div></div>
   <div className="u-cond"><small>Condição da equipe</small>
    <div className="row"><span>Energia média</span><b>{energy} / {ENERGY_MAX}</b></div>
    <p className="u-sub" style={{margin:0}}>Cada mapa oficial gasta {MATCH_MAP} de energia. Abaixo de {TIRED_BELOW}, o rendimento na partida cai.</p>
    {restAction}</div>
  </div>
  <h2 className="u-h">Energia e evolução dos titulares</h2>
  <ul className="u-vitals">{ath.map(a=><Vitals key={a.id} a={a} condition={condition}/>)}</ul>
  <ul className="u-modegrid" aria-label="Modalidades">{(['scrim','amistoso','agentes','atributos'] as ModeId[]).map(id=>{const x=MODES.find(y=>y.id===id)!;const on=REGISTERABLE.includes(id);return <li key={id}><button onClick={()=>open(id)} aria-label={`Abrir ${x.label}`}><span className="u-mode-i">{Ico(ICONS[id])}</span><b>{id==='scrim'?'Scrim':id==='amistoso'?'Amistoso':id==='agentes'?'Agentes':'Atributos'}</b><small>{x.lead}</small><em className={on?'':'off'}>{STATE[id]} →</em></button></li>;})}</ul>
  <h2 className="u-h">Histórico de atividades</h2>
  {condition.history.length?<ul className="u-events">{condition.history.slice().reverse().slice(0,10).map(e=><li key={e.day}><b>{dm(e.day)} · {e.kind==='rest'?'Descanso':e.kind==='agents'?'Agentes':e.kind==='ranked'?'Ranked':`Atributos: ${ATTRIBUTES[e.attribute!]}`}</b><span>{e.kind==='rest'?'Recuperação':e.kind==='ranked'?`${e.delta?`${e.delta>0?'+':''}${e.delta} NP`:'Partidas disputadas'}${e.points?` · +${e.points} no elenco`:''}`:e.points?`+${e.points} ponto${e.points>1?'s':''} no elenco`:'XP acumulado'}</span></li>)}</ul>:<p className="u-sub">Nenhuma atividade registrada ainda.</p>}
 </section>;

 if(m.id==='ranked')return <>{ranked(()=>open(null))}</>;

 if(m.id==='descanso')return <section className="u-glass u-locked" aria-labelledby="u-trm">
  <button className="u-link" onClick={()=>open(null)}>← Centro de treinamento</button>
  <h1 id="u-trm" className="u-h1">Descanso</h1>
  <p className="u-sub">Vale para os cinco titulares e não pode ser desfeito no mesmo dia.</p>
  <ul className="u-vitals">{ath.map(a=><Vitals key={a.id} a={a} condition={condition}/>)}</ul>
  <div className="u-actions u-left">{restAction}</div>
 </section>;

 const run=(choice:Choice,label='Treinar hoje')=><><button className="u-btn u-primary" disabled={!!trainBlock||busy} aria-disabled={!!trainBlock||busy} onClick={()=>onTrain(choice)}>{playedRanked?'Ranked jogada hoje ✓':trained?'Treino de hoje feito ✓':label}</button>
  <p className="u-sub" role="status" style={{margin:0}}>{trained?'Avance o dia para treinar de novo.':trainBlock??`Uma atividade por dia. Cada titular gasta ${SESSION_ENERGY} de energia.`}</p></>;

 if(m.id==='atributos'){
  // Layout aprovado (Umbra 03.05A · Development Center): foco à esquerda, elenco ao centro, resumo e recursos abaixo.
  const i=(ATTRIBUTES as readonly string[]).indexOf(target),has=i>=0;
  const avg=has&&ath.length?(ath.reduce((n,a)=>n+a.attrs[i],0)/ath.length).toFixed(1).replace('.',','):'–';
  return <section className="u-glass u-tr u-atr" aria-labelledby="u-trm">
   <button className="u-link" onClick={()=>open(null)}>← Centro de treinamento</button>
   <h1 id="u-trm" className="u-h1">Treinamento coletivo de atributos</h1>
   <div className="u-attr">
    <div className="u-pane u-focus-pane"><h2 className="u-h">Foco da sessão</h2>
     <div className="u-focus" role="radiogroup" aria-label="Atributo de foco">{ATTRIBUTES.map(x=><button key={x} role="radio" aria-checked={target===x} className={target===x?'on':''} onClick={()=>setTarget(x)}><i aria-hidden="true"/><span><b>{x}</b><small>{FOCUS_LEAD[x]}</small></span></button>)}</div></div>
    <div className="u-pane u-pane-main"><div><h2 className="u-pane-h">{has?`Treinamento de ${target.toLowerCase()}`:'Escolha um foco'}</h2><p className="u-sub">Participação de todo o elenco. Quem tem mais potencial aprende mais rápido.</p></div>
     <ul className="u-aths" aria-label="Atletas">{base.map((b,k)=>{const v=vital(condition,b.id),value=has?ath[k].attrs[i]:0,cost=has?pointCost(value):0,xp=has?Math.floor(v.xp[i]/UNIT):0,gain=baseXp(b.potential),capped=has&&(value>=100||atCeiling(b,ath[k].attrs));
      return <li key={b.id} className="u-ath"><Avatar/><span>{b.nick}</span><b>{has?value:'–'}</b><small>{has?`${target} atual`:b.role}</small>
       {has&&<><div className="u-en" aria-hidden="true"><span style={{width:`${capped?100:Math.min(100,xp/cost*100)}%`}}/></div>
       <small>{capped?'No teto do potencial':`${xp} / ${cost} XP`}</small>{!capped&&<small className="u-gain">+{gain} XP{xp+gain>=cost?' · sobe 1 ponto':''}</small>}</>}
       <small>Energia {v.energy}</small></li>;})}</ul></div>
   </div>
   <div className="u-attr-foot">
    <div className="u-pane"><h2 className="u-h">Resumo de desenvolvimento</h2>
     <div className="u-line"><span>Média atual da equipe</span><b>{avg}</b></div>
     <div className="u-line"><span>Atletas participantes</span><b>{ath.length}/5</b></div>
     <details className="u-evo"><summary>Consultar evolução →</summary><ul className="u-vitals">{ath.map(a=><Vitals key={a.id} a={a} condition={condition}/>)}</ul></details></div>
    <div className="u-pane"><h2 className="u-h">Recursos da sessão</h2>
     <div className="u-line"><span>Custo por titular</span><b>{SESSION_ENERGY} de energia</b></div>
     <div className="u-line"><span>Energia média do elenco</span><b>{energy}%</b></div>
     <div className="u-en" role="meter" aria-label="Energia média do elenco" aria-valuemin={0} aria-valuemax={ENERGY_MAX} aria-valuenow={energy}><span style={{width:`${energy}%`}}/></div>
     <div className="u-attr-go">{has?run({kind:'attributes',attribute:i},'Iniciar treinamento →'):<><button className="u-btn u-primary" disabled aria-disabled="true">Iniciar treinamento →</button><span className="u-sub" role="status">Escolha o foco da sessão.</span></>}</div></div>
   </div>
  </section>;
 }

 if(m.id==='agentes'){
  const chosen=base.map(b=>study[b.id]??b.main);
  return <section className="u-glass u-tr" aria-labelledby="u-trm">
   <button className="u-link" onClick={()=>open(null)}>← Centro de treinamento</button>
   <h1 id="u-trm" className="u-h1">Treinamento de agentes</h1>
   <p className="u-sub">Cada titular estuda um dos seus três agentes (+{AGENT_XP} XP). Nas partidas oficiais, o jogo escala o principal sempre que possível.</p>
   <ul className="u-vitals">{base.map((b,k)=>{const agent=chosen[k],at=familiarAgents(b).indexOf(agent),mast=masteryOf(condition,b.id,agent),value=Math.min(100,[85,65,45][at]+mast.up);
    return <li key={b.id}><div className="u-vh"><b>{b.nick}</b><span>{agent} {value}</span></div>
     <div role="radiogroup" aria-label={`Agente de ${b.nick}`} className="u-opts">{familiarAgents(b).map(x=>radio(x,agent===x,()=>setStudy(s=>({...s,[b.id]:x})),x))}</div>
     <div className="u-en" aria-hidden="true"><span style={{width:`${value>=100?100:Math.floor(mast.xp/UNIT)/agentCost(value)*100}%`}}/></div>
     <small>{value>=100?'Domínio máximo':`${Math.floor(mast.xp/UNIT)} / ${agentCost(value)} XP para o próximo ponto`} · Energia {energyOf(condition,b.id)}</small></li>;})}</ul>
   <div className="u-actions u-left">{run({kind:'agents',agents:chosen})}</div>
  </section>;
 }

 return <section className="u-glass u-locked" aria-labelledby="u-trm">
  <button className="u-link" onClick={()=>open(null)}>← Centro de treinamento</button>
  <div className="u-rowb"><h1 id="u-trm" className="u-h1">{m.label}</h1><span className="u-soon">Sem efeito nesta versão</span></div>
  <p className="u-sub">{m.lead}</p>

  {(m.needs==='opponent')&&<><h2 className="u-h">Organizações da conferência</h2><div role="radiogroup" aria-label="Adversário" className="u-opts">{rivals.map(r=>radio(r,target===r,()=>setTarget(r),r))}</div></>}

  <div className="u-actions u-left">
   <button className="u-btn u-primary" disabled={!canRegister} aria-disabled={!canRegister} onClick={register}>{REGISTERABLE.includes(m.id)?'Registrar plano':'Em desenvolvimento'}</button>
   {problem&&picked.length+(target?1:0)>0&&REGISTERABLE.includes(m.id)&&<span className="u-sub" role="status">{problem}</span>}
  </div>
  {msg&&<p className="u-sub" role="status">{msg}</p>}
 </section>;
}

const FOCUS_LEAD:Record<string,string>={Mira:'Precisão',Movimentação:'Mobilidade',Posicionamento:'Controle espacial',Leitura:'Decisões de jogo',Utilitários:'Uso de habilidades',Comunicação:'Coordenação da equipe',Disciplina:'Consistência',Emocional:'Controle sob pressão'};
const Avatar=()=><svg className="u-ava" width="56" height="56" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#1d1638" stroke="#4a3f6b"/><circle cx="24" cy="19" r="7" fill="#6d5ca8"/><path d="M11 40c2-8 7-11 13-11s11 3 13 11" fill="#6d5ca8"/></svg>;

/** One athlete: energy now and the official-match XP still to be turned into points. Every number comes from the save. */
function Vitals({a,condition}:{a:Athlete;condition:Condition}){
 const v=vital(condition,a.id),e=v.energy,won=pointsWon(condition,a.id);
 const rows=ATTRIBUTES.map((name,i)=>({name,value:a.attrs[i],up:v.up[i],xp:Math.floor(v.xp[i]/UNIT),cost:pointCost(a.attrs[i])})).filter(r=>r.up||v.xp[ATTRIBUTES.indexOf(r.name)]);
 return <li>
  <div className="u-vh"><b>{a.nick}</b><span>{won?`+${won} ponto${won>1?'s':''}`:'sem pontos ainda'}</span></div>
  <div className={`u-en${e<TIRED_BELOW?' low':''}`} role="meter" aria-label={`Energia de ${a.nick}`} aria-valuemin={0} aria-valuemax={ENERGY_MAX} aria-valuenow={e}><span style={{width:`${e}%`}}/></div>
  <small>Energia {e}{e<TIRED_BELOW?' · cansado':''}</small>
  {rows.length>0&&<details><summary>Evolução</summary><dl>{rows.map(r=><div key={r.name}><dt>{r.name} {r.value}{r.up?<em> +{r.up}</em>:null}</dt><dd>{r.xp} / {r.cost} XP</dd></div>)}</dl></details>}
 </li>;
}
