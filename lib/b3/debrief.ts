/** Locker room after an official series: a read-only summary of what is already recorded. It never pays, trains or advances. */
import {nextFor,STAGE_LABEL,bracket,phase,regional} from './circuit.ts';
import type {AnyFixture} from './circuit.ts';
import {standings} from './standings.ts';
import type {Competition,CupResult,SeriesResult} from './standings.ts';
import {bonusId,isBonus} from './finance.ts';
import type {Finance} from './finance.ts';
import {seen,seriesLines} from './news.ts';
import type {Line} from './news.ts';

export interface Debrief {id:string;day:number;stage:string;won:boolean;rival:string;score:[number,number];maps:string[];/** place in the table or what the result means in a knockout */place:string;bonus:number;/** own athletes, best first; null when the series has no recorded numbers */athletes:Line[]|null;/** how the series was played */mode:'manual'|'mista'|'simulada';next:AnyFixture|null;/** no more official series this season */over:boolean;}
export function lastSeries(comp:Competition,mine:string):SeriesResult|CupResult|null{
 return [...comp.results,...comp.cup].filter(r=>r.a===mine||r.b===mine).sort((x,y)=>y.day-x.day)[0]??null;
}
function placeOf(r:SeriesResult|CupResult,comp:Competition,mine:string):string{
 const won=r.winner===mine;
 const at=(rows:readonly {id:string;rank:number;tied:boolean}[],where:string)=>{const x=rows.find(y=>y.id===mine)!;return `${x.rank}º lugar ${where}${x.tied?' (posição compartilhada)':''}`;};
 if(!('stage' in r))return at(regional(r.conf,comp)?.rows??standings(r.conf,comp.results),'na conferência');
 const event=r.group;
 if(event==='north'||event==='south')return at(regional(event,comp)!.rows,'na conferência');
 const label=event==='masters'?'Masters':'Rivals';
 if(r.stage==='f')return won?`Campeão do ${label}`:`Vice-campeão do ${label}`;
 if(r.stage==='sf')return won?`Na final do ${label}`:`Campanha encerrada na semifinal do ${label}`;
 const t=phase(event,comp)!,place=at(t.rows,`na fase inicial do ${label}`);
 return t.order?`${place}. ${bracket(event,comp).semis.some(f=>f.a===mine||f.b===mine)?'Vaga na semifinal':'Fora da semifinal'}`:place;
}
function overAfter(r:SeriesResult|CupResult,comp:Competition,mine:string):boolean{
 if(!('stage' in r)||(r.group!=='masters'&&r.group!=='rivals'))return false;
 if(r.stage==='f')return true;
 if(r.stage==='sf')return r.winner!==mine;
 return !!phase(r.group,comp)!.order&&!bracket(r.group,comp).semis.some(f=>f.a===mine||f.b===mine);
}
export function debrief(comp:Competition,finance:Finance|null,mine:string):Debrief|null{
 const r=lastSeries(comp,mine);if(!r)return null;
 const s=seen(r,mine);
 return {id:r.id,day:r.day,stage:STAGE_LABEL('stage' in r?r:{round:r.round,id:r.id}),won:r.winner===mine,rival:s.rival,score:[s.won,s.lost],maps:s.scores,place:placeOf(r,comp,mine),
  bonus:(finance?.ledger??[]).filter(e=>isBonus(e)&&e.id===bonusId(e.brand!,r.id)).reduce((n,e)=>n+e.amount,0),
  athletes:seriesLines(r)?.filter(l=>l.club===mine)??null,mode:r.maps.every(m=>m.manual===m.a+m.b)?'manual':r.maps.some(m=>m.manual)?'mista':'simulada',next:nextFor(mine,r.day,comp),over:overAfter(r,comp,mine)};
}
