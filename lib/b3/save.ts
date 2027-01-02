import {sha256} from '../../src/hash.ts';
import {replacedSlot,validDraft,validOrganization} from './organization.ts';
import type {Draft,Organization} from './organization.ts';
import {ATHLETES,CATALOG} from './catalog.ts';
import {marketFor,rosterProblem} from './market.ts';
import {ROSTER_SIZE} from './athletes.ts';
import {bonusId,financeProblem,isBonus} from './finance.ts';
import type {Finance} from './finance.ts';
import {noCommercial} from './commercial.ts';
import {clockProblem,enrollment,newClock,welcome} from './clock.ts';
import type {Clock,Message} from './clock.ts';
import {emptyCompetition,standings} from './standings.ts';
import type {Competition} from './standings.ts';
import {competitionProblem} from './circuit.ts';
import {conditionProblem,emptyCondition} from './condition.ts';
import type {Condition} from './condition.ts';
import {emptyNexus} from './nexus.ts';
import {emptyAgenda} from './agenda.ts';
import {validLive} from './live.ts';
import type {Live} from './live.ts';
import {validTrial} from './trial.ts';
import type {Trial} from './trial.ts';

export const SAVE_FORMAT='ttt-save',SAVE_SCHEMA=19;
/** Careers saved before the commercial system are restarted on load (Direction, 22/12). */
export const MIN_CAREER_SCHEMA=19;
/** Everything the player owns in Beta 3. Later increments add fields and bump the schema. */
export interface Market {catalog:string;selection:string[];roster:string[]|null;}
export interface Data {draft:Draft|null;organization:Organization|null;market:Market|null;finance:Finance|null;clock:Clock|null;inbox:Message[]|null;competition:Competition|null;condition:Condition|null;/** official series being played (INC-06); absent in older saves */live?:Live|null;/** first finished Prova de Fogo; absent until it is played */trial?:Trial|null;}
export const emptyData=():Data=>({draft:null,organization:null,market:null,finance:null,clock:null,inbox:null,competition:null,condition:null,live:null,trial:null});
/** Career progress that starts the moment an organization exists (day 1 and the welcome message). */
export const newProgress=(o:Pick<Organization,'name'|'conference'>):Pick<Data,'clock'|'inbox'|'competition'|'condition'>=>({clock:newClock(),inbox:[welcome(o),enrollment(o)],competition:emptyCompetition(),condition:emptyCondition()});
export const newMarket=():Market=>({catalog:CATALOG.id,selection:[],roster:null});

/** A market is valid for an organization when it points at the active catalog and every id is free in that conference's founding market. */
export function validMarket(m:any,o:Organization):m is Market{
 if(!m||typeof m!=='object'||m.catalog!==CATALOG.id||!Array.isArray(m.selection)||!m.selection.every((x:unknown)=>typeof x==='string'))return false;
 const free=marketFor(CATALOG,o.conference).free;
 if(new Set(m.selection).size!==m.selection.length||m.selection.length>=ROSTER_SIZE+1||m.selection.some((id:string)=>!free.includes(id)))return false;
 if(m.roster===null)return true;
 if(!Array.isArray(m.roster)||m.selection.length!==0)return false;
 return rosterProblem(m.roster,free)===null;
}

