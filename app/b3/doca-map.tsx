'use client';
import {DOCA_V2_AREAS,DOCA_V2_MOVEMENT} from '../../src/doca-v2.ts';
import type {DocaArea} from '../../src/doca-v2.ts';
import {posAt} from '../../lib/b3/match-experience';
import type {Replay} from '../../lib/b3/match-experience';

/** Doca V2 tactical map: drawn from the engine's real area graph (DOCA_V2_AREAS + DOCA_V2_MOVEMENT), not from an illustration. Both teams are interpolated along the real edges; `foes` is empty in team-only view. */
const LABEL:Partial<Record<DocaArea,string>>={attack:'Base atacante',defense:'Base defensora',reception:'Recepção',corridor_a:'Corredor A',corridor_b:'Corredor B',triage:'Triagem',mid:'Inspeção',maintenance:'Manutenção',gallery:'Galeria de serviço',gallery_a:'Galeria A',gallery_b:'Galeria B',link_a:'Ligação A',link_b:'Ligação B',bend_south:'Curva sul',bend_north:'Curva norte'};
const MINOR:DocaArea[]=['cover_a','cover_b','attack_west','attack_east','defense_west','defense_east'];
const ring=(k:number,n:number)=>{const a=(k/n)*Math.PI*2-Math.PI/2;return {x:Math.cos(a)*2.3,y:Math.sin(a)*2.3};};

export interface MapUnit {id:string;n:number;}
export default function DocaMap({units,foes=[],start,attacking,site,replay,t}:{units:MapUnit[];foes?:MapUnit[];start?:Record<string,DocaArea>;attacking:boolean;site:'A'|'B';replay:Replay|null;t:number}){
 const planted=replay?.plants.find(p=>p.at<=t);
 const contact=replay?.contacts.find(c=>c.at<=t&&t-c.at<4000);
 return <svg className="me-dmap" viewBox="0 0 100 100" role="img" aria-label="Mapa tático da Doca V2 com as áreas e rotas do motor">
  <rect x=".5" y=".5" width="99" height="99" rx="3" fill="#0b0915" stroke="#2a2342"/>
  <rect x="6" y="3.5" width="88" height="11" rx="2.5" fill="#5b8cff" opacity=".1"/><rect x="6" y="84.5" width="88" height="12" rx="2.5" fill="#8b5cf6" opacity=".12"/>
  <text x="92" y="7" textAnchor="end" className="me-dm-zone" fill="#8fb0ff">ZONA DEFENSORA</text><text x="92" y="88" textAnchor="end" className="me-dm-zone" fill="#c4b5fd">ZONA ATACANTE</text>
  <g stroke="#4a3f6b" strokeWidth=".55" strokeLinecap="round">{DOCA_V2_MOVEMENT.map(([a,b])=><line key={a+b} x1={DOCA_V2_AREAS[a].x} y1={DOCA_V2_AREAS[a].y} x2={DOCA_V2_AREAS[b].x} y2={DOCA_V2_AREAS[b].y}/>)}</g>
  {(Object.keys(DOCA_V2_AREAS) as DocaArea[]).map(k=>{const p=DOCA_V2_AREAS[k];
   if(k==='A'||k==='B'){const on=attacking&&site===k&&!replay;return <g key={k} transform={`translate(${p.x} ${p.y})`}><rect x="-5.2" y="-5.2" width="10.4" height="10.4" rx="2" fill="#191529" stroke={on?'#c4b5fd':'#8b5cf6'} strokeWidth={on?1.1:.7}/><text y="1.9" textAnchor="middle" className="me-dm-site">{k}</text><text y="8.8" textAnchor="middle" className="me-dm-lab">{k==='A'?'Armazém':'Atracadouro'}</text></g>;}
   return <g key={k} transform={`translate(${p.x} ${p.y})`}><circle r={MINOR.includes(k)?.9:1.3} fill="#2a2342" stroke="#6b5fa3" strokeWidth=".4"/>{LABEL[k]&&<text y={3.6} textAnchor="middle" className="me-dm-lab">{LABEL[k]}</text>}</g>;})}
  {planted&&(()=>{const p=DOCA_V2_AREAS[(planted.site as DocaArea)]??DOCA_V2_AREAS[site];return <g transform={`translate(${p.x+4.2} ${p.y-4.2})`}><circle r="2.1" fill="#d4a017" stroke="#fff3c4" strokeWidth=".4"/><text y=".8" textAnchor="middle" className="me-dm-bomb">C4</text></g>;})()}
  {contact?.area&&<circle cx={DOCA_V2_AREAS[contact.area].x} cy={DOCA_V2_AREAS[contact.area].y} r={2+((t-contact.at)/4000)*5} fill="none" stroke="#ff6b6b" strokeWidth=".6" opacity={1-(t-contact.at)/4000}/>}
  {foes.map((u,k)=>{const p=replay?posAt(replay,u.id,t,!attacking):DOCA_V2_AREAS[attacking?'defense':'attack'];const o=ring(k,foes.length);const out=replay?replay.down[u.id]!==undefined&&replay.down[u.id]<=t:false;
   return <g key={u.id} transform={`translate(${p.x+o.x} ${p.y+o.y})`}><circle r="2.2" fill={out?'#1d2238':'#1e3a8a'} stroke={out?'#3a4466':'#7fa6ff'} strokeWidth=".5"/><text y=".9" textAnchor="middle" className="me-dm-n" fill={out?'#7d86a8':'#fff'}>{out?'×':u.n}</text></g>;})}
  {units.map((u,k)=>{const p=replay?posAt(replay,u.id,t,attacking):DOCA_V2_AREAS[start?.[u.id]??(attacking?'attack':'defense')];const o=ring(k,units.length);const out=replay?replay.down[u.id]!==undefined&&replay.down[u.id]<=t:false;
   return <g key={u.id} transform={`translate(${p.x+o.x} ${p.y+o.y})`}><circle r="2.2" fill={out?'#2a2342':'#6d28d9'} stroke={out?'#4a3f6b':'#c4b5fd'} strokeWidth=".5"/><text y=".9" textAnchor="middle" className="me-dm-n" fill={out?'#8a84a3':'#fff'}>{out?'×':u.n}</text></g>;})}
 </svg>;
}
