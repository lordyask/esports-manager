'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {AGENTS} from '../../src/abilities.ts';
import type {Agent} from '../../src/abilities.ts';
import {ATTACKS,DEFENSES} from '../../src/strategies.ts';
import type {TeamPlan} from '../../src/tactical-types.ts';
import {AGENT_ART,artUrl} from '../../lib/agent-art';
import {agentName} from '../../lib/agent-names';
import {ATTRIBUTES,ROLES,ovrShown} from '../../lib/b3/athletes';
import type {Athlete,Role} from '../../lib/b3/athletes';
import {squad} from '../../lib/b3/series';
import {REPERTORY} from '../../lib/b3/repertory';
import type {Organization} from '../../lib/b3/organization';
import type {Competition} from '../../lib/b3/standings';
import {FOUNDERS,replacedSlot} from '../../lib/b3/organization';
import {effective,energyOf,fatigueOf,masteryOf} from '../../lib/b3/condition';
import type {Condition} from '../../lib/b3/condition';
import {ECONOMY_LABEL,FORM_LENGTH,addTally,attackingNow,buildDossier,clock,createRun,defaultEconomy,defaultSlots,familiarityLabel,familiarityOf,lifeAt,roundNumber,slotsProblem,stepRound} from '../../lib/b3/match-experience';
import type {Dossier,Economy,Replay,Run,Slot} from '../../lib/b3/match-experience';
import DocaMap from './doca-map';
import {AGENTS as ALL_AGENTS} from '../../src/abilities.ts';
import {areas,defensePlacements} from '../../lib/plan-preview';
import type {Placement} from '../../lib/plan-preview';
import './match.css';

