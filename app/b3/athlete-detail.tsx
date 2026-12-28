'use client';
import {agentName} from '../../lib/agent-names';
import {useEffect,useRef} from 'react';
import {ATTRIBUTES,ovrShown} from '../../lib/b3/athletes';
import type {Athlete} from '../../lib/b3/athletes';
import {ATTRIBUTE_INFO,DUEL_WEIGHTS} from '../../lib/b3/attribute-info';
import {CATALOG} from '../../lib/b3/catalog';
import {flag} from '../../lib/b3/countries';
import {scout} from '../../lib/b3/scout';

/** Average of each attribute across the 85 athletes of the journey: the reference for "above/below the field". */
const AVG=ATTRIBUTES.map((_,i)=>Math.round(CATALOG.athletes.reduce((s,a)=>s+a.attrs[i],0)/CATALOG.athletes.length));
const signed=(n:number)=>n>0?`+${n}`:`${n}`;
const IMPORTANCE_CLASS:Record<string,string>={'Alta':'hi','Média':'mid','Baixa':'lo','Sem peso em duelo':'none'};

export function AthleteDetail({a,selected,full,onToggle,onClose}:{a:Athlete;selected?:boolean;full?:boolean;onToggle?:()=>void;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;if(d&&!d.open)d.showModal();},[]);
 const close=()=>ref.current?.close();
 const s=scout(a);
 return <dialog ref={ref} className="b3-sheet" aria-labelledby="det-title" onClose={onClose} onClick={e=>{if(e.target===ref.current)close();}}>
  <div className="b3-sheet-body">
   <div className="b3-ath-head">
    <span className="b3-ath-ovr"><b>{ovrShown(a)}</b><small>OVR</small></span>
    <span className="b3-ath-id"><strong id="det-title">{a.nick}{a.igl&&<em className="b3-igl">IGL</em>}</strong><small>{a.name}</small><small><span aria-hidden="true">{flag(a.iso)}</span> {a.country} · {a.age} anos</small></span>
   </div>
   <p className="b3-muted" style={{margin:'10px 0 0'}}>{s.headline}</p>
   <h3>Prévia do jogador</h3>
   <p className="b3-preview">{s.text}</p>
   <div className="b3-stats">
    <span><b>{ovrShown(a)}</b><small>OVR</small></span>
    <span><b>{Math.round(s.duel)}</b><small>Índice de duelo</small></span>
    <span><b>{Math.round(s.leadership)}</b><small>Índice de liderança</small></span>
    <span><b>{a.potential}</b><small>Potencial</small></span>
   </div>
   <p className="b3-muted b3-small">Índice de duelo: atributos com os pesos de duelo do motor (Mira {DUEL_WEIGHTS[0]}%, Posicionamento {DUEL_WEIGHTS[2]}%, Movimentação {DUEL_WEIGHTS[1]}%, Leitura {DUEL_WEIGHTS[3]}%). Índices são informativos e não preveem o resultado das partidas.</p>
   <h3>Atributos</h3>
   <p className="b3-muted b3-small">Toque em um atributo para ver o que ele afeta. A marca na barra é a média dos 85 atletas.</p>
   <div className="b3-attr-list">
    {ATTRIBUTE_INFO.map(i=>{const v=a.attrs[i.index],avg=AVG[i.index];return <details key={i.index} className="b3-attr">
     <summary>
      <span className="b3-attr-name">{i.name}</span>
      <span className="b3-bar b3-bar-lg" aria-hidden="true"><span style={{width:`${v}%`}}/><i className="b3-tick" style={{left:`${avg}%`}}/></span>
      <b>{v}</b>
     </summary>
     <div className="b3-attr-more">
      <p><span className={`b3-imp ${IMPORTANCE_CLASS[i.importance]}`}>Duelo: {i.importance}{i.duel?` · ${i.duel}%`:''}</span> <span className="b3-muted">Média dos 85: {avg} ({signed(v-avg)} neste atleta)</span></p>
      <p>{i.meaning}</p>
      {i.uses.length>0&&<ul>{i.uses.map(u=><li key={u}>{u}</li>)}</ul>}
     </div>
    </details>;})}
   </div>
   <h3>Agentes familiares</h3>
   <p className="b3-agents" style={{margin:0}}>{[['Principal',a.main],['Segundo',a.second],['Terceiro',a.third]].map(([l,g])=><span key={l} className={l==='Principal'?'main':''}>{l}: {agentName(g)}</span>)}</p>
   <div className="b3-footer b3-sheet-footer">
    <button type="button" className="b3-secondary" onClick={close}>Fechar</button>
    {onToggle&&<button type="button" className="b3-primary" disabled={!selected&&full} onClick={()=>{onToggle();close();}}>{selected?'Remover do elenco':full?'Elenco completo':'Escolher atleta'}</button>}
   </div>
  </div>
 </dialog>;
}
