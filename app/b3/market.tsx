'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ATTRIBUTES,ROLES,ROSTER_SIZE,familiarAgents,ovr,ovrShown,profileOf} from '../../lib/b3/athletes';
import type {Athlete,Role} from '../../lib/b3/athletes';
import {CATALOG,athleteById} from '../../lib/b3/catalog';
import {flag} from '../../lib/b3/countries';
import {coverage,marketFor,rosterProblem} from '../../lib/b3/market';
import type {Organization} from '../../lib/b3/organization';
import {AthleteDetail} from './athlete-detail';

const ABBR=['Mira','Mov','Pos','Leit','Util','Com','Disc','Emo'];
type Filter='all'|'igl'|Role;
type Sort='ovr'|'potential'|'age'|'nick'|`a${number}`;
const SORTS:{id:Sort;label:string}[]=[{id:'ovr',label:'OVR'},{id:'potential',label:'Potencial'},{id:'age',label:'Idade (mais jovem)'},{id:'nick',label:'Nick (A–Z)'},...ATTRIBUTES.map((l,i)=>({id:`a${i}` as Sort,label:l}))];
const value=(a:Athlete,s:Sort)=>s==='ovr'?ovr(a):s==='potential'?a.potential:s==='age'?a.age:s==='nick'?0:a.attrs[Number(s.slice(1))];

function Ath({a,selected,disabled,onToggle,onDetail}:{a:Athlete;selected?:boolean;disabled?:boolean;onToggle?:()=>void;onDetail:()=>void}){
 const p=profileOf(a.attrs);
 const body=<>
  <span className="b3-ath-head">
   <span className="b3-ath-ovr"><b>{ovrShown(a)}</b><small>OVR</small></span>
   <span className="b3-ath-id"><strong>{a.nick}{a.igl&&<em className="b3-igl" title="Responsabilidade adicional de IGL">IGL</em>}</strong><small>{a.name}</small><small><span aria-hidden="true">{flag(a.iso)}</span> {a.country} · {a.age} anos</small></span>
  </span>
  <span className="b3-ath-meta"><span className="b3-role">{a.role}</span><span>Pot. {a.potential}</span><span title={p.near.length?`Próximo de: ${p.near.join(', ')}`:undefined}>{p.label}</span></span>
  <span className="b3-agents" title="Agentes familiares: principal, segundo e terceiro"><i>Agentes</i>{familiarAgents(a).map((g,i)=><span key={g} className={i===0?'main':''}>{g}</span>)}</span>
  <span className="b3-attrs">{a.attrs.map((v,i)=><span key={i}><i>{ABBR[i]}</i><span className="b3-bar"><span style={{width:`${v}%`}}/></span><b>{v}</b></span>)}</span>
  {onToggle&&<span className="b3-ath-pick">{selected?'Escolhido ✓':disabled?'Elenco completo':'Escolher'}</span>}
 </>;
 return <div className={`b3-ath${selected?' chosen':''}`}>
  {onToggle
   ?<button type="button" className="b3-ath-main" aria-pressed={selected} disabled={disabled&&!selected} aria-label={`${a.nick}, ${a.role}${a.igl?', IGL':''}, OVR ${ovrShown(a)}, potencial ${a.potential}`} onClick={onToggle}>{body}</button>
   :<div className="b3-ath-main" role="group" aria-label={`${a.nick}, ${a.role}`}>{body}</div>}
  <button type="button" className="b3-ath-detail" aria-label={`Detalhar ${a.nick}`} onClick={onDetail}>Detalhar</button>
 </div>;
}

const Notice=()=><p className="b3-note" role="note"><b>{CATALOG.label}.</b> Estes atletas são provisórios para o playtest e serão substituídos pelo catálogo oficial.</p>;