/** Match Experience · Umbra (ME-01 … ME-03.01). Wired to the real roster, agents, strategies and Doca V2 map. The match is an exhibition: it is never saved and never changes the competition. */
type View='dossier'|'history'|'locker'|'center';
import TeamLogo,{hasLogo} from './team-logo';
const BASE=process.env.NEXT_PUBLIC_BASE_PATH??'';
const ico={fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round' as const,strokeLinejoin:'round' as const};
const Arrow=({back}:{back?:boolean})=><svg width="18" height="18" viewBox="0 0 24 24" {...ico} aria-hidden="true"><path d={back?'M19 12H5M11 6l-6 6 6 6':'M5 12h14M13 6l6 6-6 6'}/></svg>;
const Chev=()=><svg width="14" height="14" viewBox="0 0 24 24" {...ico} aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>;
const Check=()=><svg width="14" height="14" viewBox="0 0 24 24" {...ico} strokeWidth={3} aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>;
const Lock=()=><svg width="16" height="16" viewBox="0 0 24 24" {...ico} aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>;
const Graph=()=><svg width="18" height="18" viewBox="0 0 24 24" {...ico} aria-hidden="true"><path d="M4 19h16M5 15l4-4 3 3 6-7"/></svg>;
const Person=({size=40}:{size?:number})=><svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#1d1638" stroke="#4a3f6b"/><circle cx="24" cy="19" r="7" fill="#8a76c9" opacity=".8"/><path d="M9 41c2-9 8-12 15-12s13 3 15 12" fill="#8a76c9" opacity=".8"/></svg>;
function Diamond({text,tone,size=96}:{text:string;tone:'mine'|'opp';size?:number}){
 // Only rivals: the manager may pick the same TAG as a founding organization.
 if(tone==='opp'&&hasLogo(text))return <TeamLogo tag={text} size={size} label={text}/>;
 const c=tone==='mine'?['#8B5CF6','#6D28D9']:['#5B8CFF','#1E2A5E'];
 return <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={text} className="me-diamond"><path d="M50 3L97 50 50 97 3 50Z" fill="#141024" stroke={c[0]} strokeWidth="2.5"/><path d="M50 18L82 50 50 82 18 50Z" fill={c[1]}/><text x="50" y="57" textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff" fontFamily="var(--font-sora),sans-serif">{text}</text></svg>;
}
const PRESETS:{name:string;arr:Placement[]|null}[]=[{name:'Padrão da estratégia',arr:null},{name:'2-2-1',arr:['A','A','B','B','mid']},{name:'3-1-1 em A',arr:['A','A','A','B','mid']},{name:'3-1-1 em B',arr:['A','B','B','B','mid']},{name:'1-1-3 Meio',arr:['A','B','mid','mid','mid']},{name:'1-1-3 Galeria',arr:['A','B','gallery','gallery','gallery']}];
const Top=({right,back,label}:{right:string;back?:()=>void;label?:string})=><header className="me-top"><span className="me-brand"><svg width="38" height="38" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 3L97 50 50 97 3 50Z" fill="#141024" stroke="#8B5CF6" strokeWidth="4"/><path d="M50 18L82 50 50 82 18 50Z" fill="#6D28D9"/><text x="50" y="58" textAnchor="middle" fontSize="22" fontWeight="800" fill="#fff" fontFamily="var(--font-sora),sans-serif">3T</text></svg>Towards the top</span>{back?<button className="me-btn me-topback" onClick={back}><Arrow back/> {label??'Voltar'}</button>:<span className="me-eyebrow">{right}</span>}</header>;
const Title=({eyebrow,title,sub}:{eyebrow:string;title:string;sub:string})=><div className="me-title"><span className="me-eyebrow">{eyebrow}</span><h1 tabIndex={-1}>{title}</h1><p>{sub}</p></div>;
const Chips=({form}:{form:boolean[]})=><div className="me-chips" aria-label="Últimos resultados">{Array.from({length:FORM_LENGTH},(_,i)=>{const r=form[i];return <span key={i} className={r===undefined?'':r?'w':'l'}>{r===undefined?'–':r?'V':'D'}</span>;})}</div>;
const Empty=({children,lock}:{children:ReactNode;lock?:boolean})=><div className="me-empty">{lock?<Lock/>:<Graph/>}<span>{children}</span></div>;
const art=(a:Agent,k:'card'|'preview')=>artUrl(AGENT_ART[a][k]);
const AgentImg=({agent,size}:{agent:Agent;size:number})=><img className="me-ag" src={art(agent,'preview')} alt={agentName(agent)} width={size} height={size} loading="lazy"/>;

export interface Props {org:Organization;roster:string[];condition:Condition;oppId:string;competition:Competition;start:'dossier'|'locker';day:number;onExit:()=>void;}
export default function MatchExperience({org,roster,condition,oppId,competition,start,day,onExit}:Props){
 const myId=replacedSlot(org.conference);
 const nameOf=(id:string)=>id===myId?org.name:FOUNDERS.find(f=>f.slot===id)?.name??id;
 const tagOf=(id:string)=>id===myId?org.tag:FOUNDERS.find(f=>f.slot===id)?.tag??id.slice(-2);
 const mine=useMemo(()=>squad(myId,org,roster).map(a=>effective(a,condition)),[myId,org,roster,condition]);
 const theirs=useMemo(()=>squad(oppId,org,roster).map(a=>effective(a,condition)),[oppId,org,roster,condition]);
 const fatigue=(id:string)=>fatigueOf(energyOf(condition,id)),trained=(id:string,agent:string)=>masteryOf(condition,id,agent).up;
 const dossier=useMemo(()=>buildDossier({mineId:myId,oppId,mine,opp:theirs,results:[...competition.results,...competition.cup],nameOf,tagOf}),[myId,oppId,mine,theirs,competition.results,competition.cup]);
 const [view,setView]=useState<View>(start==='locker'?'locker':'dossier');
 const [slots,setSlots]=useState<Slot[]>(()=>defaultSlots(mine));
 const [tab,setTab]=useState<'elenco'|'comparacao'>('elenco');
 const [who,setWho]=useState<{a:Athlete;side:'mine'|'opp'}|null>(null);
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{window.scrollTo(0,0);root.current?.querySelector<HTMLElement>('h1')?.focus({preventScroll:true});},[view]);
 const sub=`Challenger League · Fase de liga · BO3 · Dia ${day}`;
 return <div className="me-root" ref={root}>
  {view==='dossier'&&<><Top right="First Journey" back={onExit} label="Central"/><Title eyebrow="Tactical Dossier" title="Análise do adversário" sub={sub}/><Dossier_ d={dossier} tab={tab} setTab={setTab} open={(a)=>setWho({a,side:'opp'})} toHistory={()=>setView('history')} toLocker={()=>setView('locker')} exit={onExit}/></>}
  {view==='history'&&<><Top right="First Journey" back={()=>setView('dossier')} label="Dossiê"/><Title eyebrow="Tactical Dossier" title="Histórico competitivo" sub="Dossiê do adversário · Challenger League"/><History d={dossier} back={()=>setView('dossier')} next={()=>setView('locker')}/></>}
  {view==='locker'&&<><Top right="First Journey" back={()=>setView('dossier')} label="Análise"/><Title eyebrow="Tactical Locker Room" title="Preparação da partida" sub={sub}/><Locker d={dossier} slots={slots} setSlots={setSlots} open={(a)=>setWho({a,side:'mine'})} back={()=>setView('dossier')} next={()=>setView('center')}/></>}
  {view==='center'&&<MatchCenter key="mc" d={dossier} slots={slots} opp={theirs} oppId={oppId} fatigue={fatigue} trained={trained} back={()=>setView('locker')} exit={onExit}/>}
  {who&&<AthleteModal a={who.a} side={who.side} onClose={()=>setWho(null)}/>}
 </div>;
}

