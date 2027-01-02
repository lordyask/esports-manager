'use client';
import {improvised} from '../../lib/b3/engine-adapter';
import {agentName} from '../../lib/agent-names';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ATTRIBUTES,ROLES,ROSTER_SIZE,familiarAgents,ovr,ovrShown,profileOf} from '../../lib/b3/athletes';
import type {Athlete,Role} from '../../lib/b3/athletes';
import {CATALOG,athleteById} from '../../lib/b3/catalog';
import {flag} from '../../lib/b3/countries';
import {coverage,marketFor,rosterProblem} from '../../lib/b3/market';
import type {Organization} from '../../lib/b3/organization';
import {AthleteDetail} from './athlete-detail';
import type {AthleteCareer} from '../../lib/b3/history';
import {ECONOMY,bandOf,dayMonth,projectAi,projectRoster,salaryOf} from '../../lib/b3/economy';
import type {Projection} from '../../lib/b3/economy';
import {status,totalCost} from '../../lib/b3/finance';
import type {Finance} from '../../lib/b3/finance';

const cr=(n:number)=>`${n.toLocaleString('pt-BR')} cr`;
const money=ECONOMY.mode==='budget';

const ABBR=['Mira','Mov','Pos','Leit','Util','Com','Disc','Emo'];
type Filter='all'|'igl'|Role;
type Sort='ovr'|'potential'|'age'|'nick'|'salary'|`a${number}`;
const SORTS:{id:Sort;label:string}[]=[{id:'ovr',label:'OVR'},{id:'potential',label:'Potencial'},{id:'age',label:'Idade (mais jovem)'},{id:'nick',label:'Nick (A–Z)'},...(money?[{id:'salary' as Sort,label:'Salário mensal'}]:[]),...ATTRIBUTES.map((l,i)=>({id:`a${i}` as Sort,label:l}))];
const value=(a:Athlete,s:Sort)=>s==='ovr'?ovr(a):s==='potential'?a.potential:s==='age'?a.age:s==='nick'?0:s==='salary'?salaryOf(a):a.attrs[Number(s.slice(1))];

function Ath({a,selected,disabled,onToggle,onDetail}:{a:Athlete;selected?:boolean;disabled?:boolean;onToggle?:()=>void;onDetail:()=>void}){
 const p=profileOf(a.attrs);
 const body=<>
  <span className="b3-ath-head">
   <span className="b3-ath-ovr"><b>{ovrShown(a)}</b><small>OVR</small></span>
   <span className="b3-ath-id"><strong>{a.nick}{a.igl&&<em className="b3-igl" title="Responsabilidade adicional de IGL">IGL</em>}</strong><small>{a.name}</small><small><span aria-hidden="true">{flag(a.iso)}</span> {a.country} · {a.age} anos</small></span>
  </span>
  <span className="b3-ath-meta"><span className="b3-role">{a.role}</span><span>Pot. {a.potential}</span>{money&&<span className="b3-salary" title={bandOf(salaryOf(a))}>{cr(salaryOf(a))}/mês</span>}<span title={p.near.length?`Próximo de: ${p.near.join(', ')}`:undefined}>{p.label}</span></span>
  <span className="b3-agents" title="Agentes familiares: principal, segundo e terceiro"><i>Agentes</i>{familiarAgents(a).map((g,i)=><span key={g} className={i===0?'main':''}>{agentName(g)}</span>)}</span>
  <span className="b3-attrs">{a.attrs.map((v,i)=><span key={i}><i>{ABBR[i]}</i><span className="b3-bar"><span style={{width:`${v}%`}}/></span><b>{v}</b></span>)}</span>
  {onToggle&&<span className="b3-ath-pick">{selected?'Escolhido ✓':disabled?'Elenco completo':'Escolher'}</span>}
 </>;
 return <div className={`b3-ath${selected?' chosen':''}`}>
  {onToggle
   ?<button type="button" className="b3-ath-main" aria-pressed={selected} disabled={disabled&&!selected} aria-label={`${a.nick}, ${a.role}${a.igl?', IGL':''}, OVR ${ovrShown(a)}, potencial ${a.potential}${money?`, salário ${salaryOf(a)} créditos por mês`:''}`} onClick={onToggle}>{body}</button>
   :<div className="b3-ath-main" role="group" aria-label={`${a.nick}, ${a.role}`}>{body}</div>}
  <button type="button" className="b3-ath-detail" aria-label={`Detalhar ${a.nick}`} onClick={onDetail}>Detalhar</button>
 </div>;
}

const Notice=()=><p className="b3-note" role="note"><b>{CATALOG.label}.</b> Estes atletas são provisórios para o playtest e serão substituídos pelo catálogo oficial.</p>;