export function Market({org,selection,onChange,onConfirm,busy,failure}:{org:Organization;selection:string[];onChange:(s:string[])=>void;onConfirm:()=>void;busy:boolean;failure:string}){
 const free=useMemo(()=>marketFor(CATALOG,org.conference).free,[org.conference]);
 const [filter,setFilter]=useState<Filter>('all'),[sort,setSort]=useState<Sort>('ovr'),[stage,setStage]=useState<'pick'|'review'>('pick');
 const [detail,setDetail]=useState<string|null>(null);
 const h1=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{h1.current?.focus({preventScroll:true});window.scrollTo(0,0);},[stage]);
 const picks=selection.map(id=>athleteById(id)!).filter(Boolean);
 const list=useMemo(()=>{
  const all=free.map(id=>athleteById(id)!);
  const f=all.filter(a=>filter==='all'||(filter==='igl'?a.igl:a.role===filter));
  return [...f].sort((a,b)=>sort==='nick'?a.nick.localeCompare(b.nick):sort==='age'?a.age-b.age:value(b,sort)-value(a,sort)||a.id.localeCompare(b.id));
 },[free,filter,sort]);
 const full=selection.length>=ROSTER_SIZE,problem=rosterProblem(selection,free);
 const toggle=(id:string)=>onChange(selection.includes(id)?selection.filter(x=>x!==id):full?selection:[...selection,id]);
 const cov=coverage(picks);

 if(stage==='review')return <section className="b3-wizard" aria-labelledby="mk-title">
  <p className="b3-eyebrow">02/01 · Mercado fundador</p>
  <h1 id="mk-title" ref={h1} tabIndex={-1}>Revisar elenco</h1>
  <Notice/>
  {failure&&<p className="b3-err" role="alert">{failure}</p>}
  <div className="b3-tablewrap"><table className="b3-compare"><caption className="b3-muted">Comparação dos {ROSTER_SIZE} titulares escolhidos</caption>
   <thead><tr><th scope="col">Atleta</th><th scope="col">Função</th><th scope="col">OVR</th><th scope="col">Pot.</th>{ABBR.map((l,i)=><th key={l} scope="col"><abbr title={ATTRIBUTES[i]}>{l}</abbr></th>)}</tr></thead>
   <tbody>{picks.map(a=><tr key={a.id}><th scope="row">{a.nick}{a.igl&&<em className="b3-igl">IGL</em>}</th><td>{a.role}</td><td>{ovrShown(a)}</td><td>{a.potential}</td>{a.attrs.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table></div>
  <p className="b3-muted b3-small">Mira · Mov = Movimentação · Pos = Posicionamento · Leit = Leitura · Util = Utilitários · Com = Comunicação · Disc = Disciplina · Emo = Emocional. Para ver o que cada atributo afeta, use Detalhar no mercado.</p>
  <p className="b3-muted">{cov.missing.length?`Funções preferenciais sem titular: ${cov.missing.join(', ')}. `:'Todas as funções preferenciais estão cobertas. '}{cov.igl?`${cov.igl} atleta(s) com responsabilidade de IGL.`:'Nenhum atleta com responsabilidade de IGL.'} Isto é informativo: você pode montar o elenco como quiser.</p>
  <div className="b3-footer">
   <button className="b3-secondary" disabled={busy} onClick={()=>setStage('pick')}>Voltar ao mercado</button>
   <button className="b3-primary" disabled={busy||!!problem} onClick={onConfirm}>{busy?'Confirmando…':'Confirmar elenco'}</button>
  </div>
 </section>;

 return <section className="b3-market" aria-labelledby="mk-title">
  <p className="b3-eyebrow">02/01 · Mercado fundador</p>
  <h1 id="mk-title" ref={h1} tabIndex={-1}>Escolha seus {ROSTER_SIZE} titulares</h1>
  <p className="b3-muted">{free.length} atletas disponíveis, compartilhados entre North e South, e você escolhe antes de qualquer organização. Sem orçamento nesta versão.</p>
  <Notice/>
  {failure&&<p className="b3-err" role="alert">{failure}</p>}
  <div className="b3-tools">
   <div className="b3-pills" role="group" aria-label="Filtrar por função">{(['all',...ROLES,'igl'] as Filter[]).map(f=>
    <button key={f} type="button" aria-pressed={filter===f} className={filter===f?'chosen':''} onClick={()=>setFilter(f)}>{f==='all'?'Todos':f==='igl'?'IGL':f}</button>)}</div>
   <label className="b3-sort">Ordenar por <select value={sort} onChange={e=>setSort(e.target.value as Sort)}>{SORTS.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
  </div>
  <p className="b3-muted" aria-live="polite">{list.length} atleta(s) na lista.</p>
  <div className="b3-aths">{list.map(a=><Ath key={a.id} a={a} selected={selection.includes(a.id)} disabled={full} onToggle={()=>toggle(a.id)} onDetail={()=>setDetail(a.id)}/>)}</div>
  {detail&&athleteById(detail)&&<AthleteDetail a={athleteById(detail)!} selected={selection.includes(detail)} full={full} onToggle={()=>toggle(detail)} onClose={()=>setDetail(null)}/>}
  <div className="b3-tray" role="region" aria-label="Seleção atual">
   <div className="b3-tray-info"><strong>{selection.length}/{ROSTER_SIZE}</strong>
    <span className="b3-chips">{picks.map(a=><button key={a.id} type="button" className="b3-chip" aria-label={`Remover ${a.nick}`} onClick={()=>toggle(a.id)}>{a.nick} ✕</button>)}</span></div>
   <div className="b3-row" style={{margin:0}}>
    {selection.length>0&&<button className="b3-secondary" onClick={()=>onChange([])}>Limpar</button>}
    <button className="b3-primary" disabled={!!problem} onClick={()=>setStage('review')}>{problem?`Faltam ${ROSTER_SIZE-selection.length}`:'Revisar elenco'}</button>
   </div>
  </div>
 </section>;
}

export function Roster({ids}:{ids:string[]}){
 const [detail,setDetail]=useState<string|null>(null);
 const picks=ids.map(id=>athleteById(id)!).filter(Boolean),cov=coverage(picks);
 return <section className="b3-card b3-roster" aria-labelledby="roster-title">
  <h2 id="roster-title">Elenco titular</h2>
  <p className="b3-muted">{cov.missing.length?`Funções sem titular: ${cov.missing.join(', ')}. `:'Todas as funções preferenciais cobertas. '}{cov.igl?`${cov.igl} com responsabilidade de IGL. `:''}{CATALOG.label}.</p>
  <div className="b3-aths">{picks.map(a=><Ath key={a.id} a={a} onDetail={()=>setDetail(a.id)}/>)}</div>
  {detail&&athleteById(detail)&&<AthleteDetail a={athleteById(detail)!} onClose={()=>setDetail(null)}/>}
 </section>;
}