/* ---------- ME-01 + ME-01.01 ---------- */
function Dossier_({d,tab,setTab,open,toHistory,toLocker,exit}:{d:Dossier;tab:'elenco'|'comparacao';setTab:(t:'elenco'|'comparacao')=>void;open:(a:Athlete)=>void;toHistory:()=>void;toLocker:()=>void;exit:()=>void}){
 const [side,setSide]=useState<'atk'|'def'>('atk');
 return <><div className="me-grid me-g-dossier">
  <div className="me-col">
   <section className="me-card me-versus">
    <div className="me-vs-row"><div className="me-club"><Diamond text={d.mine.tag} tone="mine"/><div><h2>{d.mine.name}</h2><span>OVR médio <b>{Math.round(d.mine.ovr)}</b></span></div></div><span className="me-vs" aria-hidden="true">VS</span><div className="me-club r"><div><h2>{d.opp.name}</h2><span>OVR médio <b>{Math.round(d.opp.ovr)}</b></span></div><Diamond text={d.opp.tag} tone="opp"/></div></div>
    <div className="me-vs-foot"><span>Confronto direto: <b>{d.direct.rows.length?`${d.direct.mine}V · ${d.direct.opp}D`:'sem confrontos registrados'}</b></span><span>Forma recente: <b>{d.formOpp.length?d.formOpp.map(x=>x?'V':'D').join(' · '):'sem partidas registradas'}</b></span></div>
   </section>
   <section className="me-card">
    <div className="me-tabs" role="tablist" aria-label="Análise"><button role="tab" aria-selected={tab==='elenco'} className={tab==='elenco'?'on':''} onClick={()=>setTab('elenco')}>Elenco adversário</button><button role="tab" aria-selected={tab==='comparacao'} className={tab==='comparacao'?'on':''} onClick={()=>setTab('comparacao')}>Comparação dos 8 atributos</button></div>
    {tab==='elenco'?<ul className="me-list">{d.opp.team.map(a=>{const ag=[a.main,a.second] as Agent[];return <li key={a.id}><button className="me-row" onClick={()=>open(a)} aria-label={`Ficha de ${a.nick}`}><span className="me-row-id"><Person size={52}/><span><b>{a.nick}</b><small>{a.role}{a.igl?' · IGL':''}</small></span></span><span className="me-ovr"><small>OVR</small> {ovrShown(a)}</span><span className="me-agents">{ag.map(x=><AgentImg key={x} agent={x} size={44}/>)}</span><span className="me-go">Ficha <Chev/></span></button></li>;})}</ul>
    :<div className="me-cmp"><div className="me-cmp-h"><span>{d.mine.name}</span><span className="r">{d.opp.name}</span></div>{ATTRIBUTES.map((n,i)=>{const a=Math.round(d.attrsMine[i]),b=Math.round(d.attrsOpp[i]);return <div className="me-cmp-r" key={n}><b className={a>b?'lead':''}>{a}</b><i className="me-bar mine"><u style={{width:`${a}%`}}/></i><span>{n==='Emocional'?'Controle emocional':n}</span><i className="me-bar opp"><u style={{width:`${b}%`}}/></i><b className={b>a?'lead':''}>{b}</b></div>;})}</div>}
   </section>
  </div>
  <div className="me-col">
   <section className="me-card"><h3 className="me-h">Histórico competitivo</h3><Chips form={d.formOpp}/><p className="me-note">{d.played?`Partidas registradas do adversário: ${d.played}`:'Nenhuma partida registrada ainda.'}</p><button className="me-link" onClick={toHistory}>Consultar histórico <Chev/></button></section>
   <section className="me-card"><h3 className="me-h">Tendências estratégicas</h3><div className="me-seg" role="tablist"><button role="tab" aria-selected={side==='atk'} className={side==='atk'?'on':''} onClick={()=>setSide('atk')}>Ataque</button><button role="tab" aria-selected={side==='def'} className={side==='def'?'on':''} onClick={()=>setSide('def')}>Defesa</button></div><Empty>Dados insuficientes para análise.</Empty></section>
   <section className="me-card"><h3 className="me-h">Inteligência competitiva</h3><div className="me-empty big"><span className="me-eyebrow"><Lock/> Reservado</span><span>Espaço reservado para dados competitivos disponíveis.</span></div></section>
  </div>
 </div>
 <footer className="me-foot"><button className="me-btn" onClick={exit}><Arrow back/> Central de Comando</button><button className="me-btn primary" onClick={toLocker}>Preparar partida <Arrow/></button></footer></>;
}