export function encodeSave(data:Data,build:string):string {
 return JSON.stringify({format:SAVE_FORMAT,schema:SAVE_SCHEMA,build,digest:sha256(JSON.stringify(data)),data});
}
/** Throws a player-readable reason when the text is not a valid current-schema save. */
export function decodeSave(text:string):{data:Data;build:string} {
 let e:any;try{e=JSON.parse(text);}catch{throw new Error('Salvamento ilegível.');}
 if(e?.format!==SAVE_FORMAT)throw new Error('Formato de salvamento desconhecido.');
 if(e.schema!==SAVE_SCHEMA&&e.schema!==18&&e.schema!==17&&e.schema!==16&&e.schema!==15&&e.schema!==14&&e.schema!==13&&e.schema!==12&&e.schema!==11&&e.schema!==10&&e.schema!==9)throw new Error(`Salvamento de versão anterior (schema ${String(e.schema)}).`);
 if(e.digest!==sha256(JSON.stringify(e.data)))throw new Error('Salvamento incompleto ou modificado.');
 let d=e.data;
 // Schema 9 → 10: the career clock and inbox are added at day 1 (nothing in schema 9 could have advanced time).
 if(e.schema===9&&d&&typeof d==='object'&&validOrganization(d.organization))d={...d,...newProgress(d.organization)};
 else if(e.schema===9&&d&&typeof d==='object')d={...d,clock:null,inbox:null,competition:null};
 // Schema 10 → 11: the competition record starts empty (no official series could have been played before).
 else if(e.schema===10&&d&&typeof d==='object')d={...d,competition:d.organization?emptyCompetition():null};
 // Schema 11 → 12: the cup record starts empty. A classification already confirmed with a tie across 3rd/4th predates the extra series and is kept as recorded.
 else if(e.schema===11&&d?.competition&&Array.isArray(d.competition.results)){
  const confirmed={...d.competition.confirmed};
  for(const c of ['north','south'] as const){const t=confirmed[c]?.unresolved?standings(c,d.competition.results):null;if(t&&t[2].rank===t[3].rank)confirmed[c]={...confirmed[c],legacy:true};}
  d={...d,competition:{results:d.competition.results,cup:[],confirmed}};
 }
 // Schema ≤12 → 13: the squad starts with full energy and no training history (nothing is granted retroactively).
 if(e.schema<13&&d&&typeof d==='object')d={...d,condition:d.organization?emptyCondition():null};
 // Schema 13 → 14: agent familiarity and the training history start empty; energy and XP are kept.
 else if(e.schema===13&&d?.condition?.athletes)d={...d,condition:{...d.condition,history:d.condition.lock?[{day:d.condition.lock.day,kind:d.condition.lock.kind,points:0}]:[],athletes:Object.fromEntries(Object.entries<any>(d.condition.athletes).map(([id,v])=>[id,{...v,agents:{}}]))}};
 // Schema ≤14 → 15: Ascensão Nexus starts unclassified.
 if(e.schema<15&&d?.condition&&!d.condition.nexus)d={...d,condition:{...d.condition,nexus:emptyNexus()}};
 // Schema ≤15 → 16: the AI organizations start their routine and Ascensão from this day; nothing is played retroactively.
 if(e.schema<16&&d?.condition&&!d.condition.ai)d={...d,condition:{...d.condition,ai:{}}};
 // Schema ≤16 → 17: the Scrim & Friendly agenda starts empty.
 if(e.schema<17&&d?.condition&&!d.condition.agenda)d={...d,condition:{...d.condition,agenda:emptyAgenda()}};
 // Schema ≤17 → 18: the agenda gains match records; nothing was played before.
 if(e.schema<18&&d?.condition?.agenda&&!d.condition.agenda.matches)d={...d,condition:{...d.condition,agenda:{...d.condition.agenda,matches:[]}}};
 // Schema ≤18 → 19: no sponsor, nothing retroactive.
 if(e.schema<19&&d?.finance&&!d.finance.commercial)d={...d,finance:{...d.finance,commercial:noCommercial()}};
 if(!d||typeof d!=='object'||(d.draft!==null&&!validDraft(d.draft))||(d.organization!==null&&!validOrganization(d.organization)))throw new Error('Dados do salvamento inválidos.');
 if(d.organization&&d.draft)throw new Error('Dados do salvamento inconsistentes.');
 if(d.organization===null?d.market!==null:!validMarket(d.market,d.organization))throw new Error('Mercado de atletas inválido ou de outro catálogo.');
 const roster:string[]|null=d.market?.roster??null;
 if(roster===null?d.finance!==null:financeProblem(d.finance,roster)!==null)throw new Error('Estado financeiro inválido ou ausente.');
 if(d.organization===null?(d.clock!==null||d.inbox!==null):clockProblem(d.clock,d.finance,d.inbox)!==null)throw new Error(`Relógio da carreira inválido: ${d.organization===null?'dados fora de uma carreira':clockProblem(d.clock,d.finance,d.inbox)}`);
 if(d.finance?.commercial.principal==='pending'&&d.clock.day!==1)throw new Error('Escolha de patrocinador pendente fora do primeiro dia.');
 if(d.organization===null?d.competition!==null:competitionProblem(d.competition,d.clock.day,d.clock.resolved)!==null)throw new Error(`Competição da carreira inválida: ${d.organization===null?'dados fora de uma carreira':competitionProblem(d.competition,d.clock.day,d.clock.resolved)}`);
 if(d.finance){
  // A bonus receipt is only valid for an official series this organization really won.
  const mine=replacedSlot(d.organization.conference),won=new Set([...d.competition.results,...d.competition.cup].filter((r:any)=>r.winner===mine).map((r:any)=>r.id));
  if(d.finance.ledger.some((e:any)=>isBonus(e)&&![...won].some(id=>e.id===bonusId(e.brand,id as string))))throw new Error('Bônus de patrocínio sem vitória oficial correspondente.');
 }
 if(d.organization===null?d.condition!==null:conditionProblem(d.condition,d.clock.day,id=>ATHLETES.has(id))!==null)throw new Error('Condição do elenco inválida no salvamento.');
 const settled=(id:string)=>[...d.competition?.results??[],...d.competition?.cup??[]].some((r:any)=>r.id===id),live=d.live&&d.clock&&validLive(d.live,d.clock.day,roster,settled)?d.live:null;
 return {data:{draft:d.draft,organization:d.organization,market:d.market,finance:d.finance,clock:d.clock,inbox:d.inbox,competition:d.competition,condition:d.condition,live,trial:d.clock&&validTrial(d.trial,d.clock.day)?d.trial:null},build:String(e.build??'')};
}
