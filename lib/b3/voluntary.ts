/**
 * INC-09B.2 (packages A and B) · Scrim and Amistoso played by simulation on the same engine as the official series.
 * One call plays one map and returns the new condition; the caller writes it before showing anything, so reloading never
 * re-rolls a result. No NP, CP, revenue or win bonus: only energy, XP and history.
 */
import {sha256} from '../../src/hash.ts';
import {ENGINE_VERSION} from '../../src/rules.ts';
import {MECHANICS} from '../../src/content.ts';
import {ATTACKS,DEFENSES} from '../../src/strategies.ts';
import type {AttackPlan,DefensePlan,TeamPlan} from '../../src/tactical-types.ts';
import {ATHLETES,CATALOG} from './catalog.ts';
import type {Athlete} from './athletes.ts';
import {UNIT,TRAIN_MIN_ABOVE,addXp,baseXp,effective,energyOf,fatigueOf,masteryOf,vital} from './condition.ts';
import type {Condition} from './condition.ts';
import {KIND_LABEL,MAPS,NEEDS_ABOVE,FRIENDLIES_PER_DAY,nameOf,officialFor} from './agenda.ts';
import type {Ctx,Change,Directive,Invite,Kind,MatchRecord,PlayerLine,VMap} from './agenda.ts';
import {simulateMap} from './engine-adapter.ts';
import {B3_BALANCE} from './balance.ts';
import {PROVISIONAL} from './repertory.ts';

export const MAP_ENERGY:Record<Kind,number>={scrim:9,amistoso:10};
export const XP_PERCENT:Record<Kind,number>={scrim:40,amistoso:35};
/** Attribute index and share of the XP. Scrim: Comunicação, Disciplina, Utilitários, Posicionamento. Amistoso: Posicionamento, Leitura, Utilitários, Comunicação. */
export const XP_SHARE:Record<Kind,readonly (readonly [number,number])[]>={scrim:[[5,35],[6,25],[4,25],[2,15]],amistoso:[[2,40],[3,30],[4,20],[5,10]]};
const ATTACK_KEYS=Object.keys(ATTACKS) as AttackPlan[],DEFENSE_KEYS=Object.keys(DEFENSES) as DefensePlan[];
export const MECHANICS_ID=sha256(JSON.stringify(MECHANICS)).slice(0,12);
const hash=(t:string)=>parseInt(sha256(t).slice(0,8),16);

/** The manager's plan for a round. Every option only chooses among strategies the engine already has. */
export function planFor(d:Directive|null,mine:string,round:number):TeamPlan{
 const base=PROVISIONAL.plan(mine,'A',round);
 if(d?.mode==='ofensivo')return {...base,attack:ATTACK_KEYS[round%ATTACK_KEYS.length]};
 if(d?.mode==='defensivo')return {...base,defense:DEFENSE_KEYS[round%DEFENSE_KEYS.length]};
 if(d?.mode==='especifica')return {...base,attack:d.attack as AttackPlan,defense:d.defense as DefensePlan};
 return base;
}
function directiveProblem(d:Directive|null):string|null{
 if(!d||d.mode==='equilibrado'||d.mode==='ofensivo'||d.mode==='defensivo')return null;
 if(d.mode==='especifica')return d.attack in ATTACKS&&d.defense in DEFENSES?null:'Estratégia desconhecida.';
 return d.mode==='composicao'?null:'Diretriz desconhecida.';
}
const rosterOf=(x:Ctx,slot:string):readonly string[]=>slot===x.mine?x.roster:CATALOG.clubs[slot]??[];
const squad=(ids:readonly string[])=>ids.map(i=>ATHLETES.get(i)!);
export const recordOf=(x:Ctx,id:string)=>x.condition.agenda.matches.find(m=>m.id===id);

/** Why the next map of this reservation cannot be played now, or null. */
export function playProblem(x:Ctx,id:string):string|null{
 const i=x.condition.agenda.invites.find(v=>v.id===id);
 if(!i||(i.status!=='confirmado'&&i.status!=='iniciado'))return 'Esta partida não está mais disponível.';
 if(i.date!==x.day)return 'A partida só pode ser disputada na data marcada.';
 if(officialFor(x,x.mine,x.day)||officialFor(x,i.slot,x.day))return 'Data reservada a competição oficial.';
 const started=i.status==='iniciado',lock=x.condition.lock;
 if(!started&&lock?.day===x.day&&!(i.kind==='amistoso'&&lock.kind==='amistoso'))return 'Sua equipe já fez a atividade de hoje.';
 const others=x.condition.agenda.matches.filter(m=>m.id!==id).map(m=>x.condition.agenda.invites.find(v=>v.id===m.id)!).filter(v=>v.date===x.day&&v.kind===i.kind);
 if(others.some(v=>v.slot===i.slot))return 'Vocês já se enfrentaram hoje.';
 if(others.length>=(i.kind==='scrim'?1:FRIENDLIES_PER_DAY))return 'Limite do dia atingido.';
 // Starting needs the full-session margin; each later map only needs the minimum.
 const min=started?TRAIN_MIN_ABOVE:NEEDS_ABOVE[i.kind],low=(ids:readonly string[])=>Math.min(...ids.map(a=>energyOf(x.condition,a)));
 if(low(x.roster)<=min)return `Há titular com energia ${min} ou menos.`;
 if(low(rosterOf(x,i.slot))<=min)return 'O rival não tem energia para continuar.';
 const rec=recordOf(x,id);
 if(rec&&rec.mechanics!==MECHANICS_ID)return 'As regras da partida mudaram nesta versão: encerre a sessão.';
 return null;
}
function train(c:Condition,team:readonly Athlete[],kind:Kind):{condition:Condition;points:number}{
 let points=0;const athletes={...c.athletes};
 for(const a of team){
  const v=vital(c,a.id),units=baseXp(a.potential)*UNIT*XP_PERCENT[kind]/100;
  const next=addXp(a,v,XP_SHARE[kind].map(([i,share])=>[i,Math.round(units*share/100)] as const));
  points+=next.up.reduce((n,u,i)=>n+u-v.up[i],0);
  athletes[a.id]={...next,energy:Math.max(0,next.energy-MAP_ENERGY[kind])};
 }
 return {condition:{...c,athletes},points};
}
const replaceInvite=(c:Condition,id:string,patch:Partial<Invite>):Invite[]=>c.agenda.invites.map(i=>i.id===id?{...i,...patch}:i);
const summary=(maps:readonly VMap[])=>({won:maps.filter(m=>m.a>m.b).length,lost:maps.filter(m=>m.b>m.a).length,scores:maps.map(m=>`${m.a}-${m.b}`).join(', ')});

