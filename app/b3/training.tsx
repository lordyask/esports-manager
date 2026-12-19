'use client';
import {useState} from 'react';
import {ATTRIBUTES,familiarAgents} from '../../lib/b3/athletes';
import type {Athlete} from '../../lib/b3/athletes';
import {MODES,REGISTERABLE,REST_LEVELS,planProblem} from '../../lib/b3/training';
import type {ModeId,Plan} from '../../lib/b3/training';

/** Hub de Treinamento (Umbra 03.x). Estrutura apenas: nada aqui altera atributos, OVR, estamina ou saldo. Planos ficam só nesta sessão. */
export default function Training({ath,rivals}:{ath:Athlete[];rivals:string[]}){
 const [mode,setMode]=useState<ModeId|null>(null);
 const [plans,setPlans]=useState<Plan[]>([]);
 const [picked,setPicked]=useState<string[]>([]);
 const [target,setTarget]=useState<string>('');
 const [msg,setMsg]=useState('');
 const open=(m:ModeId|null)=>{setMode(m);setPicked([]);setTarget('');setMsg('');};
 const m=MODES.find(x=>x.id===mode);
 const toggle=(id:string)=>setPicked(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]);
 const plan:Plan|null=mode?{mode,athletes:picked,target:target||undefined}:null;
 const problem=plan?planProblem(plan):null,canRegister=!!plan&&!problem;
 const nick=(id:string)=>ath.find(a=>a.id===id)?.nick??id;
 const agents=picked.length===1?[...new Set(familiarAgents(ath.find(a=>a.id===picked[0])!))]:[];
 const register=()=>{if(!plan||planProblem(plan))return;setPlans(p=>[...p,plan]);setMsg('Plano registrado nesta sessão. Ainda não há efeito sobre os atletas.');setPicked([]);setTarget('');};
 const radio=(label:string,on:boolean,set:()=>void,key:string)=><button key={key} role="radio" aria-checked={on} className={`u-opt${on?' on':''}`} onClick={set}>{label}</button>;

 if(!m)return <section className="u-glass u-locked" aria-labelledby="u-trh">
  <div className="u-rowb"><h1 id="u-trh" className="u-h1">Centro de treinamento</h1><span className="u-soon">Estrutura · sem efeito nos atletas</span></div>
  <p className="u-sub">Escolha um modo. Nesta versão o treinamento só organiza o plano: atributos, OVR e finanças não mudam.</p>
  <ul className="u-cards u-modes">{MODES.map(x=><li key={x.id}><button onClick={()=>open(x.id)} aria-label={`Abrir ${x.label}`}><b>{x.label}</b><small>{x.lead}</small>{!REGISTERABLE.includes(x.id)&&<em>Depende das partidas</em>}</button></li>)}</ul>
  {plans.length>0&&<><h2 className="u-h">Planos desta sessão</h2><ul className="u-events">{plans.map((p,i)=><li key={i}><b>{MODES.find(x=>x.id===p.mode)!.label}</b><span>{p.athletes.map(nick).join(', ')}{p.target?` · ${p.target}`:''}</span></li>)}</ul></>}
 </section>;

 return <section className="u-glass u-locked" aria-labelledby="u-trm">
  <button className="u-link" onClick={()=>open(null)}>← Centro de treinamento</button>
  <div className="u-rowb"><h1 id="u-trm" className="u-h1">{m.label}</h1><span className="u-soon">Sem efeito nesta versão</span></div>
  <p className="u-sub">{m.lead}</p>

  {(m.needs==='opponent')&&<><h2 className="u-h">Organizações da conferência</h2><div role="radiogroup" aria-label="Adversário" className="u-opts">{rivals.map(r=>radio(r,target===r,()=>setTarget(r),r))}</div></>}
  {m.id==='ranked'&&<p className="u-sub">As partidas ranqueadas dependem da simulação de partidas, que chega em um próximo incremento.</p>}
  {(m.needs==='attribute'||m.needs==='rest'||m.needs==='agent')&&<><h2 className="u-h">{m.needs==='agent'?'Atleta':'Atletas'}</h2><div role="group" aria-label="Atletas" className="u-opts">{ath.map(a=><button key={a.id} role="checkbox" aria-checked={picked.includes(a.id)} className={`u-opt${picked.includes(a.id)?' on':''}`} onClick={()=>m.needs==='agent'?setPicked(picked[0]===a.id?[]:[a.id]):toggle(a.id)}>{a.nick}<small>{a.role}</small></button>)}</div></>}
  {m.needs==='attribute'&&<><h2 className="u-h">Atributo de foco</h2><div role="radiogroup" aria-label="Atributo" className="u-opts">{ATTRIBUTES.map(x=>radio(x,target===x,()=>setTarget(x),x))}</div></>}
  {m.needs==='agent'&&picked.length===1&&<><h2 className="u-h">Agente</h2><div role="radiogroup" aria-label="Agente" className="u-opts">{agents.map(x=>radio(x,target===x,()=>setTarget(x),x))}</div></>}
  {m.needs==='rest'&&<><h2 className="u-h">Nível de descanso</h2><div role="radiogroup" aria-label="Nível" className="u-opts">{REST_LEVELS.map(x=>radio(x,target===x,()=>setTarget(x),x))}</div><p className="u-sub">A estamina dos atletas ainda não existe no jogo; o descanso por enquanto é só um plano.</p></>}

  <div className="u-actions u-left">
   <button className="u-btn u-primary" disabled={!canRegister} aria-disabled={!canRegister} onClick={register}>{REGISTERABLE.includes(m.id)?'Registrar plano':'Em desenvolvimento'}</button>
   {problem&&picked.length+(target?1:0)>0&&REGISTERABLE.includes(m.id)&&<span className="u-sub" role="status">{problem}</span>}
  </div>
  {msg&&<p className="u-sub" role="status">{msg}</p>}
 </section>;
}
