/**
 * INC-06 · The official series of the manager while it is being played. Only orders are stored (plan and economy of each
 * round); the engine replays them to rebuild the map. Written before a round is shown, so reloading never re-rolls it.
 * Optional field of the save: careers and builds without it keep working.
 */
import {AGENTS} from '../../src/abilities.ts';
import {ATTACKS,DEFENSES} from '../../src/strategies.ts';
import {ROLES} from './athletes.ts';
import type {Role} from './athletes.ts';
import type {MapResult} from './standings.ts';

export type Spot='A'|'B'|'mid'|'gallery';
export interface Order {attack:string;defense:string;site:'A'|'B';/** reinforced site, only in rounds the club plays by itself */expect?:'A'|'B';/** defenders by athlete ID */at?:Record<string,Spot>;eco:'eco'|'semi'|'full';}
export interface LiveSlot {id:string;agent:string;role:Role;captain:boolean;}
export interface Live {
 fixture:string;day:number;/** rules of the match: another value means the game was updated in the middle of a map */mechanics:string;repertory:string;
 /** maps already finished, in the order of the fixture (A = first club) */done:MapResult[];
 slots:LiveSlot[];orders:Order[];/** V or D of each round of the current map, from the manager's side */history:string;
}
const MAX=41,wins=(maps:readonly MapResult[],side:'A'|'B')=>maps.filter(m=>(m.a>m.b)===(side==='A')).length;
export const decided=(maps:readonly MapResult[])=>wins(maps,'A')===2||wins(maps,'B')===2;
const order=(o:any,ids:ReadonlySet<string>)=>!!o&&o.attack in ATTACKS&&o.defense in DEFENSES&&(o.site==='A'||o.site==='B')&&['eco','semi','full'].includes(o.eco)&&(o.expect===undefined||o.expect==='A'||o.expect==='B')&&(o.at===undefined||(typeof o.at==='object'&&o.at!==null&&Object.entries(o.at).every(([id,v])=>ids.has(id)&&['A','B','mid','gallery'].includes(v as string))));
/** A match in progress that does not fit the career is ignored by the loader; it never invalidates the career. */
export function validLive(l:any,day:number,roster:readonly string[]|null,settled:(id:string)=>boolean):l is Live{
 if(!l||typeof l!=='object'||!roster||typeof l.fixture!=='string'||l.day!==day||settled(l.fixture)||typeof l.mechanics!=='string'||typeof l.repertory!=='string')return false;
 if(!Array.isArray(l.done)||l.done.length>3||l.done.some((m:any,i:number)=>!m||m.no!==i+1||!Number.isInteger(m.a)||!Number.isInteger(m.b)||m.a===m.b)||(l.done.length===3&&!decided(l.done)))return false;
 const ids=new Set(roster);
 if(!Array.isArray(l.slots)||l.slots.length!==5||new Set(l.slots.map((s:any)=>s?.agent)).size!==5||new Set(l.slots.map((s:any)=>s?.id)).size!==5||l.slots.some((s:any)=>!ids.has(s.id)||!AGENTS.includes(s.agent)||!ROLES.includes(s.role)||typeof s.captain!=='boolean'))return false;
 if(!Array.isArray(l.orders)||l.orders.length>=MAX||l.orders.some((o:any)=>!order(o,ids)))return false;
 return typeof l.history==='string'&&/^[VD]*$/.test(l.history)&&l.history.length===l.orders.length&&!(decided(l.done)&&l.orders.length>0);
}
