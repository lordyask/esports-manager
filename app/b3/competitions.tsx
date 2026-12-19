'use client';
import {useState} from 'react';
import {CONFERENCES} from '../../lib/b3/countries';
import type {Conference} from '../../lib/b3/countries';
import type {Organization} from '../../lib/b3/organization';
import {CLASSES,athleteRanking,conferenceTable} from '../../lib/b3/competitions';
import {ROLES} from '../../lib/b3/athletes';
import {dm} from '../../lib/b3/calendar';
import type {Clock} from '../../lib/b3/clock';
import {fixtures,standings} from '../../lib/b3/standings';
import type {Competition} from '../../lib/b3/standings';
import {FOUNDERS,replacedSlot} from '../../lib/b3/organization';

type Sec='challenger'|'interconf'|'opcionais'|'ranked'|'atletas';
const SECS:{id:Sec;label:string}[]=[{id:'challenger',label:'Challenger League'},{id:'interconf',label:'Masters e Rivals'},{id:'opcionais',label:'Torneios opcionais'},{id:'ranked',label:'Ranked · Ascensão Nexus'},{id:'atletas',label:'Ranking de atletas'}];
const f1=(n:number)=>n.toFixed(1).replace('.',',');

/** Competições (consulta). Real: formato, datas, participantes e OVR. Sem resultados, pontos ou NP: eles só existem quando as partidas forem simuladas. */
export function Competitions({org,roster,clock,competition,onClose}:{org:Organization;roster:string[];clock:Clock;competition:Competition;onClose:()=>void}){
 const [sec,setSec]=useState<Sec>('challenger');
 const [conf,setConf]=useState<Conference>(org.conference);
 const [role,setRole]=useState('');
 const table=conferenceTable(conf,org,roster),rank=athleteRanking(org,roster).filter(r=>!role||r.role===role);
 const mineIdx=rank.findIndex(r=>r.me);
 return <section className="u-glass u-locked" aria-labelledby="u-cp">
  <div className="u-rowb"><h1 id="u-cp" className="u-h1">Competições</h1><button className="u-btn" onClick={onClose}>Fechar</button></div>
  <div role="tablist" aria-label="Competições" className="u-opts">{SECS.map(s=><button key={s.id} role="tab" aria-selected={sec===s.id} className={`u-opt${sec===s.id?' on':''}`} onClick={()=>setSec(s.id)}>{s.label}</button>)}</div>

  {sec==='challenger'&&(()=>{
   const myId=replacedSlot(org.conference),nameOf=(id:string)=>id===myId?org.name:FOUNDERS.find(f=>f.slot===id)?.name??id;
   const mine=competition.results.filter(r=>r.conf===conf),sport=standings(conf,competition.results),conf1=competition.confirmed[conf];
   const byId=new Map(competition.results.map(r=>[r.id,r]));
   return <>
   <p className="u-sub">Fase regional obrigatória. Duas ligas de seis equipes, turno único em 5 rodadas (15, 18, 21, 24 e 27/01), séries BO3 na Doca V2 (formato candidato). Top 3 vai à Masters; 4º a 6º vão à Rivals. Todos permanecem no Tier 3.</p>
   <div role="radiogroup" aria-label="Conferência" className="u-opts">{(['north','south'] as const).map(c=><button key={c} role="radio" aria-checked={conf===c} className={`u-opt${conf===c?' on':''}`} onClick={()=>setConf(c)}>{CONFERENCES[c].name}{org.conference===c?' · sua conferência':''}</button>)}</div>
   <h2 className="u-h">Classificação esportiva</h2>
   <div className="u-scroll"><table className="u-tbl"><caption className="u-sub">{mine.length?`${mine.length} de 15 séries disputadas${conf1?' · confirmada em 28/01':''}`:'Nenhuma série disputada ainda'}. * posição compartilhada.</caption><thead><tr><th scope="col">#</th><th scope="col">Organização</th><th scope="col">S</th><th scope="col">V</th><th scope="col">D</th><th scope="col">Mapas</th><th scope="col">Rounds</th><th scope="col">Destino</th></tr></thead><tbody>
    {sport.map(r=><tr key={r.id} className={r.id===myId?'u-me':''}><td>{mine.length?(r.tied?`${r.rank}*`:r.rank):'–'}</td><th scope="row">{nameOf(r.id)}{r.id===myId?' · você':''}</th><td>{r.played}</td><td>{r.wins}</td><td>{r.losses}</td><td>{r.mapsFor}-{r.mapsAgainst}</td><td>{r.roundsFor}-{r.roundsAgainst}</td><td>{conf1?(conf1.masters.includes(r.id)?'Masters':'Rivals'):'–'}</td></tr>)}</tbody></table></div>
   <p className="u-sub">Critério (CMP-001 v0.2): vitórias em séries, confronto direto, saldo de mapas, saldo de rounds e percentual de rounds. Empate que sobrevive a tudo vira posição compartilhada, sem sorteio e sem regra oficial de desempate adicional.</p>
   <h2 className="u-h">Confrontos</h2>
   <ul className="u-events">{fixtures(conf).map(f=>{const r=byId.get(f.id);return <li key={f.id}><b>{f.round}ª rodada · {dm(f.day)}</b><span>{nameOf(f.a)} × {nameOf(f.b)}{r?` · ${r.maps.map(m=>`${m.a}-${m.b}`).join(', ')}`:''}</span><em>{r?`${r.maps.filter(m=>m.a>m.b).length}–${r.maps.filter(m=>m.b>m.a).length}`:'a jogar'}</em></li>;})}</ul>
   <h2 className="u-h">Ranking de força (não é classificação)</h2>
   <div className="u-scroll"><table className="u-tbl"><caption className="u-sub">OVR médio dos titulares. Mede força do elenco, não resultado esportivo.</caption><thead><tr><th scope="col">#</th><th scope="col">Organização</th><th scope="col">OVR médio</th></tr></thead><tbody>
    {table.map((r,i)=><tr key={r.key} className={r.me?'u-me':''}><td>{i+1}</td><th scope="row">{r.name}{r.me?' · você':''}</th><td>{f1(r.ovr)}</td></tr>)}</tbody></table></div>
   </>;})()}

  {sec==='interconf'&&<>
   <p className="u-sub">Dois eventos obrigatórios independentes, seis equipes cada (três North e três South). Cada organização disputa exatamente um deles.</p>
   <ul className="u-cards"><li><b>Masters</b><small>Posições 1 a 3 de cada conferência (seeds 1 a 3).</small></li><li><b>Rivals</b><small>Posições 4 a 6 de cada conferência (renumeradas 1 a 3).</small></li></ul>
   <ul className="u-events"><li><b>{dm(38)} · Rodada 1</b><span>S1×N3, S2×N2, S3×N1</span><em>oficial</em></li><li><b>{dm(45)} · Rodada 2</b><span>S1×N2, S2×N1, S3×N3</span><em>oficial</em></li><li><b>{dm(52)} · Rodada 3</b><span>S1×N1, S2×N3, S3×N2</span><em>oficial</em></li><li><b>{dm(63)} · Semifinais</b><span>1º×4º e 2º×3º. Top 4 da tabela única.</span><em>classificados</em></li><li><b>{dm(66)} · Final</b><span>Vencedores das semifinais. Sem disputa de terceiro lugar.</span><em>classificados</em></li></ul>
   <p className="u-sub">Os seeds só existem após a confirmação das classificações em {dm(28)}. Os adversários são conhecidos nessa data.</p>
  </>}

  {sec==='opcionais'&&<>
   <p className="u-sub">Inscrição voluntária. Parâmetros experimentais, ainda sem inscrição no jogo. Prêmios e taxas não estão definidos.</p>
   <ul className="u-cards"><li><b>Community Cup</b><small>Eliminação simples, preferencialmente 8 equipes. BO1 até a semifinal, final BO3. Inscrição 02 a 07/02, jogos em 09, 11 e 12/02.</small></li><li><b>Cash Cup</b><small>Dois grupos, top 2 de cada, semifinais cruzadas e final BO3. Inscrição 16 a 21/02, jogos em 23, 24, 26 e 28/02 e 02/03.</small></li></ul>
  </>}

  {sec==='ranked'&&<>
   <p className="u-sub">Ascensão Nexus (Modelo D): ranking local de 12 organizações por NP. A organização começa sem NP: ele só existe depois do Placement (5 séries MD5) e das partidas ranqueadas.</p>
   <div className="u-scroll"><table className="u-tbl"><caption className="u-sub">Ranking de organizações</caption><thead><tr><th scope="col">#</th><th scope="col">Organização</th><th scope="col">NP</th><th scope="col">Classe</th></tr></thead><tbody>
    <tr className="u-me"><td>–</td><th scope="row">{org.name} · você</th><td>–</td><td>Placement pendente</td></tr>
    <tr><td colSpan={4} className="u-sub">As outras 11 organizações entram no ranking quando o Placement for ativado. Nenhum NP é exibido antes disso.</td></tr></tbody></table></div>
   <h2 className="u-h">Classes e NP de entrada</h2>
   <ul className="u-classes">{CLASSES.map(c=><li key={c.name}><b>{c.name}</b><small>{c.np.toLocaleString('pt-BR')}+</small></li>)}</ul>
  </>}

  {sec==='atletas'&&<>
   <p className="u-sub">Atletas das 12 organizações ordenados por OVR. Estatísticas de partida (K/D, vitórias) aparecem quando houver partidas.</p>
   <label className="u-sub">Função <select value={role} onChange={e=>setRole(e.target.value)} className="u-select"><option value="">Todas</option>{ROLES.map(r=><option key={r} value={r}>{r}</option>)}</select></label>
   {mineIdx>=0&&<p className="u-sub">Seu melhor atleta nesta lista está em {mineIdx+1}º lugar.</p>}
   <div className="u-scroll"><table className="u-tbl"><caption className="u-sub">Ranking por OVR · {rank.length} atletas</caption><thead><tr><th scope="col">#</th><th scope="col">Atleta</th><th scope="col">Função</th><th scope="col">Organização</th><th scope="col">OVR</th></tr></thead><tbody>
    {rank.slice(0,20).map((r,i)=><tr key={r.id} className={r.me?'u-me':''}><td>{i+1}</td><th scope="row">{r.nick}</th><td>{r.role}</td><td>{r.club}</td><td>{Math.round(r.ovr)}</td></tr>)}</tbody></table></div>
   {rank.length>20&&<p className="u-sub">Mostrando os 20 primeiros.</p>}
  </>}
 </section>;
}
