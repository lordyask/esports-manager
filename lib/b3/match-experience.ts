import {AGENTS} from '../../src/abilities.ts';
import type {Agent} from '../../src/abilities.ts';
import {MECHANICS} from '../../src/content.ts';
import {createMap,attackingTeam} from '../../src/map.ts';
import type {Attributes} from '../../src/rules.ts';
import type {Plan} from '../../src/economy.ts';
import type {Profile,TeamPlan,SimEvent} from '../../src/tactical-types.ts';
import {DOCA_V2_AREAS} from '../../src/doca-v2.ts';
import type {DocaArea} from '../../src/doca-v2.ts';
import {advanceSession,automaticBuys} from '../game.ts';
import type {Session} from '../game.ts';
import {ovr} from './athletes.ts';
import type {Athlete,Role} from './athletes.ts';
import {pickAgents,ROLE} from './engine-adapter.ts';
import type {SeriesResult} from './standings.ts';

/**
 * Match Experience (ME-01 … ME-03). Pure logic on top of the EXISTING engine: nothing here changes simulation rules.
 * The match played here is an exhibition on Doca V2 against the real next opponent. It is never written to the save
 * and never touches the competition (the official interactive match is INC-06, still on hold).
 */
export const FORM_LENGTH=5;
export const avg=(xs:readonly number[])=>xs.length?xs.reduce((n,x)=>n+x,0)/xs.length:0;
export const teamOvr=(team:readonly Athlete[])=>avg(team.map(ovr));
/** Mean of each of the eight attributes over the five athletes. */
export const teamAttrs=(team:readonly Athlete[]):number[]=>Array.from({length:8},(_,i)=>avg(team.map(a=>a.attrs[i])));

export interface Row {id:string;win:boolean;vs:string;score:string;part:number;mine:boolean;}
export interface Dossier {
 mine:{id:string;name:string;tag:string;ovr:number;team:Athlete[]};
 opp:{id:string;name:string;tag:string;ovr:number;team:Athlete[]};
 attrsMine:number[];attrsOpp:number[];
 formMine:boolean[];formOpp:boolean[];
 direct:{mine:number;opp:number;rows:Row[]};
 lastOpp:Row[];
 played:number;
}
const won=(r:SeriesResult,id:string)=>r.winner===id;
const score=(r:SeriesResult,id:string)=>{const w=r.maps.filter(m=>(r.a===id?m.a>m.b:m.b>m.a)).length;return `${w}–${r.maps.length-w}`;};
/** Real data only: results come from the registered competition; with no results the lists are empty (never invented). */
export function buildDossier(o:{mineId:string;oppId:string;mine:readonly Athlete[];opp:readonly Athlete[];results:readonly SeriesResult[];nameOf:(id:string)=>string;tagOf:(id:string)=>string}):Dossier{
 const of=(id:string)=>o.results.filter(r=>r.a===id||r.b===id).sort((x,y)=>x.day-y.day);
 const rows=(id:string,list:SeriesResult[]):Row[]=>list.map((r,i)=>({id:r.id,win:won(r,id),vs:o.nameOf(r.a===id?r.b:r.a),score:score(r,id),part:r.round,mine:id===o.mineId})).slice(-FORM_LENGTH).reverse().map((x,i,a)=>({...x,part:x.part||a.length-i}));
 const mineAll=of(o.mineId),oppAll=of(o.oppId);
 const direct=o.results.filter(r=>(r.a===o.mineId&&r.b===o.oppId)||(r.a===o.oppId&&r.b===o.mineId)).sort((x,y)=>x.day-y.day);
 return {
  mine:{id:o.mineId,name:o.nameOf(o.mineId),tag:o.tagOf(o.mineId),ovr:teamOvr(o.mine),team:[...o.mine]},
  opp:{id:o.oppId,name:o.nameOf(o.oppId),tag:o.tagOf(o.oppId),ovr:teamOvr(o.opp),team:[...o.opp]},
  attrsMine:teamAttrs(o.mine),attrsOpp:teamAttrs(o.opp),
  formMine:mineAll.slice(-FORM_LENGTH).map(r=>won(r,o.mineId)),formOpp:oppAll.slice(-FORM_LENGTH).map(r=>won(r,o.oppId)),
  direct:{mine:direct.filter(r=>won(r,o.mineId)).length,opp:direct.filter(r=>won(r,o.oppId)).length,rows:rows(o.mineId,direct).map(r=>({...r,part:r.part}))},
  lastOpp:rows(o.oppId,oppAll),
  played:oppAll.length,
 };
}

