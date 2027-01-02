/** Career of an athlete in this save. Nothing is stored: every number comes from series and training already recorded. */
import type {Athlete} from './athletes.ts';
import {ovrShown} from './athletes.ts';
import {STAGE_LABEL} from './circuit.ts';
import {effective,standouts,vital} from './condition.ts';
import type {Condition} from './condition.ts';
import {seen} from './news.ts';
import type {Competition} from './standings.ts';

/** `k` and `d` are null when the series was played before the game recorded numbers. */
export interface SeriesEntry {id:string;day:number;stage:string;rival:string;won:boolean;score:string;k:number|null;d:number|null;/** best of the team in the series */best:boolean;}
export interface BestMap {k:number;d:number;day:number;rival:string;score:string;}
export interface Official {/** newest first */series:SeriesEntry[];won:number;/** maps with recorded numbers */maps:number;k:number;d:number;best:number;top:BestMap|null;}
export function officialHistory(id:string,club:string,comp:Competition):Official{
 const out:Official={series:[],won:0,maps:0,k:0,d:0,best:0,top:null};
 for(const r of [...comp.results,...comp.cup].filter(r=>r.a===club||r.b===club).sort((x,y)=>x.day-y.day)){
  const s=seen(r,club),all=r.maps.every(m=>m.players);let k=0,d=0,found=false;
  r.maps.forEach((m,i)=>{
   const p=m.players?.find(x=>x.id===id);if(!p)return;
   found=true;k+=p.k;d+=p.d;out.maps++;
   if(!out.top||p.k>out.top.k||p.k===out.top.k&&p.d<out.top.d)out.top={k:p.k,d:p.d,day:r.day,rival:s.rival,score:s.scores[i]};
  });
  const best=all&&standouts(r.maps).includes(id),won=r.winner===club;
  if(won)out.won++;if(best)out.best++;out.k+=k;out.d+=d;
  out.series.unshift({id:r.id,day:r.day,stage:STAGE_LABEL('stage' in r?r:{round:r.round,id:r.id}),rival:s.rival,won,score:`${s.won}–${s.lost}`,k:found&&all?k:null,d:found&&all?d:null,best});
 }
 return out;
}
export interface Evolution {ovr:[number,number];attrs:{index:number;from:number;to:number}[];agents:{agent:string;up:number}[];}
/** `a` is the athlete of the catalog, as hired. */
export function evolution(a:Athlete,c:Condition):Evolution{
 const now=effective(a,c),v=vital(c,a.id);
 return {ovr:[ovrShown(a),ovrShown(now)],attrs:a.attrs.flatMap((from,index)=>now.attrs[index]>from?[{index,from,to:now.attrs[index]}]:[]),agents:Object.entries(v.agents).filter(([,m])=>m.up>0).map(([agent,m])=>({agent,up:m.up})).sort((x,y)=>y.up-x.up)};
}
/** Scrims and friendlies of the manager's club. Private numbers: shown only to the manager, never mixed with the official ones. */
export function practice(id:string,c:Condition):{maps:number;k:number;d:number}{
 const lines=c.agenda.matches.flatMap(m=>m.maps).flatMap(m=>m.players.filter(p=>p.id===id));
 return {maps:lines.length,k:lines.reduce((n,p)=>n+p.k,0),d:lines.reduce((n,p)=>n+p.d,0)};
}
export interface AthleteCareer {official:Official;evolution:Evolution;practice:{maps:number;k:number;d:number};}
export const athleteCareer=(a:Athlete,club:string,comp:Competition,c:Condition):AthleteCareer=>({official:officialHistory(a.id,club,comp),evolution:evolution(a,c),practice:practice(a.id,c)});
