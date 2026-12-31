'use client';
import {agentName} from '../../lib/agent-names';
import {useState} from 'react';
import type {ReactNode} from 'react';
import {KIND_LABEL,MAPS,nameOf} from '../../lib/b3/agenda';
import type {Ctx,Directive,Invite,MatchRecord,VMap} from '../../lib/b3/agenda';
import {MAP_ENERGY,playProblem,recordOf} from '../../lib/b3/voluntary';
import {improvised,pickAgents} from '../../lib/b3/engine-adapter';
import {ATHLETES} from '../../lib/b3/catalog';
import {ATTACKS,DEFENSES} from '../../src/strategies';
import {dm} from '../../lib/b3/calendar';

type Mode=Directive['mode'];
const MODE:Record<Mode,string>={equilibrado:'Equilibrado',ofensivo:'Ofensivo',defensivo:'Defensivo',especifica:'Estratégia',composicao:'Composição'};
const HINT:Record<Mode,string>={equilibrado:'A equipe usa o plano padrão dela.',ofensivo:'Alterna as quatro estratégias de ataque round a round.',defensivo:'Alterna as quatro estratégias de defesa round a round.',especifica:'Repete o ataque e a defesa escolhidos em todos os rounds.',composicao:'Define o agente de cada titular neste mapa.'};
const nick=(id:string)=>ATHLETES.get(id)?.nick??id;

/** Today's reservation: the manager picks the directive (Scrim only) and simulates one map at a time (INC-09B.2). */
export function PlayCard({invite,x,busy,onPlay,onFinish,onCancel,children}:{invite:Invite;x:Ctx;busy:boolean;onPlay:(id:string,d:Directive|null)=>void;onFinish:(id:string)=>void;onCancel:(id:string)=>void;children:ReactNode}){
 const scrim=invite.kind==='scrim',started=invite.status==='iniciado',team=x.roster.map(id=>ATHLETES.get(id)!);
 const [mode,setMode]=useState<Mode>('equilibrado');
 const [attack,setAttack]=useState(Object.keys(ATTACKS)[0]),[defense,setDefense]=useState(Object.keys(DEFENSES)[0]);
 const [agents,setAgents]=useState<string[]>(()=>pickAgents(team).map(p=>p.agent));
 const problem=playProblem(x,invite.id),no=(recordOf(x,invite.id)?.maps.length??0)+1;
 const repeated=mode==='composicao'&&new Set(agents).size!==agents.length;
 const directive=():Directive|null=>!scrim?null:mode==='especifica'?{mode,attack,defense}:mode==='composicao'?{mode,agents}:{mode};
 const select=(label:string,value:string,set:(v:string)=>void,options:[string,string][])=><label className="u-field"><span>{label}</span><select value={value} onChange={e=>set(e.target.value)}>{options.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>;
 return <div className="u-play">{children}
  <p className="u-sub">{scrim?`Mapa ${no} de ${MAPS.scrim}`:'Um mapa'} · Doca V2 · {MAP_ENERGY[invite.kind]} de energia por titular</p>
  {scrim&&<><div role="radiogroup" aria-label="Diretriz do mapa" className="u-dates">{(Object.keys(MODE) as Mode[]).map(m=><button key={m} role="radio" aria-checked={m===mode} className={`u-opt${m===mode?' on':''}`} onClick={()=>setMode(m)}>{MODE[m]}</button>)}</div>
   <p className="u-sub">{HINT[mode]}</p>
   {mode==='especifica'&&<div className="u-fields">{select('Ataque',attack,setAttack,Object.entries(ATTACKS).map(([k,v])=>[k,v.name]))}{select('Defesa',defense,setDefense,Object.entries(DEFENSES).map(([k,v])=>[k,v.name]))}</div>}
   {mode==='composicao'&&<div className="u-fields">{team.map((a,i)=><div key={a.id}>{select(a.nick,agents[i],v=>setAgents(p=>p.map((q,k)=>k===i?v:q)),[a.main,a.second,a.third,...improvised(team).filter(e=>e.athlete.id===a.id).map(e=>e.agent)].map(g=>[g,agentName(g)]))}</div>)}</div>}</>}
  {repeated&&<small role="status">Cada titular precisa de um agente diferente.</small>}
  {problem&&<small role="status">{problem}</small>}
  <div className="u-actions u-left">
   <button className="u-btn u-primary" disabled={!!problem||repeated||busy} aria-disabled={!!problem||repeated||busy} onClick={()=>onPlay(invite.id,directive())}>{busy?'Simulando…':scrim?`Simular mapa ${no}`:'Simular partida'}</button>
   {started?<button className="u-btn" disabled={busy} onClick={()=>onFinish(invite.id)}>Encerrar sessão</button>:<button className="u-btn" disabled={busy} onClick={()=>onCancel(invite.id)}>Cancelar reserva</button>}
  </div>
  <p className="u-sub">Jogar manualmente chega em uma próxima etapa.</p>
 </div>;
}

function Lines({map,team,title}:{map:VMap;team:'A'|'B';title:string}){
 return <table className="u-kd"><caption>{title}</caption><thead><tr><th scope="col">Atleta</th><th scope="col">Abates</th><th scope="col">Mortes</th></tr></thead><tbody>
  {map.players.filter(p=>p.team===team).sort((a,b)=>b.k-a.k||a.d-b.d).map(p=><tr key={p.id}><th scope="row">{nick(p.id)}</th><td>{p.k}</td><td>{p.d}</td></tr>)}</tbody></table>;
}
/** Report of the maps actually simulated. Scrim reports are private to the two organizations. */
export function Report({invite,record,open}:{invite:Invite;record:MatchRecord;open:boolean}){
 const won=record.maps.filter(m=>m.a>m.b).length,lost=record.maps.length-won;
 const result=invite.kind==='amistoso'?`${won?'Vitória':'Derrota'} ${record.maps[0].a}-${record.maps[0].b}`:`Mapas ${won}–${lost}`;
 const state=invite.status==='iniciado'?' · em andamento':invite.status==='parcial'?' · parcial':'';
 const points=record.maps.reduce((n,m)=>n+m.points,0);
 return <details className="u-report" open={open}><summary><b>{nameOf(invite.slot)}</b><span>{dm(invite.date)} · {result}{state}</span></summary>
  <p className="u-sub">{KIND_LABEL[invite.kind]} · {record.maps.length*MAP_ENERGY[invite.kind]} de energia por titular · XP recebida{points?` · +${points} ponto${points>1?'s':''} de atributo no elenco`:' (ainda sem ponto de atributo)'}</p>
  {record.maps.map(m=><div key={m.no} className="u-map">
   <h3>Mapa {m.no} · {m.a}-{m.b} · {m.a>m.b?'vitória':'derrota'}</h3>
   <p className="u-sub">No ataque {m.attack[0]}-{m.attack[1]} · na defesa {m.defense[0]}-{m.defense[1]}{m.directive?` · diretriz: ${MODE[m.directive.mode]}${m.directive.mode==='especifica'?` (${ATTACKS[m.directive.attack as keyof typeof ATTACKS].name} / ${DEFENSES[m.directive.defense as keyof typeof DEFENSES].name})`:''}`:''}</p>
   <div className="u-kds"><Lines map={m} team="A" title="Sua equipe"/><Lines map={m} team="B" title={nameOf(invite.slot)}/></div>
  </div>)}
 </details>;
}
