// NEXUS Player Ecosystem adapter. Inactive unless NEXT_PUBLIC_NEXUS_HUB is set at build time.
// Read-only over the career: facts are derived from the persisted save; engine, rules and save schema are untouched.
// (Not related to lib/b3/nexus.ts, which is the in-game "Ascensão Nexus".)
import {bracket,EVENTS} from './b3/circuit.ts';
import {DAYS,dateOf} from './b3/calendar.ts';
import {replacedSlot} from './b3/organization.ts';
import {decodeSave} from './b3/save.ts';
import type {Data} from './b3/save.ts';

/** Same-origin path of the Central ("/" or "/central/"). Anything else is a build error. */
export function hubPath(value:string|undefined):string|null{
 if(!value)return null;
 if(!/^\/(?!\/)[A-Za-z0-9_./-]*$/.test(value))throw new Error('NEXT_PUBLIC_NEXUS_HUB deve ser um caminho do mesmo site, como "/".');
 return value;
}
export const HUB=hubPath(process.env.NEXT_PUBLIC_NEXUS_HUB);
export const PROFILE_KEY='nexus.profile.v1';
export const SNAPSHOT_KEY='nexus.ttt.v1';
const LINK_KEY='nexus-link';

export interface Profile{schemaVersion:1;profileId:string;nickname:string;}
export type Payload=Record<string,string|number|boolean>;
export interface Fact{schemaVersion:1;eventId:string;game:'TTT';type:'CAREER_STARTED'|'ROSTER_CONFIRMED'|'SERIES_COMPLETED'|'TRAINING_SESSION'|'CHAMPIONSHIP_WON'|'JOURNEY_COMPLETED';entityId:string;careerDay:number;payload:Payload;}
export interface Event extends Fact{profileId:string|null;gameVersion:string;environment:string;timestamp:string;}
export interface Summary{organization:{name:string;tag:string};careerDay:number;date:string;rosterConfirmed:boolean;seriesPlayed:number;seriesWon:number;journeyCompleted:boolean;}
export type Status='empty'|'ready'|'reset'|'unreadable';
export interface Snapshot{schemaVersion:1;game:'TTT';gameVersion:string;environment:string;status:Status;careerId:string|null;summary:Summary|null;updatedAt:string;events:Event[];}

export function parseProfile(text:string|null):Profile|null{
 try{
  const p=JSON.parse(text??'');
  if(p?.schemaVersion!==1||typeof p.profileId!=='string'||!p.profileId||p.profileId.length>64||typeof p.nickname!=='string')return null;
  const nickname=p.nickname.normalize('NFC').trim(),size=[...new Intl.Segmenter().segment(nickname)].length;
  return size>=2&&size<=24&&!/[\r\n]/.test(nickname)?{schemaVersion:1,profileId:p.profileId,nickname}:null;
 }catch{return null;}
}