/* ---------- ME-01.02 individual dossier (also used for own athletes) ---------- */
function AthleteModal({a,side,onClose}:{a:Athlete;side:'mine'|'opp';onClose:()=>void}){
 const btn=useRef<HTMLButtonElement>(null),prev=useRef<Element|null>(null);
 useEffect(()=>{prev.current=document.activeElement;btn.current?.focus();const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>{window.removeEventListener('keydown',k);(prev.current as HTMLElement|null)?.focus?.();};},[onClose]);
 return <div className="me-modal" role="dialog" aria-modal="true" aria-label={`Dossiê individual de ${a.nick}`} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="me-dlg">
  <div className="me-dlg-h"><span className="me-eyebrow">Dossiê individual · {side==='opp'?'organização adversária':'sua organização'}</span><button ref={btn} className="me-x" aria-label="Fechar" onClick={onClose}>×</button></div>
  <div className="me-dlg-g">
   <div className="me-card me-prof"><Person size={120}/><h2>{a.nick}</h2><span className="me-sub">{side==='opp'?'Adversário':'Seu clube'}</span><div className="me-ovrbox"><small>Overall</small><b>{ovrShown(a)}</b></div>
    <div className="me-kv"><span>Função tática</span><b>{a.role}{a.igl?' · IGL':''}</b></div><div className="me-kv"><span>Arquétipo</span><b className="dim"><Lock/> Indisponível</b></div>
    <h3 className="me-eyebrow">Agentes preferenciais</h3><div className="me-prefs">{[a.main,a.second,a.third].map(x=><figure key={x}><img src={art(x as Agent,'preview')} alt={agentName(x)} loading="lazy"/><figcaption>{agentName(x)}</figcaption></figure>)}</div></div>
   <div className="me-col"><section className="me-card"><h3 className="me-h">Atributos disponíveis</h3>{ATTRIBUTES.map((n,i)=><div className="me-attr" key={n}><span>{n==='Emocional'?'Controle emocional':n}</span><i className="me-bar opp"><u style={{width:`${a.attrs[i]}%`}}/></i><b>{a.attrs[i]}</b></div>)}</section>
    <section className="me-card"><h3 className="me-h">Desempenho recente</h3><p className="me-note">Estatísticas públicas das partidas registradas.</p><Empty>Sem dados disponíveis.</Empty></section></div>
  </div>
  <button className="me-link center" onClick={onClose}><Arrow back/> Retornar {side==='opp'?'à análise do adversário':'à preparação'}</button>
 </div></div>;
}

/* ---------- ME-01.03 ---------- */
function History({d,back,next}:{d:Dossier;back:()=>void;next:()=>void}){
 return <><section className="me-card me-hh"><div className="me-club"><Diamond text={d.opp.tag} tone="opp" size={90}/><div><h2>{d.opp.name}</h2><span>OVR médio <b>{Math.round(d.opp.ovr)}</b></span></div></div><div><span className="me-eyebrow">Últimos cinco confrontos</span><Chips form={d.formOpp}/></div></section>
 <div className="me-grid me-g-hist">
  <section className="me-card"><h3 className="me-h">Últimas cinco partidas</h3>{d.lastOpp.length?<ul className="me-list">{d.lastOpp.map(r=><li key={r.id} className={`me-hrow ${r.win?'w':'l'}`}><span className="me-tag">{r.win?'V':'D'}</span><span><b>{d.opp.name} x {r.vs}</b><small>Challenger League · Rodada {r.part}</small></span><strong>{r.score}</strong></li>)}</ul>:<Empty>Nenhuma partida registrada ainda.</Empty>}</section>
  <section className="me-card"><h3 className="me-h">Confrontos diretos</h3>
   <div className="me-score"><div><small>{d.mine.name}</small><b>{d.direct.mine}</b></div><span aria-hidden="true">:</span><div className="r"><small>{d.opp.name}</small><b>{d.direct.opp}</b></div></div>
   {d.direct.rows.length?d.direct.rows.map(r=><div key={r.id} className={`me-drow ${r.win?'w':''}`}><span><b>{r.win?'Vitória do seu clube':'Derrota do seu clube'}</b><small>Rodada {r.part}</small></span><strong>{r.score}</strong></div>):<Empty>Sem confrontos registrados.</Empty>}
   <p className="me-note foot">Total de confrontos registrados: <b>{d.direct.rows.length}</b><br/>Histórico baseado em partidas reais do jogo.</p></section>
 </div>
 <footer className="me-foot"><button className="me-btn" onClick={back}><Arrow back/> Voltar ao dossiê</button><button className="me-btn primary" onClick={next}>Preparar partida <Arrow/></button></footer></>;
}

