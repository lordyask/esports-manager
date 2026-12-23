'use client';
import {useState} from 'react';
import {athleteById} from '../../lib/b3/catalog';
import {dayMonth} from '../../lib/b3/economy';
import {guaranteed,isBonus,principalOf,status,totalCost} from '../../lib/b3/finance';
import {brandOf} from '../../lib/b3/commercial';
import type {Finance} from '../../lib/b3/finance';
import {movements,nextPayment,totals} from '../../lib/b3/finance-view';
import type {Movement} from '../../lib/b3/finance-view';
import {dayOf} from '../../lib/b3/calendar';
import type {Organization} from '../../lib/b3/organization';
import Emblem from './emblem';

/** Financial Hub, Umbra boards 06 to 06.03. Read-only: every number comes from the persisted finance state. */
export type FinView='hub'|'patrocinios'|'folha'|'fluxo';
export type FlowFilter='todas'|'receitas'|'despesas';
/** Shape the commercial system will have to provide. Nothing produces it yet, so both lists below are empty. */
export interface SponsorView {id:string;brand:string;value:string;kind:string;details:{label:string;value:string}[];}
const PROPOSALS:SponsorView[]=[];
/** The signed principal as the screen shows it: received and still guaranteed come from the ledger, never from expectations. */
function contractsOf(f:Finance|null):SponsorView[]{
 const s=f&&principalOf(f);if(!f||!s)return [];
 const b=brandOf(s.brand)!,entries=f.ledger.filter(e=>e.kind==='sponsor'),wins=entries.filter(isBonus),received=entries.reduce((n,e)=>n+e.amount,0),bonus=wins.reduce((n,e)=>n+e.amount,0);
 return [{id:s.brand,brand:b.name,value:`${b.monthly.toLocaleString('pt-BR')} cr/mês`,kind:'Patrocinador principal',details:[
  {label:'Vigência',value:`${dayMonth(s.signed)} a ${dayMonth(s.end)}`},
  {label:'Receita já recebida',value:`${received.toLocaleString('pt-BR')} cr`},
  {label:'Fixo ainda garantido',value:`${guaranteed(f).toLocaleString('pt-BR')} cr`},
  {label:'Bônus por série vencida',value:b.winBonus?`${b.winBonus.toLocaleString('pt-BR')} cr`:'Sem bônus'},
  ...(b.winBonus?[{label:'Bônus já recebidos',value:`${bonus.toLocaleString('pt-BR')} cr (${wins.length} ${wins.length===1?'vitória':'vitórias'})`}]:[]),
 ]}];
}

const fmt=(n:number)=>n.toLocaleString('pt-BR');
const signed=(n:number)=>n>0?`+${fmt(n)}`:n<0?`−${fmt(-n)}`:'0';
const full=(iso:string)=>`${dayMonth(iso)}/${iso.slice(0,4)}`;
const ART={
 patrocinios:'M2 9l4-4 5 3 5-3 4 4-6 7-3-2-3 2zM8 12l3 3M11 10l4 4',
 folha:'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 8h8M8 12h8M8 16h5',
 fluxo:'M6 19v-6M11 19V9M16 19V5M3 20h18',
};
const CARDS:{id:Exclude<FinView,'hub'>;title:string;sub:string}[]=[
 {id:'patrocinios',title:'Patrocínios',sub:'Propostas e contratos comerciais'},
 {id:'folha',title:'Folha salarial',sub:'Remuneração dos atletas'},
 {id:'fluxo',title:'Fluxo de caixa',sub:'Receitas, despesas e extrato'},
];
const Money=({n,big=false}:{n:number;big?:boolean})=><div className={`u-fh-money${big?' big':''}${n<0?' u-neg':''}`}>{n<0?'−':''}{fmt(Math.abs(n))} <small>cr</small></div>;

function Head({title,onBack}:{title:string;onBack?:()=>void}){
 return <div className="u-fh-head">{onBack&&<button className="u-fh-back" onClick={onBack}>← Financial Hub</button>}<h1>{title}</h1></div>;
}