const results=(d:Data)=>{
 const mine=replacedSlot(d.organization!.conference);
 return [...d.competition!.results,...d.competition!.cup].filter(r=>r.a===mine||r.b===mine);
};
export function summaryOf(d:Data):Summary|null{
 if(!d.organization||!d.clock||!d.competition)return null;
 const mine=replacedSlot(d.organization.conference),played=results(d);
 return {organization:{name:d.organization.name,tag:d.organization.tag},careerDay:d.clock.day,date:dateOf(d.clock.day),rosterConfirmed:!!d.market?.roster,
  seriesPlayed:played.length,seriesWon:played.filter(r=>r.winner===mine).length,journeyCompleted:d.clock.day>=DAYS};
}
/** Every milestone the saved career proves, with ids that are identical each time it is read. */
export function factsOf(d:Data,careerId:string):Fact[]{
 const {organization,clock,competition}=d;
 if(!organization||!clock||!competition)return [];
 const out:Fact[]=[],add=(type:Fact['type'],entityId:string,careerDay:number,payload:Payload={})=>
  out.push({schemaVersion:1,eventId:`ttt:${careerId}:${type}:${entityId}`,game:'TTT',type,entityId,careerDay,payload});
 const mine=replacedSlot(organization.conference);
 add('CAREER_STARTED',careerId,1);
 if(d.market?.roster)add('ROSTER_CONFIRMED',careerId,1,{athletes:d.market.roster.length});
 // Official series only: scrims and friendlies live in the agenda and never reach these lists.
 for(const r of results(d))add('SERIES_COMPLETED',r.id,r.day,{won:r.winner===mine,stage:'stage' in r?String(r.stage):'league',maps:r.maps.length});
 for(const e of d.condition?.history??[])if(e.kind!=='rest')add('TRAINING_SESSION',String(e.day),e.day,{kind:e.kind,collectiveTraining:e.kind==='attributes'||e.kind==='agents'});
 for(const event of EVENTS){
  const b=bracket(event,competition);
  if(b.champion===mine)add('CHAMPIONSHIP_WON',event,b.final!.day,{event});
 }
 if(clock.day>=DAYS&&d.finance){
  let balance=0,everNegative=false;
  for(const entry of d.finance.ledger){balance+=entry.amount;if(balance<0)everNegative=true;}
  add('JOURNEY_COMPLETED',careerId,clock.day,{finalBalance:d.finance.balance,everNegative});
 }
 return out;
}
/** Append-only union: events already recorded are never changed or removed (career restarts keep them). */
export function mergeEvents(prior:readonly Event[],facts:readonly Fact[],stamp:{profileId:string|null;gameVersion:string;environment:string;timestamp:string}):Event[]{
 const seen=new Set(prior.map(e=>e.eventId));
 return [...prior,...facts.filter(f=>!seen.has(f.eventId)).map(f=>({...f,...stamp}))];
}

const request=<T,>(r:IDBRequest<T>)=>new Promise<T>((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const organizationKey=(d:Data)=>{const o=d.organization!;return JSON.stringify([o.name,o.tag,o.conference,o.country]);};
/** Stable local career id, stored beside the save (not inside it). Erasing the career erases it. */
async function careerIdOf(db:IDBDatabase,data:Data,newId:()=>string):Promise<string>{
 const t=db.transaction('save','readwrite'),s=t.objectStore('save'),link=await request(s.get(LINK_KEY)) as {careerId:string;organization:string}|undefined;
 if(link?.organization===organizationKey(data))return link.careerId;
 const careerId=newId();await request(s.put({careerId,organization:organizationKey(data)},LINK_KEY));return careerId;
}
export interface Env{storage:Pick<Storage,'getItem'|'setItem'>;gameVersion:string;environment:string;key:string;now:()=>string;newId:()=>string;}
/** Writes what the Central may read, from the persisted save only. Never touches the career record. */
export async function publish(db:IDBDatabase,env:Env,wasReset=false):Promise<Snapshot>{
 const row=await request(db.transaction('save','readonly').objectStore('save').get('active')) as {text:string}|undefined;
 let data:Data|null=null,status:Status=wasReset?'reset':'empty';
 if(row)try{data=decodeSave(row.text).data;status=data.organization?'ready':'empty';}catch{status='unreadable';}
 let prior:Snapshot|null=null;
 try{const p=JSON.parse(env.storage.getItem(env.key)??'');if(p?.schemaVersion===1&&Array.isArray(p.events))prior=p;}catch{/* first publication */}
 const careerId=data?.organization?await careerIdOf(db,data,env.newId):null,timestamp=env.now();
 const profileId=parseProfile(env.storage.getItem(PROFILE_KEY))?.profileId??null;
 const events=mergeEvents(prior?.events??[],data&&careerId?factsOf(data,careerId):[],{profileId,gameVersion:env.gameVersion,environment:env.environment,timestamp});
 const snapshot:Snapshot={schemaVersion:1,game:'TTT',gameVersion:env.gameVersion,environment:env.environment,status,careerId,summary:data?summaryOf(data):null,updatedAt:timestamp,events};
 env.storage.setItem(env.key,JSON.stringify(snapshot));
 return snapshot;
}
