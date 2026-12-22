'use client';
import type {Condition} from '../../lib/b3/condition';
import {PLACEMENT_ENERGY,PLACEMENT_XP,QUEUE_XP,RANKED_ENERGY,RANKED_PER_DAY,matchesOn,placementDone,teamStrength} from '../../lib/b3/ascension';
import {PLACEMENT_OPPONENTS,RANKS,TUNING,reference} from '../../lib/b3/nexus';
import {dm} from '../../lib/b3/calendar';

const np=(n:number)=>`${n.toLocaleString('pt-BR')} NP`;
/** Ascensão Nexus (INC-09A, experimental). Every number comes from the save. */
export interface NexusRow {id:string;me:boolean;name:string;np:number|null;rank:number|null;placed:number;}
export default function Ranked({table,roster,condition,day,block,onPlay,onBack,busy}:{table:NexusRow[];roster:string[];condition:Condition;day:number;block:string|null;onPlay:()=>void;onBack:()=>void;busy:boolean}){
 const n=condition.nexus,done=placementDone(condition),today=matchesOn(condition,day),strength=teamStrength(roster,condition);
 const next=done?RANKS[n.rank!+1]:undefined,floor=done?RANKS[n.rank!][1]:0;
 const last=n.matches[n.matches.length-1],lastSeries=n.placement[n.placement.length-1];
 return <section className="u-glass u-tr" aria-labelledby="u-rkh">
  <button className="u-link" onClick={onBack}>← Centro de treinamento</button>
  <div className="u-rowb"><h1 id="u-rkh" className="u-h1">Ascensão Nexus</h1><span className="u-soon">Experimental</span></div>

  {done?<div className="u-cond"><small>Classificação da organização</small>
    <h2 className="u-hero-h">{RANKS[n.rank!][0]}</h2>
    <div className="row"><span>Nexus Points</span><b>{np(n.np!)}</b></div>
    {next&&<><div className="u-en" aria-hidden="true"><span style={{width:`${Math.max(0,Math.min(100,(n.np!-floor)/(next[1]-floor)*100))}%`}}/></div>
     <p className="u-sub" style={{margin:0}}>{next[0]} em {np(next[1])}.</p></>}
    {n.rank!>0&&<p className="u-sub" style={{margin:0}}>{n.np!<floor?'Zona de risco. ':''}Cai de divisão só abaixo de {np(floor-TUNING.protection)}.</p>}
    <div className="row"><span>Melhor classificação</span><b>{RANKS[n.peakRank!][0]}</b></div>
    <div className="row"><span>Vitórias e derrotas</span><b>{n.matches.filter(m=>m.won).length} V · {n.matches.filter(m=>!m.won).length} D</b></div>
   </div>
   :<div className="u-cond"><small>Classificatórias</small>
    <h2 className="u-hero-h">Em classificação · {n.placement.length} de {PLACEMENT_OPPONENTS.length}</h2>
    <p className="u-sub" style={{margin:0}}>Cinco séries MD5, uma por dia. A classificação inicial aparece depois da quinta, conforme os mapas vencidos.</p>
    <div className="row"><span>Próximo adversário virtual</span><b>OVR {PLACEMENT_OPPONENTS[n.placement.length]}</b></div>
   </div>}

  <div className="u-cond"><small>{done?`Fila regular · ${today} de ${RANKED_PER_DAY} hoje`:'Próxima série'}</small>
   <div className="row"><span>Força atual do quinteto</span><b>{strength.toFixed(1).replace('.',',')}</b></div>
   <p className="u-sub" style={{margin:0}}>{done?`MD1 contra adversário virtual perto de OVR ${Math.round(Math.max(reference(n.np!),strength,n.mmr)-3)}. Gasta ${RANKED_ENERGY} de energia e dá ${QUEUE_XP[Math.min(today,QUEUE_XP.length-1)]}% do XP base.`:`Gasta ${PLACEMENT_ENERGY} de energia por mapa e dá ${PLACEMENT_XP}% do XP base ao concluir.`}</p>
   <button className="u-btn u-primary" disabled={!!block||busy} aria-disabled={!!block||busy} onClick={onPlay}>{done?'Jogar partida':'Jogar série'}</button>
   {block&&<p className="u-sub" role="status" style={{margin:0}}>{block}</p>}
   <p className="u-sub" role="status" style={{margin:0}}>{done&&last?`Última: ${last.won?'vitória':'derrota'} contra OVR ${last.opponent} · ${last.delta>0?'+':''}${np(last.np-(n.matches.length>1?n.matches[n.matches.length-2].np:last.np-last.delta))}`:!done&&lastSeries?`Última série: ${lastSeries.won} x ${lastSeries.lost} em mapas contra OVR ${lastSeries.opponent}.`:''}</p>
  </div>

  {(n.matches.length>0||n.placement.length>0)&&<><h2 className="u-h">Histórico ranqueado</h2>
   <ul className="u-events">{n.matches.slice().reverse().slice(0,10).map((m,i)=><li key={n.matches.length-i}><b>{dm(m.day)} · {m.won?'Vitória':'Derrota'}</b><span>OVR {m.opponent} · {RANKS[m.rank][0]} · {np(m.np)}</span><em>{m.delta>0?'+':''}{m.delta}</em></li>)}
    {n.matches.length<10&&n.placement.slice().reverse().map(s=><li key={`p${s.opponent}`}><b>{dm(s.day)} · Classificatória</b><span>OVR {s.opponent}</span><em>{s.won} x {s.lost}</em></li>)}</ul></>}

  <h2 className="u-h">Organizações na Ascensão</h2>
  <ul className="u-table">{table.map((r,i)=><li key={r.id} className={r.me?'me':''}><span>{r.np===null?'·':i+1}</span><div>{r.name}<br/><small className="u-sub">{r.rank===null?`Em classificação · ${r.placed} de ${PLACEMENT_OPPONENTS.length}`:RANKS[r.rank][0]}</small></div><em>{r.np===null?'':np(r.np)}</em></li>)}</ul>

  <details><summary className="u-link">As 21 classificações</summary><ul className="u-table">{RANKS.map(([name,entry],i)=><li key={name} className={i===n.rank?'me':''}><span>{i+1}</span>{name}<em>{np(entry)}</em></li>)}</ul></details>
  <p className="u-sub">Temporada semestral, com reinício parcial em julho e janeiro. Adversários são virtuais e o resultado vem de uma simulação própria da Ranked, sem o motor das partidas oficiais.</p>
 </section>;
}