export default function FinancialHub({finance,org,day,view,onView,onCalendar}:{finance:Finance|null;org:Organization;day:number;view:FinView;onView:(v:FinView)=>void;onCalendar:()=>void}){
 const [filter,setFilter]=useState<FlowFilter>('todas');
 const open=(v:FinView,f:FlowFilter='todas')=>{setFilter(f);onView(v);window.scrollTo(0,0);};
 const back=()=>open('hub');
 if(view==='patrocinios')return <Sponsors onBack={back} contracts={contractsOf(finance)}/>;
 if(!finance)return <><Head title="Financial Hub"/><section className="u-glass"><p className="u-sub">Sem estado financeiro nesta carreira.</p></section></>;
 if(view==='folha')return <Payroll finance={finance} onBack={back} onHistory={()=>open('fluxo','despesas')} onCalendar={onCalendar}/>;
 if(view==='fluxo')return <CashFlow finance={finance} org={org} day={day} filter={filter} onFilter={setFilter} onBack={back}/>;
 const t=totals(finance),next=nextPayment(finance),st=status(finance);
 return <div className="u-fh">
  <Head title="Financial Hub"/>
  <div className="u-fh-top">
   <section className="u-glass u-fh-balance" aria-labelledby="fh-bal">
    <h2 id="fh-bal">Saldo disponível da organização</h2><Money n={finance.balance} big/>
    <div className="u-fh-pair"><div><small>Receitas do período</small><b className="in">{signed(t.revenue)} cr</b></div><div><small>Despesas do período</small><b>{signed(-t.expense)} cr</b></div></div>
    {st.insufficient?<p className="b3-err" role="status">Caixa insuficiente: novos compromissos voluntários estão bloqueados. Contratos existentes e participações obrigatórias são preservados.</p>
     :st.available+guaranteed(finance)<0&&<p className="b3-alerts" role="status">Alerta: os salários futuros superam o caixa atual (déficit projetado sem bônus).</p>}
   </section>
   <section className="u-glass u-fh-nextpay" aria-labelledby="fh-next">
    <h2 id="fh-next">Próximo compromisso</h2>
    {next?<><p>Pagamento da folha salarial</p><Money n={next.amount}/><div className="u-fh-line"><span>Data do pagamento: {full(next.date)}</span><button className="u-fh-link" onClick={onCalendar}>Consultar</button></div></>
     :<p>Nenhum pagamento pendente.</p>}
    <button className="u-btn" onClick={()=>open('folha')}>Ver folha salarial →</button>
   </section>
  </div>
  <div className="u-fh-cards">{CARDS.map(c=><section key={c.id} className="u-glass" aria-labelledby={`fh-${c.id}`}>
   <div className="u-fh-art" aria-hidden="true"><svg width="76" height="76" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d={ART[c.id]}/></svg></div>
   <h2 id={`fh-${c.id}`}>{c.title}</h2><p>{c.sub}</p>
   <button className="u-btn u-primary" aria-label={`Acessar ${c.title}`} onClick={()=>open(c.id)}>Acessar →</button>
  </section>)}</div>
 </div>;
}

