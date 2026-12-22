'use client';
import {useState} from 'react';
import type {ReactNode} from 'react';
import {PRINCIPALS,fixedPayments,fixedRevenue} from '../../lib/b3/commercial';
import type {SponsorId} from '../../lib/b3/commercial';
import {totalCost} from '../../lib/b3/finance';
import type {Finance} from '../../lib/b3/finance';
import './central.css';

/** Founding offers (TTT-SP-09): shown once, after the roster is hired, in the Umbra style of board 06.01. */
const fmt=(n:number)=>n.toLocaleString('pt-BR');
export default function SponsorFounding({finance,orgName,busy,failure,onChoose,reset}:{finance:Finance;orgName:string;busy:boolean;failure:string;onChoose:(c:SponsorId|'none')=>void;reset:ReactNode}){
 const [picked,setPicked]=useState<SponsorId|'none'|null>(null);
 const [confirming,setConfirming]=useState(false);
 const brand=PRINCIPALS.find(b=>b.id===picked)??null,cost=totalCost(finance),fixed=brand?fixedRevenue(brand.id):0;
 const pick=(c:SponsorId|'none')=>{setPicked(c);setConfirming(false);};
 const rows=[
  ['Mensalidade',brand?`${fmt(brand.monthly)} cr`:'—'],
  ['Receita fixa garantida',picked?`${fmt(fixed)} cr`:'—'],
  ['Parcelas',brand?fixedPayments(brand.id).map(p=>`${p.label}: ${fmt(p.amount)}`).join(' · '):'—'],
  ['Bônus por série oficial vencida',brand?(brand.winBonus?`${fmt(brand.winBonus)} cr (ainda não é pago nesta versão)`:'Sem bônus'):'—'],
  ['Saldo projetado sem bônus',picked?`${fmt(finance.capital-cost+fixed)} cr`:'—'],
 ];
 return <div className="u-app u-found"><div className="u-fh">
  <div className="u-fh-head"><h1>Patrocinador principal</h1></div>
  <section className="u-glass u-found-sum" aria-label="Projeção da organização">
   <p><b>{orgName}</b>, a escolha vale para toda a First Journey: sem troca, adiantamento ou rescisão.</p>
   <dl><div><dt>Capital inicial</dt><dd>{fmt(finance.capital)} cr</dd></div><div><dt>Salários até 12/03</dt><dd>−{fmt(cost)} cr</dd></div><div><dt>Saldo sem patrocínio</dt><dd className={finance.capital<cost?'u-neg':''}>{finance.capital<cost?'−':''}{fmt(Math.abs(finance.capital-cost))} cr</dd></div></dl>
  </section>
  {failure&&<p className="b3-err" role="alert">{failure}</p>}
  <div className="u-fh-sp-main">
   <section className="u-glass u-fh-offers" aria-labelledby="fd-off">
    <h2 id="fd-off">Propostas fundadoras</h2>
    <ul>{PRINCIPALS.map(b=><li key={b.id}><button aria-pressed={b.id===picked} onClick={()=>pick(b.id)}><strong>{b.name}</strong><b>{fmt(b.monthly)} cr/mês{b.winBonus?` + ${fmt(b.winBonus)} por vitória`:''}</b><small>{b.profile} · {b.segment}</small></button></li>)}</ul>
    <button className="u-btn" aria-pressed={picked==='none'} onClick={()=>pick('none')}>Seguir sem patrocinador principal</button>
   </section>
   <section className="u-glass u-fh-detail" aria-labelledby="fd-det" aria-live="polite">
    <h2 id="fd-det">Detalhes</h2>
    <div className="u-fh-brand">{brand?brand.name:picked==='none'?'Sem patrocinador principal':'Selecione uma proposta'}</div>
    <dl>{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    {!confirming?<button className="u-btn u-primary" disabled={!picked||busy} onClick={()=>setConfirming(true)}>{picked==='none'?'Recusar as três propostas':'Aceitar proposta →'}</button>:
     <div className="u-found-confirm" role="group" aria-label="Confirmar escolha">
      <p>{picked==='none'?'Recusar todas? Não haverá novo patrocinador principal nesta jornada.':`Assinar com ${brand!.name}? A escolha é definitiva.`}</p>
      <button className="u-btn u-primary" disabled={busy} onClick={()=>onChoose(picked!)}>{busy?'Gravando…':'Confirmar'}</button>
      <button className="u-btn" disabled={busy} onClick={()=>setConfirming(false)}>Voltar</button>
     </div>}
   </section>
  </div>
  <div className="u-found-reset">{reset}</div>
 </div></div>;
}