/* ---------- ME-02 ---------- */
function Locker({d,slots,setSlots,open,back,next}:{d:Dossier;slots:Slot[];setSlots:(s:Slot[])=>void;open:(a:Athlete)=>void;back:()=>void;next:()=>void}){
 const [i,setI]=useState(0),cur=slots[i],problem=slotsProblem(slots);
 const set=(p:Partial<Slot>)=>setSlots(slots.map((s,k)=>k===i?{...s,...p}:p.captain?{...s,captain:false}:s));
 const taken=(ag:Agent)=>slots.some((s,k)=>k!==i&&s.agent===ag);
 return <><section className="me-card me-versus slim"><div className="me-vs-row"><div className="me-club"><Diamond text={d.mine.tag} tone="mine" size={80}/><div><h2>{d.mine.name}</h2><span>OVR médio {Math.round(d.mine.ovr)}</span></div></div><span className="me-vs" aria-hidden="true">VS</span><div className="me-club r"><div><h2>{d.opp.name}</h2><span>OVR médio {Math.round(d.opp.ovr)}</span></div><Diamond text={d.opp.tag} tone="opp" size={80}/></div></div></section>
 <div className="me-grid me-g-locker">
  <section className="me-card"><h3 className="me-h">Meu quinteto</h3><ul className="me-list">{slots.map((s,k)=><li key={s.athlete.id}><button className={`me-row sel${k===i?' on':''}`} aria-pressed={k===i} onClick={()=>setI(k)}><span className="me-row-id"><Person size={50}/><span><b>{s.athlete.nick}</b><small>{s.role} · OVR {ovrShown(s.athlete)}</small></span></span><AgentImg agent={s.agent} size={42}/><Chev/></button></li>)}</ul></section>
  <section className="me-card"><h3 className="me-h">Configuração do atleta</h3>
   <div className="me-cfg-h"><Person size={84}/><div><h2>{cur.athlete.nick}</h2><span className="me-sub"><b className="acc">{cur.captain?'Capitão':'Titular'}</b> · OVR {ovrShown(cur.athlete)}</span></div><button className={`me-toggle${cur.captain?' on':''}`} aria-pressed={cur.captain} onClick={()=>set({captain:!cur.captain})}>{cur.captain?'Capitão ✓':'Definir capitão'}</button></div>
   <label className="me-label" htmlFor="me-role">Função tática</label><select id="me-role" className="me-select" value={cur.role} onChange={e=>set({role:e.target.value as Role})}>{ROLES.map(r=><option key={r}>{r}</option>)}</select>
   <span className="me-label">Agente selecionado</span>
   <div className="me-agcards">{AGENTS.map(ag=>{const on=cur.agent===ag,off=taken(ag);return <button key={ag} className={`me-agcard${on?' on':''}`} aria-pressed={on} disabled={off} onClick={()=>set({agent:ag})}><img src={art(ag,'preview')} alt="" loading="lazy"/><span><b>{agentName(ag)}</b><small>{off?'Em uso':familiarityLabel(cur.athlete,ag)} · {familiarityOf(cur.athlete,ag)}</small></span>{on&&<i className="me-ck"><Check/></i>}</button>;})}</div>
   <div className="me-cfg-f"><span className="me-note">Cada atleta usa um agente diferente. A familiaridade segue a ordem de agentes do atleta.</span><button className="me-link" onClick={()=>open(cur.athlete)}>Consultar ficha completa <Chev/></button></div></section>
  <div className="me-col">
   <section className="me-card"><h3 className="me-h">Composição da equipe</h3><div className="me-comp">{slots.map(s=><figure key={s.athlete.id}><img src={art(s.agent,'preview')} alt={agentName(s.agent)}/><figcaption>{agentName(s.agent)}</figcaption></figure>)}</div>
    <div className="me-kv"><span>Atletas definidos</span><b>{slots.length}/5</b></div><div className="me-kv"><span>Agentes distintos</span><b>{new Set(slots.map(s=>s.agent)).size}/5</b></div></section>
   <section className="me-card"><h3 className="me-h">Dados do confronto</h3><div className="me-kv"><span>Mapa</span><b>Doca V2</b></div><div className="me-kv"><span>Formato</span><b>Mapa 1 · BO3</b></div><div className={`me-ready${problem?' bad':''}`} role="status">{problem?problem:<><i className="me-ck"><Check/></i> Equipe preparada</>}</div></section>
  </div>
 </div>
 <footer className="me-foot"><button className="me-btn" onClick={back}><Arrow back/> Voltar à análise</button><button className="me-btn primary" disabled={!!problem} onClick={next}>Confirmar preparação <Arrow/></button></footer></>;
}

