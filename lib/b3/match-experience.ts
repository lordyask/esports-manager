import {AGENTS} from '../../src/abilities.ts';
import type {Agent} from '../../src/abilities.ts';
import {MECHANICS} from '../../src/content.ts';
import {deciderFor} from './overtime.ts';
import {B3_BALANCE} from './balance.ts';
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
import {leadership} from '../../src/motor-r2.ts';
import {pickAgents,ROLE,shownBy} from './engine-adapter.ts';
import {habit} from './repertory.ts';
import type {Shown} from './repertory.ts';
import type {SeriesResult} from './standings.ts';

/**
 * Match Experience (ME-01 … ME-03). Pure logic on top of the EXISTING engine: nothing here changes simulation rules.
 * A Run is one map on Doca V2. As a demonstration it is never written to the save; the official series (INC-06) is in official.ts.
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
type Played=Omit<SeriesResult,'conf'>;
const won=(r:Played,id:string)=>r.winner===id;
const score=(r:Played,id:string)=>{const w=r.maps.filter(m=>(r.a===id?m.a>m.b:m.b>m.a)).length;return `${w}–${r.maps.length-w}`;};
/** Real data only: results come from the registered competition; with no results the lists are empty (never invented). */
export function buildDossier(o:{mineId:string;oppId:string;mine:readonly Athlete[];opp:readonly Athlete[];results:readonly Played[];nameOf:(id:string)=>string;tagOf:(id:string)=>string}):Dossier{
 const of=(id:string)=>o.results.filter(r=>r.a===id||r.b===id).sort((x,y)=>x.day-y.day);
 const rows=(id:string,list:Played[]):Row[]=>list.map((r,i)=>({id:r.id,win:won(r,id),vs:o.nameOf(r.a===id?r.b:r.a),score:score(r,id),part:r.round,mine:id===o.mineId})).slice(-FORM_LENGTH).reverse().map((x,i,a)=>({...x,part:x.part||a.length-i}));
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
 // With two IGLs, the better leader: the one the engine follows.
 const first=team.reduce((b,a,i)=>a.igl&&(b<0||leadership(a.attrs)>leadership(team[b].attrs))?i:b,-1);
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
export interface Run {session:Session;mine:Slot[];opp:Athlete[];oppId:string;done:boolean;score:{mine:number;opp:number};history:('V'|'D')[];stats:Record<string,Kda>;}
const profile=(team:'A'|'B',s:Slot|{athlete:Athlete;agent:Agent;role:Role;captain:boolean},fatigue=10,trained=0):Profile=>({id:`${team}:${s.athlete.id}`,team,agent:s.agent,role:ROLE[s.role],roleFit:s.role===s.athlete.role?1:.5,igl:s.captain,attrs:attributesOf(s.athlete),agentFamiliarity:Math.min(100,familiarityOf(s.athlete,s.agent)+trained),mapFamiliarity:50,morale:70,fatigue,weapon:s.role==='Main OP'?'precision':'basic',shield:0,charges:[false,false,false],ult:0});
export function createRun(o:{id:string;seed:number;mine:readonly Slot[];opp:readonly Athlete[];oppId:string;initialAttack?:'A'|'B';/** who attacks the 41st round; drawn from the seed when absent */decider?:'A'|'B';fatigue?:(id:string)=>number;trained?:(id:string,agent:string)=>number}):Run{
 const oppSlots=defaultSlots(o.opp);
 const profiles=[...o.mine.map(s=>profile('A',s,o.fatigue?.(s.athlete.id),o.trained?.(s.athlete.id,s.agent))),...oppSlots.map(s=>profile('B',s,o.fatigue?.(s.athlete.id),o.trained?.(s.athlete.id,s.agent)))];
 const names=Object.fromEntries([...o.mine.map(s=>[`A:${s.athlete.id}`,s.athlete.nick]),...oppSlots.map(s=>[`B:${s.athlete.id}`,s.athlete.nick])]);
 const acc=(t:'A'|'B')=>profiles.filter(p=>p.team===t).map(p=>({id:p.id,credits:1000,weapon:p.weapon,shield:0,charges:p.charges,ult:0}));
 const session:Session={mechanics:structuredClone(MECHANICS),id:o.id,map:'doca-v2',seed:o.seed,profiles,names,state:createMap(acc('A'),acc('B'),o.initialAttack??'A',undefined,o.decider?{...deciderFor(o.seed),attacking:o.decider}:deciderFor(o.seed)),records:[],...(B3_BALANCE?{balance:B3_BALANCE}:{})};
 return {session,mine:[...o.mine],opp:[...o.opp],oppId:o.oppId,done:false,score:{mine:0,opp:0},history:[],stats:{}};
}
/** Who attacks in the round that is about to be played. */
export const attackingNow=(r:Run):'A'|'B'=>attackingTeam(r.session.state);
/** What the manager has been repeating on the side about to be played; the opponent tends to answer it. */
export function repeated(r:Run,past:readonly Shown[]=shownBy(r.session,'A')):{plan:string|null;site:'A'|'B'|null}{
 const attacking=attackingNow(r)==='A',seen=past.filter(p=>p.attacked===attacking).map(p=>p.plan);
 return {plan:habit(seen.map(p=>attacking?p.attack:p.defense)),site:attacking?habit(seen.map(p=>p.site)):null};
}
export const roundNumber=(r:Run)=>r.session.state.rounds+1;
export const defaultEconomy=(r:Run):Economy=>automaticBuys(r.session) as Plan;

/** Opponent plans come from a replaceable provider (provisional repertory today). */
export interface Opponent {plan(round:number,side:'A'|'B',/** what the manager already showed in this map */past:Shown[]):TeamPlan;}
export interface Step {run:Run;replay:Replay;}
export function stepRound(run:Run,plan:TeamPlan,economy:Economy,opp:Opponent):Step{
 const round=run.session.state.rounds;
 const s=advanceSession(run.session,{id:`${run.session.id}:round:${round}`,revision:round,buys:economy,plans:{A:plan,B:opp.plan(round,'B',shownBy(run.session,'A'))}});
 const rec=s.records[s.records.length-1],sc=s.state.score as unknown as Record<'A'|'B',number>;
 const next:Run={...run,session:s,done:s.state.phase==='finished',score:{mine:sc.A,opp:sc.B},history:[...run.history,rec.result.winner==='A'?'V':'D'],stats:{}};
 const replay=buildReplay(run,rec.result.events as SimEvent[],rec.result.at,rec.result.winner,rec.result.reason,attackingTeam(run.session.state));
 next.stats=addTally(run.stats,replay.tally,replay.end);
 return {run:next,replay};
}

/* ---------------- Replay of one simulated round ---------------- */
export interface Frame {at:number;title:string;sub:string;mine?:boolean;}
export interface Replay {end:number;winner:'A'|'B';reason:string;attacking:'A'|'B';frames:Frame[];life:Record<string,{at:number;pct:number}[]>;where:Record<string,{at:number;area:DocaArea;kind:'go'|'at'}[]>;down:Record<string,number>;tally:Tally[];plants:{at:number;site:string}[];contacts:{at:number;area:DocaArea|null}[];defuser?:string;/** a team gave up the round to keep its weapons */save?:{at:number;team:'A'|'B'};}
/** K/D/A: kills and deaths come from `eliminated` events (actor = victim, target = killer). An assist is credited to a teammate of the killer who dealt weapon damage to that victim earlier in the round. */
export interface Kda {k:number;d:number;a:number;}
export interface Tally {at:number;killer:string;victim:string;assists:string[];}
export const addTally=(base:Record<string,Kda>,t:readonly Tally[],upTo:number):Record<string,Kda>=>{const o:Record<string,Kda>={};for(const k in base)o[k]={...base[k]};const g=(id:string)=>(o[id]??={k:0,d:0,a:0});for(const x of t)if(x.at<=upTo){g(x.killer).k++;g(x.victim).d++;for(const a of x.assists)g(a).a++;}return o;};
/** Engine life pool is 10000 (shield is absorbed first and is not exposed in events), so the bar is an estimate from raw damage; only an `eliminated` event takes it to 0. */
const LIFE=10000;
const REASON:Record<string,string>={defenders_eliminated:'Defensores eliminados',attackers_eliminated:'Atacantes eliminados',time_expired:'Tempo esgotado',detonation:'Bomba detonada',mutual_elimination:'Eliminação simultânea',defused:'Bomba desarmada'};
const AREA=(e:SimEvent)=>e.sector&&e.sector in DOCA_V2_AREAS?e.sector as DocaArea:null;
export function buildReplay(run:Run,events:readonly SimEvent[],end:number,winner:'A'|'B',reason:string,attacking:'A'|'B'):Replay{
 const names=run.session.names,nick=(id?:string)=>id?names[id]??id:'';
 const frames:Frame[]=[],life:Replay['life']={},where:Replay['where']={},down:Record<string,number>={},hurt:Record<string,number>={},tally:Tally[]=[],plants:Replay['plants']=[],contacts:Replay['contacts']=[],shooters:Record<string,Set<string>>={};
 const mineId=(id?:string)=>!!id&&id.startsWith('A:');
 for(const id of [...run.mine.map(s=>`A:${s.athlete.id}`),...run.opp.map(a=>`B:${a.id}`)]){life[id]=[{at:0,pct:100}];where[id]=[];}
 frames.push({at:0,title:'Round iniciado',sub:'Estratégia em execução'});
 let contact=false,defuser:string|undefined,save:Replay['save'];
 for(const e of events){
  if((e.kind==='move_start'||e.kind==='arrived')&&e.actor&&where[e.actor]){const a=AREA(e);if(a)where[e.actor].push({at:e.at,area:a,kind:e.kind==='move_start'?'go':'at'});}
  if(e.kind==='weapon_damage'&&e.actor&&e.target)(shooters[e.target]??=new Set()).add(e.actor);
  if(e.kind==='weapon_damage'&&e.target&&life[e.target]&&down[e.target]===undefined){hurt[e.target]=(hurt[e.target]??0)+(e.amount??0);const pct=Math.max(1,Math.round(100*(1-hurt[e.target]/LIFE)));life[e.target].push({at:e.at,pct});if(mineId(e.target))frames.push({at:e.at,title:`${nick(e.target)} sofreu dano`,sub:'Atualização de condição',mine:true});}
  if(e.kind==='first_contact'){contacts.push({at:e.at,area:AREA(e)});}
  if(e.kind==='first_contact'&&!contact){contact=true;frames.push({at:e.at,title:'Contato detectado',sub:'Informação da equipe'});}
  if(e.kind==='eliminated'&&e.actor){
   const victim=e.actor,killer=e.target??'';
   tally.push({at:e.at,killer,victim,assists:[...(shooters[victim]??[])].filter(x=>x!==killer&&x[0]===killer[0])});
   down[victim]=e.at;life[victim].push({at:e.at,pct:0});
   if(mineId(victim))frames.push({at:e.at,title:`${nick(victim)} eliminado`,sub:`Abatido por ${nick(killer)}`,mine:true});
   else frames.push({at:e.at,title:'Adversário eliminado',sub:`${nick(victim)} abatido por ${nick(killer)}`});
  }
  if(e.kind==='planted')plants.push({at:e.at,site:e.sector??''});
  if(e.kind==='planted')frames.push({at:e.at,title:'Bomba plantada',sub:e.sector?`Ponto ${e.sector}`:'Ponto de plantio'});
  if(e.kind==='defused')defuser=e.actor;
  if(e.kind==='save_call'&&e.team){save??={at:e.at,team:e.team};frames.push({at:e.at,title:e.team==='A'?`${nick(e.actor)} mandou guardar as armas`:'Adversário recua para guardar as armas',sub:e.detail==='no time left'?'Sem tempo para desarmar':'Em desvantagem no round',mine:e.team==='A'});}
  if(e.kind==='defused')frames.push({at:e.at,title:'Bomba desarmada',sub:'Fim da ameaça'});
  if(e.kind==='round_end'&&e.detail==='detonation')frames.push({at:e.at,title:'Bomba detonada',sub:'Round encerrado'});
  if(e.kind==='round_end'&&e.detail==='time_expired')frames.push({at:e.at,title:'Tempo esgotado',sub:'Round encerrado'});
 }
 frames.sort((a,b)=>a.at-b.at);
 void mineId;
 return {end,winner,reason:REASON[reason]??reason,attacking,frames,life,where,down,tally,plants,contacts,...(defuser?{defuser}:{}),...(save?{save}:{})};
}
export const lifeAt=(r:Replay,id:string,t:number)=>{const l=r.life[id]??[];let p=100;for(const x of l)if(x.at<=t)p=x.pct;return p;};
export const areaAt=(r:Replay,id:string,t:number):DocaArea|null=>{const l=r.where[id]??[];let a:DocaArea|null=null;for(const x of l)if(x.at<=t)a=x.area;return a;};
export const clock=(ms:number)=>`${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}`;
export const pos=(a:DocaArea)=>DOCA_V2_AREAS[a];
export {AGENTS};

const START=(attacking:boolean):DocaArea=>attacking?'attack':'defense';
/** Position in the Doca V2 area graph, interpolated along the edge while a unit is moving. */
export function posAt(r:Replay,id:string,t:number,attacking:boolean):{x:number;y:number}{
 const l=r.where[id]??[];let from:DocaArea=START(attacking),i=-1;
 for(let k=0;k<l.length&&l[k].at<=t;k++)i=k;
 if(i<0)return DOCA_V2_AREAS[from];
 const cur=l[i];
 if(cur.kind==='at')return DOCA_V2_AREAS[cur.area];
 for(let k=i-1;k>=0;k--){from=l[k].area;break;}
 let end=l.find((x,k)=>k>i&&x.kind==='at'&&x.area===cur.area);
 const to=DOCA_V2_AREAS[cur.area],f=DOCA_V2_AREAS[from];
 if(!end)return to;
 const p=Math.min(1,Math.max(0,(t-cur.at)/Math.max(1,end.at-cur.at)));
 return {x:f.x+(to.x-f.x)*p,y:f.y+(to.y-f.y)*p};
}
export const killsAt=(r:Replay,t:number)=>r.tally.filter(x=>x.at<=t);

/* ---------------- Round summary ---------------- */
export interface Story {kind:'multi'|'defuse'|'plant'|'opening'|'clock'|'save';who?:string;mine?:boolean;text:string;}
/** One registered fact of the round, the most notable first. It states what happened, never why the round was won. */
export function roundStory(run:Run,r:Replay):Story{
 const nick=(id:string)=>run.session.names[id]??id,isMine=(id:string)=>id[0]==='A',club=(id:string)=>isMine(id)?'':' (adversário)';
 const count:Record<string,number>={};for(const t of r.tally)if(t.killer)count[t.killer]=(count[t.killer]??0)+1;
 const top=Object.keys(count).sort((a,b)=>count[b]-count[a]||Number(isMine(b))-Number(isMine(a)))[0];
 if(top&&count[top]>=3)return {kind:'multi',who:top,mine:isMine(top),text:`${nick(top)}${club(top)}: ${count[top]} eliminações no round.`};
 if(r.defuser)return {kind:'defuse',who:r.defuser,mine:isMine(r.defuser),text:`${nick(r.defuser)}${club(r.defuser)} desarmou a bomba.`};
 if(r.save)return {kind:'save',mine:r.save.team==='A',text:`${r.save.team==='A'?'Sua equipe':'O adversário'} recuou para guardar as armas aos ${clock(r.save.at)}.`};
 if(r.plants.length)return {kind:'plant',mine:r.attacking==='A',text:`Bomba plantada${r.plants[0].site?` no ponto ${r.plants[0].site}`:''} aos ${clock(r.plants[0].at)}.`};
 const f=r.tally[0];
 if(f)return {kind:'opening',who:f.killer,mine:isMine(f.killer),text:`Primeira eliminação: ${nick(f.killer)}${club(f.killer)}, aos ${clock(f.at)}.`};
 return {kind:'clock',text:`Round sem eliminações, encerrado aos ${clock(r.end)}.`};
}
