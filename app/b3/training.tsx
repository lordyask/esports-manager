'use client';
import {useState} from 'react';
import {ATTRIBUTES,familiarAgents} from '../../lib/b3/athletes';
import type {Athlete} from '../../lib/b3/athletes';
import {MODES,REGISTERABLE,planProblem} from '../../lib/b3/training';
import type {ModeId,Plan} from '../../lib/b3/training';
import {ENERGY_MAX,MATCH_MAP,NIGHT,REST,TIRED_BELOW,UNIT,energyOf,pointCost,pointsWon,vital} from '../../lib/b3/condition';
import type {Condition} from '../../lib/b3/condition';

/** Hub de Treinamento (Umbra 03.x). INC-08A: energia, descanso e XP das partidas oficiais são reais. As sessões de treino ainda são só planos desta sessão. */
export default function Training({ath,rivals,condition,day,restBlock,onRest,busy}:{ath:Athlete[];rivals:string[];condition:Condition;day:number;restBlock:string|null;onRest:()=>void;busy:boolean}){
 const [mode,setMode]=useState<ModeId|null>(null);
 const [plans,setPlans]=useState<Plan[]>([]);
 const [picked,setPicked]=useState<string[]>([]);
 const [target,setTarget]=useState<string>('');
 const [msg,setMsg]=useState('');
 const open=(m:ModeId|null)=>{setMode(m);setPicked(m==='atributos'?ath.map(a=>a.id):[]);setTarget('');setMsg('');};
 const m=MODES.find(x=>x.id===mode);
 const toggle=(id:string)=>setPicked(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]);
 const plan:Plan|null=mode?{mode,athletes:picked,target:target||undefined}:null;
 const problem=plan?planProblem(plan):null,canRegister=!!plan&&!problem;
 const nick=(id:string)=>ath.find(a=>a.id===id)?.nick??id;
 const agents=picked.length===1?[...new Set(familiarAgents(ath.find(a=>a.id===picked[0])!))]:[];
 const register=()=>{if(!plan||planProblem(plan))return;setPlans(p=>[...p,plan]);setMsg('Plano registrado nesta sessão. Ainda não há efeito sobre os atletas.');setPicked(plan.mode==='atributos'?ath.map(a=>a.id):[]);setTarget('');};
 const radio=(label:string,on:boolean,set:()=>void,key:string)=><button key={key} role="radio" aria-checked={on} className={`u-opt${on?' on':''}`} onClick={set}>{label}</button>;

 const resting=condition.lock?.day===day;
 const energy=Math.round(ath.reduce((n,a)=>n+energyOf(condition,a.id),0)/(ath.length||1));
 const restAction=<><button className="u-btn u-primary" disabled={!!restBlock||busy} aria-disabled={!!restBlock||busy} onClick={onRest}>{resting?'Descanso marcado ✓':'Descansar hoje'}</button>
  <p className="u-sub" role="status" style={{margin:0}}>{resting?`Ao avançar o dia, cada titular recupera ${REST} de energia.`:restBlock??`Sem descanso, a noite devolve ${NIGHT}. Com descanso, ${REST}.`}</p></>;

 const Ico=(d:string)=><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>;
 const ICONS:Record<string,string>={scrim:'M4 4l16 16M20 4L4 20M4 4h4M4 4v4M20 4h-4M20 4v4',amistoso:'M3 17l5-10 4 7 3-5 6 8',agentes:'M12 3l8 9-8 9-8-9z',atributos:'M5 19L19 5M10 5h9v9',descanso:'M20 14a8 8 0 1 1-10-10 6 6 0 0 0 10 10z'};
 const STATE:Record<ModeId,string>={ranked:'Depende das partidas',scrim:'Depende das partidas',amistoso:'Depende das partidas',agentes:'Planejar',atributos:'Planejar',descanso:'Planejar'};
 if(!m)return <section className="u-glass u-tr" aria-labelledby="u-trh">
  <div className="u-rowb"><h1 id="u-trh" className="u-h1">Centro de treinamento</h1><span className="u-soon">Treinos em desenvolvimento</span></div>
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
  <div className="u-hist"><span>Histórico de treinamentos e evolução da equipe</span><span className="u-soon">Em breve</span></div>
  {plans.length>0&&<><h2 className="u-h">Planos desta sessão</h2><ul className="u-events">{plans.map((p,i)=><li key={i}><b>{MODES.find(x=>x.id===p.mode)!.label}</b><span>{p.athletes.map(nick).join(', ')}{p.target?` · ${p.target}`:''}</span></li>)}</ul></>}
 </section>;

 if(m.id==='descanso')return <section className="u-glass u-locked" aria-labelledby="u-trm">
  <button className="u-link" onClick={()=>open(null)}>← Centro de treinamento</button>
  <h1 id="u-trm" className="u-h1">Descanso</h1>
  <p className="u-sub">Vale para os cinco titulares e não pode ser desfeito no mesmo dia.</p>
  <ul className="u-vitals">{ath.map(a=><Vitals key={a.id} a={a} condition={condition}/>)}</ul>
  <div className="u-actions u-left">{restAction}</div>
 </section>;

 if(m.id==='atributos'){
  const idx=Math.max(0,(ATTRIBUTES as readonly string[]).indexOf(target)),has=!!target,val=(a:Athlete)=>a.attrs[idx];
  const sel=ath.filter(a=>picked.includes(a.id)),avg=sel.length&&has?sel.reduce((n,a)=>n+val(a),0)/sel.length:0;
  const LEAD:Record<string,string>={Mira:'Precisão',Movimentação:'Mobilidade',Posicionamento:'Controle espacial',Leitura:'Decisões de jogo',Utilitários:'Uso de habilidades',Comunicação:'Coordenação da equipe',Disciplina:'Consistência',Emocional:'Controle sob pressão'};
  return <section className="u-glass u-tr" aria-labelledby="u-trm">
   <button className="u-link" onClick={()=>open(null)}>← Centro de treinamento</button>
   <div className="u-rowb"><h1 id="u-trm" className="u-h1">Treinamento coletivo de atributos</h1><span className="u-soon">Sem efeito nesta versão</span></div>
   <div className="u-attr">
    <div><h2 className="u-h">Foco da sessão</h2><div className="u-focus" role="radiogroup" aria-label="Atributo de foco">{ATTRIBUTES.map(x=><button key={x} role="radio" aria-checked={target===x} className={target===x?'on':''} onClick={()=>setTarget(x)}><b>{x}</b><small>{LEAD[x]}</small></button>)}</div></div>
    <div><h2 className="u-h">{has?`Treinamento de ${target.toLowerCase()}`:'Escolha um foco'}</h2><p className="u-sub">Toque nos atletas para incluir ou retirar da sessão.</p>
     <div className="u-aths" role="group" aria-label="Atletas">{ath.map(a=><button key={a.id} role="checkbox" aria-checked={picked.includes(a.id)} className="u-ath" onClick={()=>toggle(a.id)}><span>{a.nick}</span><b>{has?val(a):'–'}</b><small>{has?`${target} atual`:a.role}</small></button>)}</div>
     <div className="u-sum" style={{marginTop:12}}><div><small>Média dos participantes</small><b>{has&&sel.length?avg.toFixed(1).replace('.',','):'–'}</b></div><div><small>Atletas participantes</small><b>{sel.length}/{ath.length}</b></div></div>
    </div></div>
   <div className="u-actions u-left"><button className="u-btn u-primary" disabled={!canRegister} aria-disabled={!canRegister} onClick={register}>Registrar plano</button>{problem&&<span className="u-sub" role="status">{problem}</span>}</div>
   {msg&&<p className="u-sub" role="status">{msg}</p>}
  </section>;
 }

 return <section className="u-glass u-locked" aria-labelledby="u-trm">
  <button className="u-link" onClick={()=>open(null)}>← Centro de treinamento</button>
  <div className="u-rowb"><h1 id="u-trm" className="u-h1">{m.label}</h1><span className="u-soon">Sem efeito nesta versão</span></div>
  <p className="u-sub">{m.lead}</p>

  {(m.needs==='opponent')&&<><h2 className="u-h">Organizações da conferência</h2><div role="radiogroup" aria-label="Adversário" className="u-opts">{rivals.map(r=>radio(r,target===r,()=>setTarget(r),r))}</div></>}
  {m.id==='ranked'&&<p className="u-sub">As partidas ranqueadas dependem da simulação de partidas, que chega em um próximo incremento.</p>}
  {(m.needs==='attribute'||m.needs==='agent')&&<><h2 className="u-h">{m.needs==='agent'?'Atleta':'Atletas'}</h2><div role="group" aria-label="Atletas" className="u-opts">{ath.map(a=><button key={a.id} role="checkbox" aria-checked={picked.includes(a.id)} className={`u-opt${picked.includes(a.id)?' on':''}`} onClick={()=>m.needs==='agent'?setPicked(picked[0]===a.id?[]:[a.id]):toggle(a.id)}>{a.nick}<small>{a.role}</small></button>)}</div></>}
  {m.needs==='attribute'&&<><h2 className="u-h">Atributo de foco</h2><div role="radiogroup" aria-label="Atributo" className="u-opts">{ATTRIBUTES.map(x=>radio(x,target===x,()=>setTarget(x),x))}</div></>}
  {m.needs==='agent'&&picked.length===1&&<><h2 className="u-h">Agente</h2><div role="radiogroup" aria-label="Agente" className="u-opts">{agents.map(x=>radio(x,target===x,()=>setTarget(x),x))}</div></>}

  <div className="u-actions u-left">
   <button className="u-btn u-primary" disabled={!canRegister} aria-disabled={!canRegister} onClick={register}>{REGISTERABLE.includes(m.id)?'Registrar plano':'Em desenvolvimento'}</button>
   {problem&&picked.length+(target?1:0)>0&&REGISTERABLE.includes(m.id)&&<span className="u-sub" role="status">{problem}</span>}
  </div>
  {msg&&<p className="u-sub" role="status">{msg}</p>}
 </section>;
}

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