/* ---------------- Locker room: configuration of the five ---------------- */
export interface Slot {athlete:Athlete;agent:Agent;role:Role;captain:boolean;}
export const FAMILIAR=[85,65,45] as const;
export function familiarityOf(a:Athlete,agent:Agent){const i=[a.main,a.second,a.third].indexOf(agent);return i<0?10:FAMILIAR[i];}
export const familiarityLabel=(a:Athlete,agent:Agent)=>['Principal','Segundo','Terceiro'][[a.main,a.second,a.third].indexOf(agent)]??'Pouca familiaridade';
/** Default configuration = what the engine adapter already uses for every AI club. */
export function defaultSlots(team:readonly Athlete[]):Slot[]{
 const picks=pickAgents(team);
 const first=team.findIndex(a=>a.igl);
 return team.map((a,i)=>({athlete:a,agent:picks[i].agent,role:a.role,captain:i===first}));
}
/** Returns the first problem that blocks the match, or null. Agents must be distinct inside the team. */
export function slotsProblem(slots:readonly Slot[]):string|null{
 if(slots.length!==5)return 'A equipe precisa de cinco atletas.';
 if(new Set(slots.map(s=>s.agent)).size!==5)return 'Cada atleta precisa de um agente diferente.';
 if(slots.filter(s=>s.captain).length>1)return 'Defina no máximo um capitão.';
 return null;
}
export const attributesOf=(a:Athlete)=>a.attrs as Attributes;

/* ---------------- Strategy options (real engine catalog) ---------------- */
export type Economy='eco'|'semi'|'full';
export const ECONOMY_LABEL:Record<Economy,string>={eco:'Eco',semi:'Semi',full:'Forte'};

/* ---------------- Match run ---------------- */
export interface Run {session:Session;mine:Slot[];opp:Athlete[];oppId:string;done:boolean;score:{mine:number;opp:number};history:('V'|'D')[];}
const profile=(team:'A'|'B',s:Slot|{athlete:Athlete;agent:Agent;role:Role;captain:boolean}):Profile=>({id:`${team}:${s.athlete.id}`,team,agent:s.agent,role:ROLE[s.role],igl:s.captain,attrs:attributesOf(s.athlete),agentFamiliarity:familiarityOf(s.athlete,s.agent),mapFamiliarity:50,morale:70,fatigue:10,weapon:s.role==='Main OP'?'precision':'basic',shield:0,charges:[false,false,false],ult:0});
export function createRun(o:{id:string;seed:number;mine:readonly Slot[];opp:readonly Athlete[];oppId:string;initialAttack?:'A'|'B'}):Run{
 const oppSlots=defaultSlots(o.opp);
 const profiles=[...o.mine.map(s=>profile('A',s)),...oppSlots.map(s=>profile('B',s))];
 const names=Object.fromEntries([...o.mine.map(s=>[`A:${s.athlete.id}`,s.athlete.nick]),...oppSlots.map(s=>[`B:${s.athlete.id}`,s.athlete.nick])]);
 const acc=(t:'A'|'B')=>profiles.filter(p=>p.team===t).map(p=>({id:p.id,credits:1000,weapon:p.weapon,shield:0,charges:p.charges,ult:0}));
 const session:Session={mechanics:structuredClone(MECHANICS),id:o.id,map:'doca-v2',seed:o.seed,profiles,names,state:createMap(acc('A'),acc('B'),o.initialAttack??'A'),records:[]};
 return {session,mine:[...o.mine],opp:[...o.opp],oppId:o.oppId,done:false,score:{mine:0,opp:0},history:[]};
}
/** Who attacks in the round that is about to be played. */
export const attackingNow=(r:Run):'A'|'B'=>attackingTeam(r.session.state);
export const roundNumber=(r:Run)=>r.session.state.rounds+1;
export const defaultEconomy=(r:Run):Economy=>automaticBuys(r.session) as Plan;

