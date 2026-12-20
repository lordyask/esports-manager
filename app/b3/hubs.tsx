'use client';
import type {ReactNode} from 'react';

/** Vitrines bloqueadas (Umbra 04 Mercado B e 05 Staffing). Somente apresentação: sem negociação, contratação, despesa ou efeito nos atletas.
 *  As silhuetas são ilustrações originais e genéricas — não representam atletas ou profissionais reais do jogo. */
type Feature={title:string;lead:string;icon:ReactNode};
const stroke={fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round' as const,strokeLinejoin:'round' as const};
const Ico=({children}:{children:ReactNode})=><svg width="30" height="30" viewBox="0 0 24 24" {...stroke} aria-hidden="true">{children}</svg>;

function Figure({x,h,s,tie,head}:{x:number;h:number;s:number;tie?:boolean;head?:boolean}){
 const top=210-h;
 return <g transform={`translate(${x} 0)`} opacity={s}>
  <ellipse cx="0" cy="212" rx={h*.42} ry="8" fill="#000" opacity=".35"/>
  <path d={`M${-h*.34} 212C${-h*.34} ${top+h*.5} ${-h*.2} ${top+h*.36} 0 ${top+h*.36}S${h*.34} ${top+h*.5} ${h*.34} 212Z`} fill="url(#fg)" stroke="#c4b5fd" strokeOpacity=".5"/>
  <circle cx="0" cy={top+h*.18} r={h*.15} fill="url(#fg)" stroke="#c4b5fd" strokeOpacity=".6"/>
  {tie&&<path d={`M${-h*.05} ${top+h*.37}L${h*.05} ${top+h*.37}L0 ${top+h*.55}Z`} fill="#07060d" opacity=".7"/>}
  {head&&<path d={`M${-h*.16} ${top+h*.17}a${h*.16} ${h*.16} 0 0 1 ${h*.32} 0`} fill="none" stroke="#8b5cf6" strokeWidth="3"/>}
 </g>;
}

function Banner({variant}:{variant:'market'|'staff'}){
 const m=variant==='market';
 return <svg className="u-banner" viewBox="0 0 640 220" role="img" aria-label={m?'Ilustração: vitrine de atletas de Esports, sem atletas reais':'Ilustração: comissão técnica de Esports, sem profissionais reais'} preserveAspectRatio="xMidYMid slice">
  <defs>
   <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1b1238"/><stop offset="1" stopColor="#07060d"/></linearGradient>
   <radialGradient id="spot" cx=".5" cy=".1" r=".8"><stop offset="0" stopColor="#8b5cf6" stopOpacity=".55"/><stop offset="1" stopColor="#8b5cf6" stopOpacity="0"/></radialGradient>
   <linearGradient id="fg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4b3a8a"/><stop offset="1" stopColor="#1a1433"/></linearGradient>
  </defs>
  <rect width="640" height="220" fill="url(#bg)"/>
  <rect width="640" height="220" fill="url(#spot)"/>
  <g stroke="#8b5cf6" strokeOpacity=".22" fill="none">{[0,1,2,3,4,5,6].map(i=><path key={i} d={`M${320+(i-3)*30} 150L${320+(i-3)*140} 220`}/>)}{[160,180,200].map(y=><path key={y} d={`M0 ${y}H640`}/>)}</g>
  {m?<>
   <Figure x={190} h={120} s={.85}/><Figure x={450} h={120} s={.85}/><Figure x={320} h={160} s={1}/>
   {[[70,40,'OVR'],[520,34,'POT'],[545,92,'ROLE']].map(([x,y,t])=><g key={String(t)} transform={`translate(${x} ${y})`}><rect width="70" height="38" rx="8" fill="#141024" stroke="#8b5cf6" strokeOpacity=".6"/><rect x="10" y="10" width="34" height="5" rx="2.5" fill="#c4b5fd" opacity=".8"/><rect x="10" y="22" width="22" height="5" rx="2.5" fill="#8b5cf6" opacity=".7"/><text x="52" y="29" fontSize="8" fill="#c4b5fd" textAnchor="middle" fontFamily="sans-serif">{t}</text></g>)}
  </>:<>
   <Figure x={200} h={120} s={.85} tie/><Figure x={440} h={125} s={.85} head/><Figure x={320} h={160} s={1} tie/>
   <g transform="translate(40 52)"><rect width="104" height="70" rx="10" fill="#141024" stroke="#8b5cf6" strokeOpacity=".6"/>{[16,30,46].map((h,i)=><rect key={i} x={16+i*26} y={56-h} width="14" height={h} rx="3" fill={i===1?'#c4b5fd':'#8b5cf6'} opacity=".85"/>)}</g>
   <g transform="translate(500 56)"><rect width="100" height="62" rx="10" fill="#141024" stroke="#5b8cff" strokeOpacity=".6"/><path d="M12 46l22-18 18 10 26-26" fill="none" stroke="#5b8cff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/></g>
  </>}
  <rect x="0" y="212" width="640" height="8" fill="#8b5cf6" opacity=".35"/>
 </svg>;
}

function Showcase({id,title,variant,hero,heroLead,status,statusLead,features,notice}:{id:string;title:string;variant:'market'|'staff';hero:string;heroLead:string;status:string;statusLead:string;features:Feature[];notice:string}){
 return <section className="u-glass u-hub" aria-labelledby={id}>
  <div className="u-rowb"><h1 id={id} className="u-h1">{title}</h1><span className="u-soon">Prévia visual · First Journey</span></div>
  <div className="u-hub-top">
   <div className="u-hero"><Banner variant={variant}/><span className="u-ill">Ilustração · não representa {variant==='market'?'atletas':'profissionais'} reais</span><div className="u-rowb u-hero-t"><div><h2 className="u-hero-h">{hero}</h2><p className="u-sub">{heroLead}</p></div><span className="u-lockchip">Bloqueado</span></div></div>
   <div className="u-status" role="status"><small>{variant==='market'?'Janela de transferências':'Sistema de staff'}</small>
    <svg width="74" height="74" viewBox="0 0 24 24" {...stroke} aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.2"/></svg>
    <b>{status}</b><span className="u-sub">{statusLead}</span><em>First Journey</em></div>
  </div>
  <ul className="u-feat" aria-label="Áreas futuras">{features.map(f=><li key={f.title} aria-disabled="true"><div className="u-feat-i">{f.icon}</div><b>{f.title}</b><span className="u-sub">{f.lead}</span><em><span aria-hidden="true">🔒</span> Indisponível</em></li>)}</ul>
  <p className="u-hub-note">{notice}</p>
 </section>;
}

export function MarketHub(){
 return <Showcase id="u-mk" title="Mercado de atletas" variant="market" hero="Catálogo de atletas" heroLead="Explore o futuro do seu elenco." status="Fechada" statusLead="Mercado indisponível na First Journey."
  features={[
   {title:'Atletas livres',lead:'Agentes livres',icon:<Ico><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></Ico>},
   {title:'Lista de interesse',lead:'Monitoramento',icon:<Ico><path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.8z"/></Ico>},
   {title:'Negociações',lead:'Propostas e contratos',icon:<Ico><path d="M7 7h13l-4-4M17 17H4l4 4"/></Ico>}]}
  notice="Nesta versão o elenco é o formado na criação da organização. Nenhuma negociação, proposta ou contratação está disponível, e nenhum custo é gerado por esta tela."/>;
}
export function StaffHub(){
 return <Showcase id="u-st" title="Staffing Hub" variant="staff" hero="Catálogo de profissionais" heroLead="Construa o futuro da sua comissão técnica." status="Em desenvolvimento" statusLead="Sistema indisponível na First Journey."
  features={[
   {title:'Comissão técnica',lead:'Gerenciamento de profissionais',icon:<Ico><circle cx="12" cy="6" r="3"/><circle cx="5" cy="9" r="2.2"/><circle cx="19" cy="9" r="2.2"/><path d="M7 20a5 5 0 0 1 10 0M2 19a3.5 3.5 0 0 1 4-3.4M22 19a3.5 3.5 0 0 0-4-3.4"/></Ico>},
   {title:'Análise de desempenho',lead:'Relatórios e acompanhamento',icon:<Ico><path d="M4 20h16M7 20v-6M12 20V6M17 20v-9"/></Ico>},
   {title:'Contratações',lead:'Propostas e contratos',icon:<Ico><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></Ico>}]}
  notice="Prévia visual da comissão técnica. Não há contratação, despesa, benefício ou efeito sobre os atletas nesta versão."/>;
}
