'use client';
import {useState} from 'react';
import {dm} from '../../lib/b3/calendar';
import {FILTERS,filtered,frontPage} from '../../lib/b3/news';
import type {Filter,News} from '../../lib/b3/news';
import type {Debrief} from '../../lib/b3/debrief';
import {STAGE_LABEL} from '../../lib/b3/circuit';
import {ATHLETES} from '../../lib/b3/catalog';
import {FOUNDERS} from '../../lib/b3/organization';
import type {Organization} from '../../lib/b3/organization';
import Emblem from './emblem';
import TeamLogo,{hasLogo} from './team-logo';

/** Nexus News and the post-match locker room (Umbra). Read-only: everything comes from results already recorded. */
export function Badge({id,mine,org,size}:{id:string;mine:string;org:Organization;size:number}){
 const tag=FOUNDERS.find(f=>f.slot===id)?.tag??'';
 return <span className="u-badge-logo" aria-hidden="true">{id===mine?<Emblem emblem={org.emblem} size={size}/>:hasLogo(tag)?<TeamLogo tag={tag} size={size}/>:null}</span>;
}
const Meta=({n}:{n:News})=><span className="u-news-meta">{n.label} · {dm(n.day)}</span>;

export function NewsCard({list,org,mine,onOpen}:{list:readonly News[];org:Organization;mine:string;onOpen:()=>void}){
 const [head,...rest]=frontPage(list);
 return <section className="u-glass u-news" aria-labelledby="u-nn-t">
  <h2 id="u-nn-t" className="u-h">Nexus News</h2>
  {!head?<p className="u-sub">Nenhuma notícia ainda. O jornal cobre as duas conferências a partir da primeira rodada oficial.</p>:<div className="u-news-grid">
   <article className="u-news-head"><Badge id={head.clubs[0]} mine={mine} org={org} size={64}/><div><Meta n={head}/><h3>{head.title}</h3><p>{head.body}</p></div></article>
   {rest.length>0&&<ul className="u-news-side">{rest.map(n=><li key={n.id}><Badge id={n.clubs[0]} mine={mine} org={org} size={34}/><div><Meta n={n}/><b>{n.title}</b></div></li>)}</ul>}
  </div>}
  {list.length>0&&<button className="u-link" onClick={onOpen}>Ver todas as notícias →</button>}
 </section>;
}
export function NewsRoom({list,org,mine,onClose,onCompetition}:{list:readonly News[];org:Organization;mine:string;onClose:()=>void;onCompetition:(n:News)=>void}){
 const [filter,setFilter]=useState<Filter>('tudo'),shown=filtered(list,filter,mine),days=[...new Set(shown.map(n=>n.day))];
 return <section className="u-glass u-locked" aria-labelledby="u-nr">
  <div className="u-rowb"><h1 id="u-nr" className="u-h1">Nexus News</h1><button className="u-btn" onClick={onClose}>Fechar</button></div>
  <div role="group" aria-label="Filtrar notícias" className="u-opts u-opts-c">{FILTERS.map(f=><button key={f.id} aria-pressed={filter===f.id} className={`u-opt${filter===f.id?' on':''}`} onClick={()=>setFilter(f.id)}>{f.label}</button>)}</div>
  {!shown.length&&<p className="u-sub">Nenhuma notícia neste filtro.</p>}
  {days.map(d=><div key={d}><h2 className="u-h u-news-day">{dm(d)}/2027</h2><ul className="u-news-list">{shown.filter(n=>n.day===d).map(n=><li key={n.id} className={n.clubs.includes(mine)?'me':''}><Badge id={n.clubs[0]} mine={mine} org={org} size={44}/><div><Meta n={n}/><b>{n.title}</b><p>{n.body}</p>{n.kind!=='amistoso'&&<button className="u-link" onClick={()=>onCompetition(n)}>Ver competição →</button>}</div></li>)}</ul></div>)}
 </section>;
}

