'use client';
import {dm} from '../../lib/b3/calendar';
import type {Go,Goal,Journey} from '../../lib/b3/journey';
import {TRIAL_NAME,trialScore} from '../../lib/b3/trial';
import type {Trial} from '../../lib/b3/trial';

/** Jornada do Treinador (Umbra). Read-only: milestones come from the career already recorded and give no reward. */
const GO:Record<Go,string>={trial:'Jogar agora',training:'Ir ao treinamento',scrim:'Marcar partida',match:'Ver próxima partida',competitions:'Ver competição'};
const MARK:Record<Goal['state'],[string,string]>={done:['✓','Concluído'],open:['','Em aberto'],missed:['–','Não alcançado']};
const Bar=({j}:{j:Journey})=><div className="u-bar u-jr-bar" role="progressbar" aria-label="Marcos da Jornada do Treinador" aria-valuemin={0} aria-valuemax={j.total} aria-valuenow={j.done}><div style={{width:`${j.done/j.total*100}%`}}/></div>;

export function JourneyCard({j,onOpen,onGo}:{j:Journey;onOpen:()=>void;onGo:(g:Go)=>void}){
 const [now,...rest]=j.next;
 return <section className="u-glass u-journey" aria-labelledby="u-jr-t">
  <div className="u-rowb"><h2 id="u-jr-t" className="u-h">Jornada do Treinador</h2><span className="u-sub">{j.done} de {j.total} marcos</span></div>
  <Bar j={j}/>
  <div className="u-jr-now">
   {now?<><div><small>Próximo marco</small><b>{now.title}</b><p>{now.text}</p></div>{now.go&&<button className="u-btn u-primary" onClick={()=>onGo(now.go!)}>{GO[now.go]}</button>}</>:<div><small>Jornada</small><b>Sem marcos em aberto</b><p>Veja tudo o que você fez nesta First Journey.</p></div>}
  </div>
  {rest.length>0&&<p className="u-sub">Depois: {rest.slice(0,2).map(g=>g.title).join(' · ')}</p>}
  <button className="u-link" onClick={onOpen}>Ver a jornada completa →</button>
 </section>;
}
export function JourneyView({j,trial,nameOf,onGo,onClose}:{j:Journey;trial:Trial|null;nameOf:(id:string)=>string;onGo:(g:Go)=>void;onClose:()=>void}){
 const c=j.coach,facts:[string,string][]=[['Séries oficiais',`${c.series[0]}V · ${c.series[1]}D`],['Mapas oficiais',`${c.maps[0]}V · ${c.maps[1]}D`],['Rounds comandados',`${c.rounds}`],['Maior sequência de vitórias',`${c.streak}`],['Pontos ganhos pelos atletas',`${c.points}`]];
 const s=trial?trialScore(trial):null;
 return <section className="u-glass u-locked u-jr" aria-labelledby="u-jv">
  <div className="u-rowb"><h1 id="u-jv" className="u-h1">Jornada do Treinador</h1><button className="u-btn" onClick={onClose}>Fechar</button></div>
  <p className="u-sub">{j.done} de {j.total} marcos. São um registro da sua carreira e não dão prêmios nem vantagem.</p><Bar j={j}/>
  <ul className="u-facts2">{facts.map(([l,v])=><li key={l}><small>{l}</small><b>{v}</b></li>)}</ul>
  <div className="u-jr-chapters">{j.chapters.map(ch=><section key={ch.id} aria-labelledby={`jr-${ch.id}`}>
   <h2 id={`jr-${ch.id}`} className="u-h">{ch.title}</h2>
   <ul className="u-jr-list">{ch.goals.map((g,i)=><li key={g.id} className={g.state}><i aria-hidden="true">{MARK[g.state][0]}</i><div><b>{g.title}</b><p>{g.text}</p><small>{g.state==='open'?'':MARK[g.state][1]}{g.day?` · ${dm(g.day)}`:''}{g.id==='prova'&&s?` · ${s.mine}–${s.opp} contra ${nameOf(trial!.rival)}`:''}</small>
    {g.state==='open'&&g.go&&!ch.goals.slice(0,i).some(x=>x.state==='open'&&x.go===g.go)&&<button className="u-link" onClick={()=>onGo(g.go!)}>{GO[g.go]} →</button>}{g.id==='prova'&&g.state==='done'&&<button className="u-link" aria-label={`Jogar de novo: ${TRIAL_NAME}`} onClick={()=>onGo('trial')}>Jogar de novo →</button>}</div></li>)}</ul>
  </section>)}</div>
 </section>;
}
