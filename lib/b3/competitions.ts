import {CATALOG,ATHLETES} from './catalog.ts';
import {ovr} from './athletes.ts';
import type {Athlete} from './athletes.ts';
import {FOUNDERS,replacedSlot} from './organization.ts';
import type {Organization} from './organization.ts';
import type {Conference} from './countries.ts';

/** Read-only competition information built from the approved regulation (v1.0) and real catalog data. No results exist yet. */
export interface Row {key:string;name:string;tag:string;me:boolean;ovr:number;}
const avg=(list:readonly Athlete[])=>list.reduce((n,a)=>n+ovr(a),0)/(list.length||1);
const club=(slot:string)=>(CATALOG.clubs[slot]??[]).map(id=>ATHLETES.get(id)!).filter(Boolean);

/** Six organizations of a conference. In the manager's conference the human club replaces NIGHTFALL. */
export function conferenceTable(c:Conference,org:Organization,roster:readonly string[]):Row[]{
 const mine=org.conference===c,gone=replacedSlot(c);
 const rows:Row[]=FOUNDERS.filter(f=>f.conference===c&&!(mine&&f.slot===gone)).map(f=>({key:f.slot,name:f.name,tag:f.tag,me:false,ovr:avg(club(f.slot))}));
 if(mine)rows.push({key:'me',name:org.name,tag:org.tag,me:true,ovr:avg(roster.map(id=>ATHLETES.get(id)!).filter(Boolean))});
 return rows.sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name));
}
export interface Ranked {id:string;nick:string;role:Athlete['role'];club:string;me:boolean;ovr:number;}
/** Athletes that belong to a club of the 12 organizations (free agents have no club). Sorted by OVR; no match statistics exist yet. */
export function athleteRanking(org:Organization,roster:readonly string[]):Ranked[]{
 const out:Ranked[]=[],gone=replacedSlot(org.conference);
 for(const f of FOUNDERS){
  const mine=f.slot===gone;
  const ids=mine?roster:(CATALOG.clubs[f.slot]??[]);
  for(const id of ids){const a=ATHLETES.get(id);if(a)out.push({id:a.id,nick:a.nick,role:a.role,club:mine?org.name:f.name,me:mine,ovr:ovr(a)});}
 }
 return out.sort((a,b)=>b.ovr-a.ovr||a.nick.localeCompare(b.nick));
}
/** Ascensão Nexus classes and entry NP (regulation §9). */
export const CLASSES:readonly {name:string;np:number}[]=[
 ['Rookie I',0],['Rookie II',350],['Rookie III',700],['Contender I',1000],['Contender II',1700],['Contender III',2400],
 ['Ascendant I',3000],['Ascendant II',3700],['Ascendant III',4400],['Vanguard I',5000],['Vanguard II',5800],['Vanguard III',6600],
 ['Elite I',7500],['Elite II',8000],['Elite III',9000],['Summit I',10000],['Summit II',11000],['Summit III',12500],
 ['Apex',14000],['Apex Ace',17000],['Apex Legend',20000],
].map(([name,np])=>({name:name as string,np:np as number}));