/** Plays the next map. The directive only applies to Scrim; an Amistoso uses the default plan. */
export function playMap(x:Ctx,id:string,directive:Directive|null):Change{
 const problem=playProblem(x,id)??directiveProblem(directive);if(problem)throw new Error(problem);
 const i=x.condition.agenda.invites.find(v=>v.id===id)!,kind=i.kind,prior=recordOf(x,id),no=(prior?.maps.length??0)+1;
 const applied=kind==='scrim'?directive??{mode:'equilibrado' as const}:null;
 const baseMine=squad(x.roster),baseRival=squad(rosterOf(x,i.slot));
 const seed=hash(`voluntary:${x.salt}:${id}:M${no}`),attacker=(hash(`side:${x.salt}:${id}`)+no)%2===0?'A' as const:'B' as const;
 const balance=prior?.maps.length?(prior.maps[0].balance===B3_BALANCE?B3_BALANCE??null:null):B3_BALANCE??null;
 const attack:[number,number]=[0,0],defense:[number,number]=[0,0],kills:Record<string,number>={},deaths:Record<string,number>={};
 const r=simulateMap(baseMine.map(a=>effective(a,x.condition)),baseRival.map(a=>effective(a,x.condition)),{
  id:`${id}:M${no}`,seed,initialAttack:attacker,balance,
  fatigue:a=>fatigueOf(energyOf(x.condition,a)),trained:(a,agent)=>masteryOf(x.condition,a,agent).up,
  agentsA:applied?.mode==='composicao'?applied.agents:undefined,
  plan:(side,round)=>side==='A'?planFor(applied,x.mine,round):PROVISIONAL.plan(i.slot,side,round),
  onRound:(attacking,winner,events)=>{
   const tally=attacking==='A'?attack:defense;tally[winner==='A'?0:1]++;
   // `eliminated`: actor is the victim, target is who eliminated.
   for(const e of events)if(e.kind==='eliminated'&&e.actor){deaths[e.actor]=(deaths[e.actor]??0)+1;if(e.target)kills[e.target]=(kills[e.target]??0)+1;}
  },
 });
 const lines=(team:readonly Athlete[],side:'A'|'B'):PlayerLine[]=>team.map(a=>({id:a.id,team:side,k:kills[`${side}:${a.id}`]??0,d:deaths[`${side}:${a.id}`]??0}));
 const mineGain=train(x.condition,baseMine,kind),trained=train(mineGain.condition,baseRival,kind).condition;
 const map:VMap={no,seed,attacker,a:r.scoreA,b:r.scoreB,directive:applied,attack,defense,players:[...lines(baseMine,'A'),...lines(baseRival,'B')],points:mineGain.points,...(balance?{balance}:{})};
 const record:MatchRecord={id,mechanics:MECHANICS_ID,engine:ENGINE_VERSION,repertory:PROVISIONAL.id,maps:[...(prior?.maps??[]),map]};
 const done=record.maps.length===MAPS[kind];
 const old=x.condition.history.find(e=>e.day===x.day);
 const condition:Condition={...trained,lock:{day:x.day,kind},
  history:[...trained.history.filter(e=>e.day!==x.day),{day:x.day,kind,points:(old?.points??0)+mineGain.points}],
  agenda:{...trained.agenda,invites:replaceInvite(trained,id,{status:done?'concluido':'iniciado',...(done?{closed:x.day}:{})}),matches:[...trained.agenda.matches.filter(m=>m.id!==id),record]}};
 const s=summary(record.maps);
 const notes=done?[{id:`played:${id}`,day:x.day,kind:'agenda' as const,title:`${KIND_LABEL[kind]} concluído: ${nameOf(i.slot)}`,body:kind==='scrim'?`Mapas ${s.won}–${s.lost} (${s.scores}). Sessão privada.`:`${s.won?'Vitória':'Derrota'} por ${s.scores}.`}]:[];
 return {condition,notes};
}
/** The manager ends a Scrim between maps: it counts as done, with no XP or cost for the maps not played. */
export function finishSession(x:Ctx,id:string):Change{
 const i=x.condition.agenda.invites.find(v=>v.id===id);
 if(!i||i.status!=='iniciado')throw new Error('Não há sessão em andamento.');
 return {condition:{...x.condition,agenda:{...x.condition.agenda,invites:replaceInvite(x.condition,id,{status:'parcial',closed:x.day,reason:'Encerrada pelo manager.'})}},notes:[]};
}