/** Opponent plans come from a replaceable provider (provisional repertory today). */
export interface Opponent {plan(round:number,side:'A'|'B'):TeamPlan;}
export interface Step {run:Run;replay:Replay;}
export function stepRound(run:Run,plan:TeamPlan,economy:Economy,opp:Opponent):Step{
 const round=run.session.state.rounds;
 const s=advanceSession(run.session,{id:`${run.session.id}:round:${round}`,revision:round,buys:economy,plans:{A:plan,B:opp.plan(round,'B')}});
 const rec=s.records[s.records.length-1],sc=s.state.score as unknown as Record<'A'|'B',number>;
 const next:Run={...run,session:s,done:s.state.phase==='finished',score:{mine:sc.A,opp:sc.B},history:[...run.history,rec.result.winner==='A'?'V':'D']};
 return {run:next,replay:buildReplay(run,rec.result.events as SimEvent[],rec.result.at,rec.result.winner,rec.result.reason,attackingTeam({initialAttack:run.session.state.initialAttack,rounds:round}))};
}

/* ---------------- Replay of one simulated round ---------------- */
export interface Frame {at:number;title:string;sub:string;mine?:boolean;}
export interface Replay {end:number;winner:'A'|'B';reason:string;attacking:'A'|'B';frames:Frame[];life:Record<string,{at:number;pct:number}[]>;where:Record<string,{at:number;area:DocaArea}[]>;down:Record<string,number>;}
/** Engine life pool is 10000 (shield is absorbed first and is not exposed in events), so the bar is an estimate from raw damage; only an `eliminated` event takes it to 0. */
const LIFE=10000;
const REASON:Record<string,string>={defenders_eliminated:'Defensores eliminados',attackers_eliminated:'Atacantes eliminados',timeout:'Tempo esgotado',detonated:'Bomba detonada',defused:'Bomba desarmada'};
const AREA=(e:SimEvent)=>e.sector&&e.sector in DOCA_V2_AREAS?e.sector as DocaArea:null;
export function buildReplay(run:Run,events:readonly SimEvent[],end:number,winner:'A'|'B',reason:string,attacking:'A'|'B'):Replay{
 const names=run.session.names,nick=(id?:string)=>id?names[id]??id:'';
 const frames:Frame[]=[],life:Replay['life']={},where:Replay['where']={},down:Record<string,number>={},hurt:Record<string,number>={};
 const mineId=(id?:string)=>!!id&&id.startsWith('A:');
 for(const s of run.mine){const id=`A:${s.athlete.id}`;life[id]=[{at:0,pct:100}];where[id]=[];}
 frames.push({at:0,title:'Round iniciado',sub:'Estratégia em execução'});
 let contact=false;
 for(const e of events){
  if((e.kind==='move_start'||e.kind==='arrived')&&e.actor&&where[e.actor]){const a=AREA(e);if(a)where[e.actor].push({at:e.at,area:a});}
  if(e.kind==='weapon_damage'&&e.target&&life[e.target]&&down[e.target]===undefined){hurt[e.target]=(hurt[e.target]??0)+(e.amount??0);const pct=Math.max(1,Math.round(100*(1-hurt[e.target]/LIFE)));life[e.target].push({at:e.at,pct});frames.push({at:e.at,title:`${nick(e.target)} sofreu dano`,sub:'Atualização de condição',mine:true});}
  if(e.kind==='first_contact'&&!contact){contact=true;frames.push({at:e.at,title:'Contato detectado',sub:'Informação da equipe'});}
  if(e.kind==='eliminated'&&e.target){
   if(life[e.target]){down[e.target]=e.at;life[e.target].push({at:e.at,pct:0});frames.push({at:e.at,title:`${nick(e.target)} eliminado`,sub:'Perda da equipe',mine:true});}
   else frames.push({at:e.at,title:'Adversário eliminado',sub:`${nick(e.target)} caiu`});
  }
  if(e.kind==='planted')frames.push({at:e.at,title:'Bomba plantada',sub:e.sector?`Ponto ${e.sector}`:'Ponto de plantio'});
  if(e.kind==='defused'||e.kind==='detonate')frames.push({at:e.at,title:e.kind==='defused'?'Bomba desarmada':'Bomba detonada',sub:'Fim da ameaça'});
 }
 frames.sort((a,b)=>a.at-b.at);
 void mineId;
 return {end,winner,reason:REASON[reason]??reason,attacking,frames,life,where,down};
}
export const lifeAt=(r:Replay,id:string,t:number)=>{const l=r.life[id]??[];let p=100;for(const x of l)if(x.at<=t)p=x.pct;return p;};
export const areaAt=(r:Replay,id:string,t:number):DocaArea|null=>{const l=r.where[id]??[];let a:DocaArea|null=null;for(const x of l)if(x.at<=t)a=x.area;return a;};
export const clock=(ms:number)=>`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
export const pos=(a:DocaArea)=>DOCA_V2_AREAS[a];
export {AGENTS};
