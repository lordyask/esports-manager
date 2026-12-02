'use client';
import {useId,useRef,useState} from 'react';
import {areas,planPreview,type Placement,type PlannerPlayer,type PlannerSide} from '../lib/plan-preview';
import {DOCA_V2_AREAS} from '../src/doca-v2';
import type {TeamPlan} from '../src/tactical-types';
import {ATTACKS,DEFENSES} from '../src/strategies';
import {DocaV2Map} from './doca-v2-map';

export function PlanPreviewDialog({side,plan,players,instruction,order}:{
 side:PlannerSide; plan:TeamPlan; players:PlannerPlayer[]; instruction:string; order:string
}){
 const titleId=useId();
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false);
 const [phaseIndex,setPhaseIndex]=useState(0);
 const phases=planPreview(plan,side,players);
 const phase=phases[phaseIndex]??phases[0];
 const name=side==='attack'?ATTACKS[plan.attack].name:DEFENSES[plan.defense].name;
 return <>
  <button ref={trigger} className="secondary preview-trigger" aria-haspopup="dialog" onClick={()=>{
   setOpen(true);
   setPhaseIndex(0);
   dialog.current?.showModal();
  }}>Ver prévia na Doca V2</button>
  <dialog ref={dialog} className="plan-preview-dialog" aria-labelledby={titleId} onClose={()=>{setOpen(false);trigger.current?.focus();}}>
   {open&&<><header><div><span className="eyebrow">{side==='attack'?'Ataque · Ponto '+plan.site:'Defesa'} · Doca V2</span>
   <h2 id={titleId}>{name}</h2></div><button className="secondary" onClick={()=>dialog.current?.close()}>Voltar ao plano</button></header>
   <div className="preview-phases" role="group" aria-label="Fases do plano">{phases.map((item,index)=>
    <button className={index===phaseIndex?'primary':'secondary'} key={item.name} aria-pressed={index===phaseIndex} onClick={()=>setPhaseIndex(index)}>{item.name}</button>
   )}</div>
   <div className="preview-layout"><DocaV2Map intentions={phase.groups}/>
   <section aria-live="polite"><h3>{phase.name}</h3><p>{phase.detail}</p>
   {phase.groups.length>0&&<ul className="preview-roster">{phase.groups.map(group=><li key={group.area}>
    <strong>{areas[group.area as Placement]??DOCA_V2_AREAS[group.area].name} · {group.players.length} {group.players.length===1?'atleta':'atletas'}</strong>
    {group.players.length>0&&<span>{group.players.map(p=>p.name).join(' · ')}</span>}
   </li>)}</ul>}
   <h4>{instruction}</h4>{order&&<p>{order}</p>}</section></div></>}
  </dialog>
 </>;
}