/* ---------- ME-03 + ME-03.01 ---------- */
const SPEED=4;// game milliseconds per real millisecond
function MatchCenter({d,slots,opp,oppId,fatigue,trained,back,exit}:{d:Dossier;slots:Slot[];opp:Athlete[];oppId:string;fatigue:(id:string)=>number;trained:(id:string,agent:string)=>number;back:()=>void;exit:()=>void}){
 const [run,setRun]=useState<Run>(()=>createRun({id:`me:${d.mine.id}:${oppId}`,seed:20270115,mine:slots,opp,oppId,fatigue,trained}));
 const [phase,setPhase]=useState<'prep'|'live'|'result'>('prep');
 const [replay,setReplay]=useState<Replay|null>(null),[t,setT]=useState(0);
 const [plan,setPlan]=useState<{attack:TeamPlan['attack'];defense:TeamPlan['defense'];site:'A'|'B'}>({attack:'fast',defense:'balanced',site:'A'});
 const [eco,setEco]=useState<Economy>(()=>defaultEconomy(run));
 const [drawer,setDrawer]=useState(false),[error,setError]=useState('');
 const [vision,setVision]=useState<'full'|'team'>('full');
 const [assign,setAssign]=useState<Record<string,Placement>|undefined>(undefined);
 const atk=attackingNow(run)==='A',round=roundNumber(run);
 const next=useRef<Run|null>(null),raf=useRef(0);
 const players=useMemo(()=>slots.map(x=>({id:`A:${x.athlete.id}`,name:x.athlete.nick,agent:x.agent})),[slots]);
 const placements=defensePlacements({attack:plan.attack,defense:plan.defense,site:plan.site,...(assign?{defenseAssignments:assign}:{})},players);
 const bySlotIds=[...players].sort((a,b)=>ALL_AGENTS.indexOf(a.agent)-ALL_AGENTS.indexOf(b.agent)).map(x=>x.id);
 const preset=(arr:Placement[]|null)=>setAssign(arr?Object.fromEntries(bySlotIds.map((id,i)=>[id,arr[i]])) as Record<string,Placement>:undefined);
 const setOne=(id:string,v:Placement)=>setAssign({...placements,[id]:v});
 const opponent=useMemo(()=>({plan:(r:number,side:'A'|'B')=>REPERTORY.plan(oppId,side,r,run.session.id)}),[oppId,run.session.id]);
 const finish=()=>{cancelAnimationFrame(raf.current);setT(replay?.end??0);setPhase('result');if(next.current){const n=next.current;setRun(n);}};
 const start=()=>{
  try{
   const s=stepRound(run,{attack:plan.attack,defense:plan.defense,site:plan.site,...(!atk&&assign?{defenseAssignments:assign}:{})},eco,opponent);
   next.current=s.run;setReplay(s.replay);setT(0);setPhase('live');setError('');
   if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){setT(s.replay.end);setPhase('result');setRun(s.run);return;}
   const t0=performance.now(),tick=(now:number)=>{const v=(now-t0)*SPEED;if(v>=s.replay.end){setT(s.replay.end);setPhase('result');setRun(s.run);return;}setT(v);raf.current=requestAnimationFrame(tick);};
   raf.current=requestAnimationFrame(tick);
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível simular o round.');}
 };
 useEffect(()=>()=>cancelAnimationFrame(raf.current),[]);
 const advance=()=>{if(run.done)return;setReplay(null);setPhase('prep');setEco(defaultEconomy(run));};
 const cur=atk?ATTACKS[plan.attack]:DEFENSES[plan.defense];
 const shown=phase==='prep'?null:replay;
 const cells=Math.max(12,run.history.length+(phase==='prep'&&!run.done?1:0));
 const sideLabel=(a:boolean)=>a?'Ataque':'Defesa';
 const over=run.done;
 const atkShown=shown?shown.attacking==='A':atk;
 const kda=phase==='live'&&replay?addTally(run.stats,replay.tally,t):run.stats;
 const oppUnits=run.opp.map(a=>{const id=`B:${a.id}`;const pr=run.session.profiles.find(q=>q.id===id);return {id,nick:a.nick,agent:(pr?.agent??a.main) as Agent,role:a.role};});
 return <>
  <Top right="Challenger League · BO3"/>
  <section className="me-score-bar" aria-label="Placar"><div className="me-sb-side"><Diamond text={d.mine.tag} tone="mine" size={74}/><div><small>{sideLabel(atkShown)}</small><b>{d.mine.name}</b></div></div><span className="me-sb-n" aria-label="Seus pontos">{run.score.mine}</span>
   <div className="me-sb-mid"><small>{phase==='live'?`Mapa 1 · Round ${round}`:'Mapa 1 · Doca V2'}</small>{phase==='live'?<b className="live"><i/>Em jogo</b>:over?<b>Fim do mapa</b>:<b>Round {round}</b>}</div>
   <span className="me-sb-n opp" aria-label="Pontos do adversário">{run.score.opp}</span><div className="me-sb-side r"><div><small>{sideLabel(!atkShown)}</small><b>{d.opp.name}</b></div><Diamond text={d.opp.tag} tone="opp" size={74}/></div></section>
  <div className="me-grid me-g-center">
   <div className="me-col">
    <section className="me-card"><h3 className="me-h">Meu quinteto <span className="me-kdah">K/D/A</span></h3><ul className="me-list">{slots.map((s,k)=>{const id=`A:${s.athlete.id}`,p=shown?lifeAt(shown,id,t):100,out=shown?shown.down[id]!==undefined&&shown.down[id]<=t:false,x=kda[id]??{k:0,d:0,a:0};return <li key={id} className={`me-unit${out?' out':''}`}><span className="me-num">{k+1}</span><img className="me-ag" src={art(s.agent,'preview')} alt="" width={48} height={48}/><span className="me-unit-b"><span><b>{s.athlete.nick}</b><em className="me-kda" aria-label={`${x.k} abates, ${x.d} mortes, ${x.a} assistências`}>{x.k}/{x.d}/{x.a}</em></span>{shown?<span className="me-hpl"><i className={`hp${p<70?' warn':''}`}><u style={{width:`${out?0:p}%`}}/></i><small>{out?'Eliminado':`${p}%`}</small></span>:<small>{s.role} · {agentName(s.agent)}</small>}</span></li>;})}</ul></section>
    <section className="me-card"><h3 className="me-h">{d.opp.name} <span className="me-kdah">K/D/A</span></h3><ul className="me-list">{oppUnits.map(u=>{const out=shown?shown.down[u.id]!==undefined&&shown.down[u.id]<=t:false,x=kda[u.id]??{k:0,d:0,a:0};const hp=shown?lifeAt(shown,u.id,t):100;return <li key={u.id} className={`me-unit opp${out?' out':''}`}>{vision==='full'&&<span className="me-num foe">{oppUnits.indexOf(u)+1}</span>}<img className="me-ag" src={art(u.agent,'preview')} alt="" width={40} height={40}/><span className="me-unit-b"><span><b>{u.nick}</b><em className="me-kda">{x.k}/{x.d}/{x.a}</em></span>{vision==='full'&&shown?<span className="me-hpl"><i className={`hp foe${hp<70?' warn':''}`}><u style={{width:`${out?0:hp}%`}}/></i><small>{out?'Eliminado':`${hp}%`}</small></span>:<small>{out?'Eliminado neste round':u.role}</small>}</span></li>;})}</ul><p className="me-note">K/D/A acumulado no mapa. Assistência = dano ao abatido antes da eliminação.{vision==='team'?' Posição e vida do adversário ocultas nesta visão.':' Vida do adversário é uma estimativa pelo dano bruto, sem o escudo.'}</p></section>
   </div>
   <section className="me-card me-mapcard"><div className="me-map-h"><h3 className="me-h">Mapa tático · Doca V2{phase==='live'?' · ao vivo':''}</h3><div className="me-seg me-vision" role="group" aria-label="Visão do mapa"><button className={vision==='full'?'on':''} aria-pressed={vision==='full'} onClick={()=>setVision('full')}>Visão completa</button><button className={vision==='team'?'on':''} aria-pressed={vision==='team'} onClick={()=>setVision('team')}>Minha equipe</button></div></div>
    <div className="me-map"><DocaMap start={!atk&&phase==='prep'?placements:undefined} units={slots.map((s,k)=>({id:`A:${s.athlete.id}`,n:k+1}))} foes={vision==='full'?oppUnits.map((u,k)=>({id:u.id,n:k+1})):[]} attacking={atkShown} site={plan.site} replay={shown} t={t}/></div>
    <div className={`me-status${phase==='live'?' live':''}`} role="status">{phase==='live'?<><i/> Simulação em andamento · {clock(t)}<button className="me-link" onClick={finish}>Concluir round</button></>:phase==='result'&&replay?<>Round {run.history.length} {replay.winner==='A'?'vencido':'perdido'} · {replay.reason}</>:over?'Mapa encerrado':(atk?'Prévia · equipe na base, antes do round':'Prévia · posições planejadas da defesa')}</div></section>
   <section className="me-card me-plan">
    {phase==='prep'&&!over&&<><h3 className="me-h">Plano do round</h3><span className="me-label">Estratégia</span><button className="me-strat" onClick={()=>setDrawer(true)} aria-haspopup="dialog"><span><small>Estratégia selecionada</small><b>{cur.name}</b></span><svg width="18" height="18" viewBox="0 0 24 24" {...ico} aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
     <span className="me-label">Economia da equipe</span><div className="me-seg" role="group" aria-label="Economia">{(['eco','semi','full'] as Economy[]).map(e=><button key={e} className={eco===e?'on':''} aria-pressed={eco===e} onClick={()=>setEco(e)}>{ECONOMY_LABEL[e]}</button>)}</div>
     {atk&&<><span className="me-label">Ponto de ataque</span><div className="me-seg" role="group" aria-label="Ponto de ataque">{(['A','B'] as const).map(s=><button key={s} className={plan.site===s?'on':''} aria-pressed={plan.site===s} onClick={()=>setPlan({...plan,site:s})}>Ponto {s}</button>)}</div></>}
     {!atk&&<><span className="me-label">Posicionamento defensivo</span>
      <div className="me-presets" role="group" aria-label="Formações">{PRESETS.map(p=><button key={p.name} className={`me-chip${(p.arr===null?!assign:!!assign&&bySlotIds.every((id,i)=>assign[id]===p.arr![i]))?' on':''}`} onClick={()=>preset(p.arr)}>{p.name}</button>)}</div>
      <ul className="me-place">{slots.map((x,k)=>{const id=`A:${x.athlete.id}`;return <li key={id}><span className="me-num">{k+1}</span><b>{x.athlete.nick}</b><span className="me-seg4" role="radiogroup" aria-label={`Posição de ${x.athlete.nick}`}>{(['A','B','mid','gallery'] as Placement[]).map(v=><button key={v} role="radio" aria-checked={placements[id]===v} className={placements[id]===v?'on':''} onClick={()=>setOne(id,v)} title={areas[v]}>{v==='mid'?'Meio':v==='gallery'?'Gal.':v}</button>)}</span></li>;})}</ul>
      <p className="me-note">{(['A','B','mid','gallery'] as Placement[]).map(v=>`${areas[v]}: ${Object.values(placements).filter(x=>x===v).length}`).join(' · ')}. Cada atleta vai ao destino escolhido e rotaciona ao ver o inimigo.</p></>}
     <div className="me-sum"><span className="me-eyebrow">Resumo do plano</span><p><i className="me-ck"><Check/></i> {sideLabel(atk)} · {cur.name} · economia {ECONOMY_LABEL[eco]}{atk?` · ponto ${plan.site}`:''}.</p></div>
     {error&&<p className="me-bad" role="alert">{error}</p>}<button className="me-btn primary" onClick={start}>Iniciar round <Arrow/></button></>}
    {phase==='live'&&replay&&<><h3 className="me-h">Eventos do round</h3><ul className="me-feed" aria-live="polite">{replay.frames.filter(f=>f.at<=t).slice(-5).map((f,k,a)=><li key={`${f.at}-${f.title}-${k}`} className={k===a.length-1?'now':''}><i/><span><b>{f.title}</b><small>{f.sub}</small></span><em>{clock(f.at)}</em></li>)}</ul><div className="me-locked"><Lock/><b>Estratégia bloqueada</b><small>Aguarde o fim do round</small></div></>}
    {phase==='result'&&replay&&<><h3 className="me-h">Resultado do round</h3><div className={`me-res ${replay.winner==='A'?'w':'l'}`}><b>{replay.winner==='A'?'Round vencido':'Round perdido'}</b><span>{replay.reason}</span></div><ul className="me-feed">{replay.frames.slice(-4).map((f,k)=><li key={k}><i/><span><b>{f.title}</b><small>{f.sub}</small></span><em>{clock(f.at)}</em></li>)}</ul>
     {over?<><div className="me-sum"><span className="me-eyebrow">Fim do mapa</span><p>{run.score.mine>run.score.opp?'Vitória':'Derrota'} por {run.score.mine}–{run.score.opp}. Partida de demonstração: não altera a competição nem o save.</p></div><button className="me-btn primary" onClick={exit}>Central de Comando <Arrow/></button></>:<button className="me-btn primary" onClick={advance}>Próximo round <Arrow/></button>}</>}
    {phase==='prep'&&over&&<button className="me-btn primary" onClick={exit}>Central de Comando <Arrow/></button>}
   </section>
  </div>
  <section className="me-card me-rounds"><div className="me-rounds-h"><h3 className="me-h">Histórico de rounds</h3><span>Mapa 1 · Doca V2 · Melhor de 3</span></div><ol>{Array.from({length:cells},(_,k)=>{const h=run.history[k],cur=!over&&phase!=='result'&&k===run.history.length;return <li key={k} className={`${h?(h==='V'?'w':'l'):''}${cur?' cur':''}`}>{cur?(phase==='live'?<i/>:k+1):h??k+1}</li>;})}</ol></section>
  <footer className="me-foot"><button className="me-btn" onClick={back} disabled={phase==='live'||run.history.length>0}><Arrow back/> Voltar à preparação</button><button className="me-btn" onClick={exit} disabled={phase==='live'}>Sair da partida</button></footer>
  {drawer&&<Drawer atk={atk} round={round} value={atk?plan.attack:plan.defense} onClose={()=>setDrawer(false)} onConfirm={(v)=>{setPlan(atk?{...plan,attack:v as TeamPlan['attack']}:{...plan,defense:v as TeamPlan['defense']});setDrawer(false);}}/>}
 </>;
}

