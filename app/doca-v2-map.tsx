'use client';
import type {PlanGroup} from '../lib/plan-preview';
import {useState} from 'react';
import {DOCA_V2_AREAS,DOCA_V2_MOVEMENT} from '../src/doca-v2';
import type {DocaArea} from '../src/doca-v2';
import type {RoundRecord,Session} from '../lib/game';

const k=(a:string,b:string)=>[a,b].sort().join(':');
const bends:Record<string,string>={
 [k('attack_west','reception')]:'40,91 18,91 18,66',
 [k('attack_east','maintenance')]:'60,91 82,91 82,70',
 [k('triage','bend_south')]:'50,76 50,69 44,69 44,64',
 [k('bend_south','bend_north')]:'44,64 44,60 50,60 50,55',
 [k('gallery_a','gallery')]:'22,20 22,16 38,16 38,22 50,22',
 [k('gallery','gallery_b')]:'50,22 64,22 64,16 78,16 78,20',
 [k('A','cover_a')]:'22,30 22,36 28,36 28,34',
 [k('B','cover_b')]:'78,33 78,39 72,39 72,37',
};
const labels:Partial<Record<DocaArea,string>>={attack:'BASE ATACANTE',defense:'BASE DEFENSORA',reception:'RECEPÇÃO',corridor_a:'CORREDOR A',A:'ARMAZÉM · A',maintenance:'MANUTENÇÃO',corridor_b:'CORREDOR B',B:'ATRACADOURO · B',triage:'TRIAGEM',mid:'INSPEÇÃO',link_a:'LIGAÇÃO A',link_b:'LIGAÇÃO B',gallery:'GALERIA DE SERVIÇO'};
const color=(a:DocaArea,b:DocaArea)=>a.startsWith('gallery')||b.startsWith('gallery')||a.startsWith('defense')||b.startsWith('defense')?'#7fa2ff':[a,b].some(x=>['reception','corridor_a','A','cover_a','attack_west'].includes(x))?'#2dd4bf':[a,b].some(x=>['maintenance','corridor_b','B','cover_b','attack_east'].includes(x))?'#f5b451':'#c4b5fd';
export function DocaV2Map({session,record,intentions}:{session?:Session;record?:RoundRecord;intentions?:PlanGroup[]}){
 const [selected,setSelected]=useState<DocaArea>('triage'),actors=record?.result.actors??[];
 const names=DOCA_V2_AREAS,grouped=actors.filter(a=>a.sector===selected);
 const position=(id:string)=>{const a=names[id as DocaArea];return `${a.x},${a.y}`;};
 const number=(id:string)=>{const p=session?.profiles.find(p=>p.id===id);return `${p?.team??''}${(session?.profiles.filter(q=>q.team===p?.team).findIndex(q=>q.id===id)??0)+1}`;};
 return <section className="tactical-map doca-v2-map" aria-label="Mapa Doca V2">
  {!intentions&&<div className="panel-title"><h3>Doca V2 · áreas táticas</h3><span className="pill">{record?`FIM DA RODADA ${record.command.revision+1}`:'PLANTA DA PARTIDA'}</span></div>}
  <svg viewBox="0 0 100 100" role="img" aria-label="Mapa ilustrado da Doca V2: terminal portuário visto de cima, com três saídas do ataque, rotas A e B, meio com curvas, bloco técnico sem passagem e galeria contínua atrás dos pontos.">
   <image href={`${process.env.NEXT_PUBLIC_BASE_PATH??''}/maps/doca-v2.webp`} x="0" y="0" width="100" height="100" preserveAspectRatio="none"/>
   {DOCA_V2_MOVEMENT.map(([a,b])=>{const points=bends[k(a,b)]??`${position(a)} ${position(b)}`;return <g key={k(a,b)}><polyline points={points} fill="none" stroke="#07060d" strokeOpacity=".7" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round"/><polyline points={points} fill="none" stroke={color(a,b)} strokeWidth=".55" strokeLinejoin="round" strokeLinecap="round"/><polyline points={points} fill="none" stroke="#f1eefa" strokeOpacity=".6" strokeWidth=".2" strokeDasharray="1.3 1"/></g>;})}
   <text x="50" y="31" textAnchor="middle" className="doca-area-label" fill="#c9c3dd" fontSize="1.8">BLOCO TÉCNICO</text>
   {(Object.keys(names) as DocaArea[]).map(id=>{const p=names[id],members=actors.filter(a=>a.sector===id);if(intentions){
     const group=intentions.find(g=>g.area===id&&g.players.length);
     return <g key={id}>
      {(labels[id]||group)&&<text x={p.x} y={p.y-2.6} textAnchor="middle" className="doca-area-label">{labels[id]??p.name}</text>}
      {group&&<g><title>{p.name} · {group.players.map(m=>m.name).join(', ')}</title><circle cx={p.x} cy={p.y} r="2.2" fill="#75bdfa" stroke="#15212c" strokeWidth=".4"/><text x={p.x} y={p.y+.85} fontSize="2.6" fontWeight="bold" textAnchor="middle" fill="#101923">{group.players.length}</text></g>}
     </g>;
    }
    return <g key={id} className="doca-area" role="button" tabIndex={0} aria-label={`Área ${p.name}`} aria-pressed={selected===id} onClick={()=>setSelected(id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(id);}}}>
    <circle cx={p.x} cy={p.y} r={selected===id?1.5:1.05} fill={selected===id?'#fff':'#1a3440'} stroke="#f2fbfa" strokeWidth=".25"/>
    {labels[id]&&<text x={p.x} y={p.y-2.1} textAnchor="middle" className="doca-area-label">{labels[id]}</text>}
    {members.map((a,i)=><text key={a.id} x={p.x+(i%3-1)*1.6} y={p.y+3.2+Math.floor(i/3)*1.8} textAnchor="middle" className={a.team==='A'?'doca-marker-a':'doca-marker-b'}>{number(a.id)}{a.vital.life<=0?'×':''}</text>)}
   </g>;})}
  </svg>
  {!intentions&&<><p className="small muted">Conexões são bidirecionais. A arte é ilustrativa; os tempos e a visão são calculados pelas áreas do motor. Escolha uma área para ver suas conexões.</p>
  <label className="field"><span>Consultar área</span><select value={selected} onChange={e=>setSelected(e.target.value as DocaArea)}>{(Object.keys(names) as DocaArea[]).map(id=><option key={id} value={id}>{names[id].name}</option>)}</select></label>
  <div className="map-details"><h3>{names[selected].name}</h3><p className="small">Conexões: {DOCA_V2_MOVEMENT.filter(([a,b])=>a===selected||b===selected).map(([a,b,ms])=>`${names[a===selected?b:a].name} · ${(ms/1000).toLocaleString('pt-BR')} s`).join(' / ')}</p>
   {record&&<ul className="map-roster">{grouped.length?grouped.map(a=><li key={a.id}>{number(a.id)} · {session?.names[a.id]} · {a.vital.life>0?'vivo':'eliminado'}</li>):<li>Nenhum jogador nesta área ao fim da rodada.</li>}</ul>}
  </div></>}
 </section>;
}