const SIGN:Record<string,string>={A:'b3-pf-a',B:'b3-pf-b',C:'b3-pf-c',D:'b3-pf-d'};
/** Contract projection without revenues. Informative: the profile gives no advantage or penalty, and a deficit never blocks the roster. */
function Summary({p,compact}:{p:Projection;compact?:boolean}){
 return <div className="b3-fin" role="group" aria-label="Projeção financeira do elenco">
  <span className={`b3-profile ${SIGN[p.profile.id]}`} title="Perfil financeiro informativo: não concede vantagens nem penalidades">{p.profile.id} · {p.profile.label}</span>
  <span>Folha <b>{cr(p.payroll)}</b>/mês</span>
  {compact?<span><b>{p.percent.toLocaleString('pt-BR')}%</b> do capital</span>:<span>Custo contratual <b>{cr(p.cost)}</b> ({p.percent.toLocaleString('pt-BR')}% do capital)</span>}
  {!compact&&<span>Capital inicial <b>{cr(ECONOMY.capital)}</b></span>}
  <span className={p.balance<0?'b3-neg':''}>Saldo projetado{compact?'':' sem receitas'} <b>{cr(p.balance)}</b></span>
  {!compact&&p.extraRevenue>0&&<span className="b3-neg">Receita adicional necessária <b>{cr(p.extraRevenue)}</b></span>}
 </div>;
}
const Alerts=({p}:{p:Projection})=>p.alerts.length?<ul className="b3-alerts" role="status">{p.alerts.map(t=><li key={t}>{t}</li>)}</ul>:null;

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
 const cov=coverage(picks),proj=useMemo(()=>projectRoster(picks),[picks.map(a=>a.id).join()]);

 if(stage==='review')return <section className="b3-wizard" aria-labelledby="mk-title">
  <p className="b3-eyebrow">02/01 · Mercado fundador</p>
  <h1 id="mk-title" ref={h1} tabIndex={-1}>Revisar elenco</h1>
  <Notice/>
  {failure&&<p className="b3-err" role="alert">{failure}</p>}
  <div className="b3-tablewrap"><table className="b3-compare"><caption className="b3-muted">Comparação dos {ROSTER_SIZE} titulares escolhidos</caption>
   <thead><tr><th scope="col">Atleta</th><th scope="col">Função</th><th scope="col">OVR</th><th scope="col">Pot.</th>{money&&<th scope="col">Salário/mês</th>}{ABBR.map((l,i)=><th key={l} scope="col"><abbr title={ATTRIBUTES[i]}>{l}</abbr></th>)}</tr></thead>
   <tbody>{picks.map(a=><tr key={a.id}><th scope="row">{a.nick}{a.igl&&<em className="b3-igl">IGL</em>}</th><td>{a.role}</td><td>{ovrShown(a)}</td><td>{a.potential}</td>{money&&<td>{salaryOf(a).toLocaleString('pt-BR')}</td>}{a.attrs.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table></div>
  {money&&<><Summary p={proj}/><Alerts p={proj}/>
   <details className="b3-ai"><summary>Fluxo de caixa nas datas de pagamento (sem receitas)</summary><ul>{proj.cashflow.map(c=><li key={c.date} className={c.cash<0?'b3-neg':''}>{c.label}: caixa {cr(c.cash)}</li>)}</ul>
    <p className="b3-muted b3-small">Contrato de {dayMonth(ECONOMY.player.start)} a {dayMonth(ECONOMY.player.end)}; sem taxas de transferência ou luvas. Salários fixos durante o contrato. Nenhuma outra despesa foi definida.</p></details></>}
  <p className="b3-muted b3-small">Mira · Mov = Movimentação · Pos = Posicionamento · Leit = Leitura · Util = Utilitários · Com = Comunicação · Disc = Disciplina · Emo = Emocional. Para ver o que cada atributo afeta, use Detalhar no mercado.</p>
  <p className="b3-muted">{cov.missing.length?`Funções preferenciais sem titular: ${cov.missing.join(', ')}. `:'Todas as funções preferenciais estão cobertas. '}{cov.igl?`${cov.igl} atleta(s) com responsabilidade de IGL.`:'Nenhum atleta com responsabilidade de IGL.'} Isto é informativo: você pode montar o elenco como quiser.</p>
  {!problem&&improvised(picks).map(e=><p key={e.athlete.id} className="b3-warn" role="note"><b>Atenção:</b> estes cinco atletas não conhecem cinco agentes diferentes. {e.athlete.nick} vai jogar com {agentName(e.agent)}, que não conhece (familiaridade 10 de 100), e rende menos em todas as partidas.</p>)}
  <div className="b3-footer">
   <button className="b3-secondary" disabled={busy} onClick={()=>setStage('pick')}>Voltar ao mercado</button>
   <button className="b3-primary" disabled={busy||!!problem} onClick={onConfirm}>{busy?'Confirmando…':'Confirmar elenco'}</button>
  </div>
 </section>;

 return <section className="b3-market" aria-labelledby="mk-title">
  <p className="b3-eyebrow">02/01 · Mercado fundador</p>
  <h1 id="mk-title" ref={h1} tabIndex={-1}>Escolha seus {ROSTER_SIZE} titulares</h1>
  <p className="b3-muted">{free.length} atletas disponíveis, compartilhados entre North e South, e você escolhe antes de qualquer organização. {money?`Capital inicial de ${cr(ECONOMY.capital)}, sem teto salarial. O déficit projetado não impede a formação do elenco.`:'Sem orçamento nesta versão.'}</p>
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
    {money&&selection.length>0&&<Summary p={proj} compact/>}
    <span className="b3-chips">{picks.map(a=><button key={a.id} type="button" className="b3-chip" aria-label={`Remover ${a.nick}`} onClick={()=>toggle(a.id)}>{a.nick} ✕</button>)}</span></div>
   <div className="b3-row" style={{margin:0}}>
    {selection.length>0&&<button className="b3-secondary" onClick={()=>onChange([])}>Limpar</button>}
    <button className="b3-primary" disabled={!!problem} onClick={()=>setStage('review')}>{problem?`Faltam ${ROSTER_SIZE-selection.length}`:'Revisar elenco'}</button>
   </div>
  </div>
 </section>;
}

export function Roster({ids,view=a=>a,career,nameOf}:{ids:string[];view?:(a:Athlete)=>Athlete;career?:(id:string)=>AthleteCareer;nameOf?:(id:string)=>string}){
 const [detail,setDetail]=useState<string|null>(null);
 const picks=ids.map(id=>athleteById(id)!).filter(Boolean).map(view),cov=coverage(picks);
 return <section className="b3-card b3-roster" aria-labelledby="roster-title">
  <h2 id="roster-title">Elenco titular</h2>
  <p className="b3-muted">{cov.missing.length?`Funções sem titular: ${cov.missing.join(', ')}. `:'Todas as funções preferenciais cobertas. '}{cov.igl?`${cov.igl} com responsabilidade de IGL. `:''}{CATALOG.label}.</p>
  <div className="b3-aths">{picks.map(a=><Ath key={a.id} a={a} onDetail={()=>setDetail(a.id)}/>)}</div>
  {detail&&athleteById(detail)&&<AthleteDetail a={view(athleteById(detail)!)} career={career?.(detail)} nameOf={nameOf} onClose={()=>setDetail(null)}/>}
 </section>;
}

/** Financial state of the organization after hiring: balance, contracts and ledger. */
export function FinancePanel({finance}:{finance:Finance}){
 const st=status(finance),cost=totalCost(finance),payroll=finance.contracts.reduce((n,c)=>n+c.salary,0);
 const pct=Math.round(cost*1000/finance.capital)/10;
 return <section className="b3-card b3-roster" aria-labelledby="fin-title">
  <h2 id="fin-title">Finanças</h2>
  <div className="b3-fin"><span>Capital inicial <b>{cr(finance.capital)}</b></span><span>Saldo <b>{cr(st.balance)}</b></span><span>Folha <b>{cr(payroll)}</b>/mês</span>
   <span>Custo contratual <b>{cr(cost)}</b> ({pct.toLocaleString('pt-BR')}%)</span><span>A pagar <b>{cr(st.due)}</b></span><span className={st.available<0?'b3-neg':''}>Disponível após contratos <b>{cr(st.available)}</b></span></div>
  {st.insufficient?<p className="b3-err" role="status">Caixa insuficiente: novos compromissos voluntários estão bloqueados. Contratos existentes e participações obrigatórias são preservados.</p>
   :st.available<0&&<p className="b3-alerts" role="status">Alerta: os salários futuros superam o caixa atual (déficit projetado sem receitas). Operações voluntárias que o caixa disponível paga continuam permitidas.</p>}
  <p className="b3-muted b3-small">Pagamentos de 31/01, 28/02 e 12/03. O calendário jogável ainda não processa pagamentos nesta versão; a lógica está testada isoladamente.</p>
  <details className="b3-ai"><summary>Extrato ({finance.ledger.length} movimentações)</summary><ul>{finance.ledger.map(e=><li key={e.id}>{dayMonth(e.date)} · {e.memo}{e.athlete?` · ${athleteById(e.athlete)?.nick??e.athlete}`:''}: <b>{cr(e.amount)}</b></li>)}</ul></details>
 </section>;
}