function Drawer({atk,round,value,onClose,onConfirm}:{atk:boolean;round:number;value:string;onClose:()=>void;onConfirm:(v:string)=>void}){
 const cat=(atk?ATTACKS:DEFENSES) as Record<string,{name:string;description:string;strong:string;weak:string;attributes:string}>;
 const keys=Object.keys(cat),[sel,setSel]=useState(value),first=useRef<HTMLButtonElement>(null),prev=useRef<Element|null>(null);
 useEffect(()=>{prev.current=document.activeElement;first.current?.focus();const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>{window.removeEventListener('keydown',k);(prev.current as HTMLElement|null)?.focus?.();};},[onClose]);
 const pts=(x:string)=>x.replace(/ e /g,', ').split(', ').map(y=>y.charAt(0).toUpperCase()+y.slice(1));
 return <div className="me-scrim" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><aside className="me-drawer" role="dialog" aria-modal="true" aria-label="Central de estratégias">
  <div className="me-dlg-h"><div><span className="me-eyebrow">Strategy Drawer</span><h2>Central de estratégias</h2><p className="me-sub">Round {round} · Estratégias {atk?'ofensivas':'defensivas'} · toque em um card para escolher</p></div><button className="me-x" aria-label="Fechar" onClick={onClose}>×</button></div>
  <div className="me-sgrid" role="radiogroup" aria-label="Estratégias">{keys.map((k,i)=>{const c=cat[k],on=sel===k;return <button key={k} ref={i===0?first:undefined} role="radio" aria-checked={on} className={`me-scard${on?' on':''}`} onClick={()=>setSel(k)}>
   <span className="me-scard-h"><b>{c.name}</b>{on?<i className="me-ck"><Check/></i>:<i className="me-ring"/>}</span>
   <span className="me-eyebrow">Estratégia {atk?'ofensiva':'defensiva'}</span>
   <span className="me-lead">{c.description}</span>
   <span className="me-scard-s"><small>Atributos que favorecem</small><span className="me-tags">{pts(c.attributes).map(x=><u key={x}>{x}</u>)}</span></span>
   <span className="me-scard-s"><small>Funciona bem contra</small><span>{c.strong}</span></span>
   <span className="me-scard-s weak"><small>Perde força contra</small><span>{c.weak}</span></span>
  </button>;})}</div>
  <div className="me-dr-f"><button className="me-btn" onClick={onClose}>Cancelar</button><button className="me-btn primary" onClick={()=>onConfirm(sel)}>Confirmar estratégia <Arrow/></button></div>
 </aside></div>;
}