function Sponsors({onBack,contracts,proposals=PROPOSALS}:{onBack:()=>void;contracts:SponsorView[];proposals?:SponsorView[]}){
 const [picked,setPicked]=useState<string|null>(null);
 const offer=proposals.find(p=>p.id===picked)??null,current=offer??contracts[0]??null;
 const rows=current?.details??['Valor inicial','Bônus por objetivo','Objetivo contratual','Valor total possível'].map(label=>({label,value:'—'}));
 return <div className="u-fh">
  <Head title="Patrocínios" onBack={onBack}/>
  <div className="u-fh-sp-top">
   <section className="u-glass u-fh-current" aria-labelledby="sp-cur">
    <h2 id="sp-cur">{contracts.length>1?'Patrocínios atuais':'Patrocínio atual'}</h2>
    {contracts.length?<ul>{contracts.map(c=><li key={c.id}><b>{c.brand}</b><span>{c.value}</span></li>)}</ul>
     :<div className="u-fh-none"><span aria-hidden="true">+</span><b>Nenhum contrato ativo</b></div>}
   </section>
   <section className="u-glass u-fh-count" aria-labelledby="sp-n">
    <h2 id="sp-n">Propostas disponíveis</h2>
    <div><b>{proposals.length}</b><button className="u-fh-link" disabled>Ver histórico →</button></div>
   </section>
  </div>
  <div className="u-fh-sp-main">
   <section className="u-glass u-fh-offers" aria-labelledby="sp-off">
    <div className="u-rowb"><h2 id="sp-off">Propostas comerciais</h2><button className="u-btn" disabled={proposals.length<2}>Ordenar</button></div>
    {proposals.length?<ul>{proposals.map(p=><li key={p.id}><button aria-pressed={p.id===picked} onClick={()=>setPicked(p.id)}><strong>{p.brand}</strong><b>{p.value}</b><small>{p.kind}</small></button></li>)}</ul>
     :<div className="u-fh-empty" role="status"><b>Nenhuma proposta disponível</b><span>Contratos secundários chegam em uma próxima versão.</span></div>}
   </section>
   <section className="u-glass u-fh-detail" aria-labelledby="sp-det">
    <h2 id="sp-det">{offer||!current?'Detalhes da proposta':'Contrato ativo'}</h2>
    <div className="u-fh-brand">{current?current.brand:'Nenhuma proposta selecionada'}</div>
    <dl>{rows.map(r=><div key={r.label}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}</dl>
    {(offer||!current)&&<><button className="u-btn" disabled>Consultar condições contratuais</button>
    <button className="u-btn u-primary" disabled>Aceitar proposta →</button></>}
   </section>
  </div>
 </div>;
}

function Payroll({finance,onBack,onHistory,onCalendar}:{finance:Finance;onBack:()=>void;onHistory:()=>void;onCalendar:()=>void}){
 const payroll=finance.contracts.reduce((n,c)=>n+c.salary,0),next=nextPayment(finance),st=status(finance);
 const paid=movements(finance).filter(m=>m.kind==='salary').reverse();
 return <div className="u-fh">
  <Head title="Folha salarial" onBack={onBack}/>
  <div className="u-fh-stats">
   <section className="u-glass hl"><h2>Folha mensal</h2><Money n={payroll}/></section>
   <section className="u-glass"><h2>Saldo disponível</h2><Money n={finance.balance}/></section>
   <section className="u-glass"><h2>Atletas contratados</h2><div className="u-fh-money">{finance.contracts.length}</div></section>
  </div>
  <div className="u-fh-pay-main">
   <section className="u-glass" aria-labelledby="pay-t">
    <h2 id="pay-t">Remuneração dos atletas</h2>
    <table className="u-fh-tbl"><thead><tr><th scope="col">Atleta</th><th scope="col">Função</th><th scope="col">Salário mensal</th></tr></thead><tbody>
     {finance.contracts.map(c=>{const a=athleteById(c.athlete);return <tr key={c.athlete}>
      <th scope="row"><span className="u-fh-av" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="36" r="20"/><path d="M12 100C12 74 28 62 50 62S88 74 88 100Z"/></svg></span>{a?.nick??c.athlete}</th>
      <td className="role">{a?.role}</td>
      <td><b>{fmt(c.salary)} cr</b><small>contrato {fmt(c.installments.reduce((n,p)=>n+p.amount,0))} cr</small></td></tr>;})}
    </tbody><tfoot><tr><th scope="row" colSpan={2}>Total mensal</th><td>{fmt(payroll)} cr</td></tr></tfoot></table>
    <p className="u-sub">Custo total dos contratos: {fmt(totalCost(finance))} cr.</p>
   </section>
   <div className="u-fh-side">
    <section className="u-glass" aria-labelledby="pay-n">
     <h2 id="pay-n">Próximo pagamento</h2>
     {next?<><Money n={next.amount}/><div className="u-fh-line"><span>Data prevista: {full(next.date)}</span><button className="u-fh-link" onClick={onCalendar}>Consultar</button></div>
      <div className="u-fh-after"><span>Saldo após pagamento*</span><b className={finance.balance-next.amount<0?'u-neg':''}>{fmt(finance.balance-next.amount)} cr</b></div></>:<p>Todos os pagamentos dos contratos foram realizados.</p>}
     <p className="u-sub">* Sem considerar outras movimentações. Após todos os contratos: {st.available<0?signed(st.available):fmt(st.available)} cr.</p>
    </section>
    <section className="u-glass u-fh-hist" aria-labelledby="pay-h">
     <h2 id="pay-h">Histórico salarial</h2>
     {paid.length?<ul>{paid.slice(0,3).map(m=><li key={m.key}><span>{full(m.date)}</span><b>{signed(m.amount)} cr</b></li>)}</ul>:<p>Nenhum pagamento realizado até agora.</p>}
     <button className="u-btn" onClick={onHistory}>Consultar histórico →</button>
    </section>
   </div>
  </div>
 </div>;
}

const TITLE={capital:'Saldo de abertura',salary:'Pagamento de salários',sponsor:'Receita de patrocínio'} as const;
const PERIODS=[{id:'',label:'Todo o período'},{id:'2027-01',label:'Janeiro'},{id:'2027-02',label:'Fevereiro'},{id:'2027-03',label:'Março'}];
const PAGE=6;

function CashFlow({finance,org,day,filter,onFilter,onBack}:{finance:Finance;org:Organization;day:number;filter:FlowFilter;onFilter:(f:FlowFilter)=>void;onBack:()=>void}){
 const [period,setPeriod]=useState('');
 const [limit,setLimit]=useState(PAGE);
 const all=movements(finance),t=totals(finance);
 const rows=all.filter(m=>(!period||m.date.startsWith(period))&&(filter==='todas'||m.kind!=='capital'&&(filter==='receitas'?m.amount>0:m.amount<0))).reverse();
 return <div className="u-fh">
  <Head title="Fluxo de caixa" onBack={onBack}/>
  <div className="u-fh-flow">
   <section className="u-glass u-fh-treasury" aria-labelledby="cf-t">
    <h2 id="cf-t">Tesouraria do clube</h2>
    <div className="u-fh-club"><Emblem emblem={org.emblem} size={84} label={`Emblema de ${org.name}`}/><b>{org.name}</b></div>
    <small>Saldo atual</small><Money n={finance.balance}/>
    <dl><div><dt>Total de receitas</dt><dd className="in">{signed(t.revenue)} cr</dd></div><div><dt>Total de despesas</dt><dd>{signed(-t.expense)} cr</dd></div></dl>
    <div className="u-fh-result"><small>Resultado financeiro</small><b>{signed(t.result)} cr</b></div>
   </section>
   <section className="u-glass u-fh-ledger" aria-labelledby="cf-x">
    <h2 id="cf-x">Extrato financeiro</h2>
    <div className="u-fh-filters">
     <div role="group" aria-label="Tipo de movimentação">{(['todas','receitas','despesas'] as const).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{setLimit(PAGE);onFilter(f);}}>{f[0].toUpperCase()+f.slice(1)}</button>)}</div>
     <select aria-label="Período" value={period} onChange={e=>{setLimit(PAGE);setPeriod(e.target.value);}}>{PERIODS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select>
    </div>
    {rows.length?<table className="u-fh-tbl u-fh-mov"><thead><tr><th scope="col">Data</th><th scope="col">Movimentação</th><th scope="col">Valor</th><th scope="col">Saldo</th></tr></thead>
     <tbody>{rows.slice(0,limit).map(m=><Row key={m.key} m={m}/>)}</tbody></table>
     :<p className="u-fh-empty">Nenhuma movimentação neste filtro.</p>}
    {rows.length>limit&&<button className="u-fh-link more" onClick={()=>setLimit(l=>l+PAGE)}>Mais movimentações ↓</button>}
   </section>
   <section className="u-glass u-fh-chart" aria-labelledby="cf-g"><h2 id="cf-g">Evolução do caixa</h2><Chart all={all} day={day}/></section>
  </div>
 </div>;
}
function Row({m}:{m:Movement}){
 const capital=m.kind==='capital';
 return <tr><td>{dayMonth(m.date)}</td>
  <th scope="row">{capital?TITLE.capital:<details><summary>{TITLE[m.kind]}</summary><ul>{m.entries.map(e=><li key={e.id}>{e.kind==='sponsor'?`${brandOf(e.brand??'')?.name}${isBonus(e)?' (bônus)':''}`:athleteById(e.athlete??'')?.nick??e.athlete}: {signed(e.amount)} cr</li>)}</ul></details>}</th>
  <td className={!capital&&m.amount>0?'in':''}>{capital?'—':signed(m.amount)}</td><td><b>{fmt(m.balance)}</b></td></tr>;
}
/** Step line of the real balance from day 1 to today. */
function Chart({all,day}:{all:Movement[];day:number}){
 const past=all.filter(m=>dayOf(m.date)<=day),values=past.map(m=>m.balance);
 const max=Math.max(...values,0),min=Math.min(...values,0),span=max-min||1;
 // Today gets its own slot, so a payment made today is still visible as a step.
 const x=(d:number)=>(d-1)/day*1000,y=(v:number)=>10+(max-v)/span*120;
 let path=`M0 ${y(past[0]?.balance??0)}`;
 for(const m of past.slice(1))path+=`H${x(dayOf(m.date))}V${y(m.balance)}`;
 path+='H1000';
 const marks=[...new Set([1,...past.map(m=>dayOf(m.date)),day])];
 return <><svg viewBox="0 0 1000 140" preserveAspectRatio="none" role="img" aria-label={`Saldo do dia 1 ao dia ${day}: de ${fmt(values[0]??0)} para ${fmt(values[values.length-1]??0)} créditos`}>
  {[10,70,130].map(g=><line key={g} x1="0" x2="1000" y1={g} y2={g} className="grid"/>)}
  <path d={`${path}V${y(min)}H0Z`} className="area"/><path d={path} className="line"/></svg>
  <div className="u-fh-axis">{marks.map(d=><span key={d}>D{d}</span>)}</div></>;
}