const signed=(n:number)=>n.toLocaleString('pt-BR');
export function DebriefCard({d,nameOf,onOpen}:{d:Debrief|null;nameOf:(id:string)=>string;onOpen:()=>void}){
 return <section className="u-glass u-vest" aria-labelledby="u-vs-t2">
  <h2 id="u-vs-t2" className="u-h">Vestiário</h2>
  {!d?<p className="u-sub">O resumo da sua última série oficial aparece aqui.</p>:<>
   <div className={`u-result ${d.won?'w':'l'}`}><b>{d.score[0]}–{d.score[1]}</b><span>{d.won?'Vitória':'Derrota'} contra {nameOf(d.rival)}</span></div>
   <div className="u-sub">{d.stage} · {dm(d.day)}</div>
   <button className="u-link" onClick={onOpen}>Ver resumo da série →</button></>}
 </section>;
}
export function DebriefView({d,org,mine,nameOf,onClose,onRival,onTraining,onNews}:{d:Debrief;org:Organization;mine:string;nameOf:(id:string)=>string;onClose:()=>void;onRival:(()=>void)|null;onTraining:()=>void;onNews:()=>void}){
 const best=d.athletes?.[0];
 return <section className="u-glass u-locked u-debrief" aria-labelledby="u-db">
  <div className="u-rowb"><h1 id="u-db" className="u-h1">Vestiário · Pós-partida</h1><button className="u-btn" onClick={onClose}>Fechar</button></div>
  <div className="u-sub">{d.stage} · {dm(d.day)}/2027 · {d.mode==='manual'?'série comandada por você':d.mode==='mista'?'série comandada em parte por você':'série simulada'}</div>
  <div className={`u-scoreline ${d.won?'w':'l'}`}><Badge id={mine} mine={mine} org={org} size={72}/><div><b>{d.score[0]}–{d.score[1]}</b><span>{d.won?'Vitória':'Derrota'} contra {nameOf(d.rival)}</span></div><Badge id={d.rival} mine={mine} org={org} size={72}/></div>
  <ul className="u-facts2">
   <li><small>Mapas</small><b>{d.maps.join(' · ')}</b></li>
   <li><small>Situação</small><b>{d.place}</b></li>
   <li><small>Bônus de patrocínio</small><b>{d.bonus?`+${signed(d.bonus)} cr`:d.won?'Sem bônus no contrato':'Sem bônus: só por vitória'}</b></li>
   <li><small>Próximo adversário</small><b>{d.next?`${nameOf(d.next.a===mine?d.next.b:d.next.a)} · ${dm(d.next.day)}`:d.over?'Campanha encerrada':'A definir'}</b>{d.next&&<small>{STAGE_LABEL(d.next)}</small>}</li>
  </ul>
  <h2 className="u-h">Seus atletas na série</h2>
  {!d.athletes?<p className="u-sub">Esta série foi disputada antes de o jogo registrar os números dos atletas.</p>:<>
   {best&&best.k>0&&<p className="u-sub">Mais eliminações do time: <b>{d.athletes.filter(a=>a.k===best.k).map(a=>ATHLETES.get(a.id)?.nick).join(' e ')}</b>, com {best.k}.</p>}
   <div className="u-scroll"><table className="u-tbl u-tbl-s"><caption className="u-sub">Total da série, em {best?.maps} mapas</caption><thead><tr><th scope="col">Atleta</th><th scope="col">Função</th><th scope="col">Eliminações</th><th scope="col">Mortes</th></tr></thead><tbody>{d.athletes.map(a=><tr key={a.id}><th scope="row">{ATHLETES.get(a.id)?.nick}</th><td>{ATHLETES.get(a.id)?.role}</td><td>{a.k}</td><td>{a.d}</td></tr>)}</tbody></table></div></>}
  <div className="u-actions u-left">{onRival&&<button className="u-btn u-primary" onClick={onRival}>Ver próximo adversário</button>}<button className="u-btn" onClick={onTraining}>Preparar treino ou descanso</button><button className="u-btn" onClick={onNews}>Ver no Nexus News</button></div>
 </section>;
}
