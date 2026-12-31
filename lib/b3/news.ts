/**
 * Nexus News: the sports paper of the career. Nothing is stored: every item is derived from results already recorded, with a
 * stable id, so reloading or reopening never duplicates, re-rolls or pays anything. Texts are fixed templates.
 * Public facts only: official series, table, champions and friendlies of the manager. A Scrim, cash, salary, energy or
 * strategy never enters here.
 */
import {sha256} from '../../src/hash.ts';
import {ATHLETES} from './catalog.ts';
import {CONFERENCES} from './countries.ts';
import type {Conference} from './countries.ts';
import {CONFIRM_DAY,standings} from './standings.ts';
import type {Competition,CupResult,MapResult,SeriesResult} from './standings.ts';
import {EVENTS,STAGE_LABEL,bracket,phase} from './circuit.ts';
import type {Agenda} from './agenda.ts';

export type NewsKind='serie'|'amistoso'|'tabela'|'campeao'|'atleta';
export interface News {id:string;day:number;kind:NewsKind;label:string;title:string;body:string;/** conferences involved */confs:Conference[];clubs:string[];athlete?:string;/** order inside the day, lower first */weight:number;}
export interface Desk {competition:Competition;agenda:Agenda;mine:string;name:(id:string)=>string;}
type Any=SeriesResult|CupResult;
export interface Line {id:string;club:string;k:number;d:number;maps:number;}

const confOf=(slot:string):Conference=>slot.startsWith('N')?'north':'south';
const plural=(n:number,one:string,many:string)=>`${n} ${n===1?one:many}`;
const variant=(id:string,list:readonly string[])=>list[parseInt(sha256(`news:${id}`).slice(0,6),16)%list.length];
const joined=(names:readonly string[])=>names.length<2?names.join(''):`${names.slice(0,-1).join(', ')} e ${names[names.length-1]}`;
const nickOf=(id:string)=>ATHLETES.get(id)?.nick??id;

/** Totals of a series per athlete, or null when any of its maps has no recorded numbers. */
export function seriesLines(r:{a:string;b:string;maps:readonly Pick<MapResult,'players'>[]}):Line[]|null{
 const out=new Map<string,Line>();
 for(const m of r.maps){
  if(!m.players)return null;
  for(const p of m.players){const x=out.get(p.id)??{id:p.id,club:p.team==='A'?r.a:r.b,k:0,d:0,maps:0};out.set(p.id,{...x,k:x.k+p.k,d:x.d+p.d,maps:x.maps+1});}
 }
 return [...out.values()].sort((x,y)=>y.k-x.k||x.d-y.d||x.id.localeCompare(y.id));
}
/** Scores and series result from the point of view of `id`. */
export function seen(r:Pick<Any,'a'|'b'|'maps'>,id:string){
 const first=r.a===id,maps=r.maps.map(m=>first?[m.a,m.b] as const:[m.b,m.a] as const),won=maps.filter(([x,y])=>x>y).length;
 return {rival:first?r.b:r.a,won,lost:maps.length-won,scores:maps.map(([x,y])=>`${x}–${y}`)};
}

function seriesNews(r:Any,desk:Desk):News{
 const loser=r.winner===r.a?r.b:r.a,s=seen(r,r.winner),W=desk.name(r.winner),L=desk.name(loser),cup='stage' in r?r:null,label=STAGE_LABEL(cup??{round:r.round,id:r.id});
 const id=`serie:${r.id}`,close=s.lost===1;
 const title=cup?.stage==='sf'?`${W} vence ${L} e está na final`:cup?.stage==='tb'?`${W} vence ${L} na série de desempate`:close?variant(id,[`${W} vence ${L} no terceiro mapa`,`${W} supera ${L} por 2–1`,`${L} leva um mapa, mas ${W} fica com a série`]):variant(id,[`${W} vence ${L} por 2–0`,`${W} passa por ${L} sem perder mapas`,`${W} fecha a série contra ${L} em dois mapas`]);
 return {id,day:r.day,kind:'serie',label,title,body:`Série por ${s.won}–${s.lost}, com mapas de ${joined(s.scores)}.`,confs:[...new Set([confOf(r.a),confOf(r.b)])],clubs:[r.winner,loser],weight:r.a===desk.mine||r.b===desk.mine?2:cup&&cup.stage!=='mr'?3:close?5:6};
}
/** The athlete with the most eliminations of the day in one competition. A shared first place is not a headline. */
function standout(day:number,key:string,label:string,list:readonly Any[],desk:Desk):News|null{
 const all=list.flatMap(r=>(seriesLines(r)??[]).map(line=>({line,r})));
 if(!all.length||list.some(r=>!seriesLines(r)))return null;
 all.sort((x,y)=>y.line.k-x.line.k);const [top,next]=all;
 if(!top.line.k||next?.line.k===top.line.k)return null;
 const {line,r}=top,nick=nickOf(line.id),club=desk.name(line.club),rival=desk.name(line.club===r.a?r.b:r.a),id=`atleta:${key}:${day}`,kills=plural(line.k,'eliminação','eliminações');
 return {id,day,kind:'atleta',label,title:variant(id,[`${nick} soma ${kills} por ${club}`,`${nick} é destaque de ${club} com ${kills}`,`${kills}: o dia de ${nick}`]),
  body:`Contra ${rival}: ${kills} e ${plural(line.d,'morte','mortes')} em ${line.maps} mapas. ${list.length>1?'Foi a maior marca do dia na competição.':'Foi a maior marca da série.'}`,confs:[confOf(line.club)],clubs:[line.club],athlete:line.id,weight:4};
}
/** Every public fact of the career, newest day first. */
export function newsroom(desk:Desk):News[]{
 const {competition:comp,name}=desk,out:News[]=[],series:Any[]=[...comp.results,...comp.cup];
 for(const r of series)if(!('stage' in r&&r.stage==='f'))out.push(seriesNews(r,desk));
 // Standout of each competition day.
 const groups=new Map<string,{day:number;key:string;label:string;list:Any[]}>();
 for(const r of series){
  const cup='stage' in r?r:null,key=cup?`${cup.group}:${cup.stage}`:r.id.split(':')[0],at=`${r.day}|${key}`;
  const label=cup?STAGE_LABEL(cup):`Challenger League ${CONFERENCES[confOf(r.a)].name}`;
  const g=groups.get(at)??{day:r.day,key,label,list:[]};g.list.push(r);groups.set(at,g);
 }
 for(const g of groups.values()){const n=standout(g.day,g.key,g.label,g.list,desk);if(n)out.push(n);}
 // Regional table: only a sole leader that replaces another sole leader is news.
 for(const c of ['north','south'] as const){
  const mine=comp.results.filter(r=>r.conf===c),label=`Challenger League ${CONFERENCES[c].name}`;let leader:string|null=null;
  for(const day of [...new Set(mine.map(r=>r.day))].sort((x,y)=>x-y)){
   const rows=standings(c,mine.filter(r=>r.day<=day)),now=rows[0].tied?null:rows[0];
   if(now&&leader&&now.id!==leader)out.push({id:`lider:${c}:${day}`,day,kind:'tabela',label,title:`${name(now.id)} assume a liderança da ${CONFERENCES[c].name}`,body:`${plural(now.wins,'vitória','vitórias')} em ${plural(now.played,'série','séries')}. ${name(leader)} deixa o primeiro lugar.`,confs:[c],clubs:[now.id,leader],weight:3});
   if(now)leader=now.id;
  }
  const done=comp.confirmed[c];
  if(done){
   const day=Math.max(CONFIRM_DAY,...comp.cup.filter(r=>r.stage==='tb'&&r.group===c).map(r=>r.day));
   out.push({id:`classificados:${c}`,day,kind:'tabela',label,title:`${joined(done.masters.map(name))} vão ao Masters`,body:`Classificação final da ${CONFERENCES[c].name} confirmada. ${joined(done.rivals.map(name))} disputam o Rivals.`,confs:[c],clubs:[...done.table],weight:1});
  }
 }
 for(const e of EVENTS){
  const label=e==='masters'?'Masters':'Rivals',order=phase(e,comp)?.order,b=bracket(e,comp);
  if(order){
   const day=Math.max(...comp.cup.filter(r=>r.group===e&&(r.stage==='mr'||r.stage==='tb')).map(r=>r.day)),semis=b.semis.map(f=>`${name(f.a)} × ${name(f.b)}`);
   out.push({id:`semis:${e}`,day,kind:'tabela',label,title:`${label}: semifinais definidas`,body:`${joined(semis)}.`,confs:[...new Set(order.slice(0,4).map(confOf))],clubs:order.slice(0,4),weight:1});
  }
  const final=comp.cup.find(r=>r.group===e&&r.stage==='f');
  if(b.champion&&final){
   const s=seen(final,b.champion);
   out.push({id:`campeao:${e}`,day:final.day,kind:'campeao',label:`${label} · Final`,title:`${name(b.champion)} é campeão do ${label}`,body:`Vitória por ${s.won}–${s.lost} sobre ${name(s.rival)}, com mapas de ${joined(s.scores)}.`,confs:[...new Set([confOf(final.a),confOf(final.b)])],clubs:[b.champion,s.rival],weight:0});
  }
 }
 // Friendlies are public; a Scrim is private and is skipped by kind. Unanswered, refused or cancelled invitations are not facts.
 for(const i of desk.agenda.invites){
  if(i.kind!=='amistoso'||i.status!=='concluido')continue;
  const m=desk.agenda.matches.find(x=>x.id===i.id)?.maps[0];if(!m)continue;
  const won=m.a>m.b,W=name(won?desk.mine:i.slot),L=name(won?i.slot:desk.mine),top=[...m.players].sort((x,y)=>y.k-x.k),best=top[0].k>top[1].k?top[0]:null;
  out.push({id:`amistoso:${i.id}`,day:i.date,kind:'amistoso',label:'Amistoso',title:`${W} vence ${L} em amistoso`,body:`Mapa único: ${Math.max(m.a,m.b)}–${Math.min(m.a,m.b)}.${best?` ${nickOf(best.id)} terminou com ${plural(best.k,'eliminação','eliminações')}.`:''}`,confs:[...new Set([confOf(desk.mine),confOf(i.slot)])],clubs:[desk.mine,i.slot],...(best?{athlete:best.id}:{}),weight:3});
 }
 return out.sort((x,y)=>y.day-x.day||x.weight-y.weight||x.id.localeCompare(y.id));
}
export type Filter='tudo'|'north'|'south'|'meu'|'competicoes'|'atletas';
export const FILTERS:readonly {id:Filter;label:string}[]=[{id:'tudo',label:'Tudo'},{id:'north',label:'North'},{id:'south',label:'South'},{id:'meu',label:'Meu clube'},{id:'competicoes',label:'Competições'},{id:'atletas',label:'Atletas'}];
export const filtered=(list:readonly News[],f:Filter,mine:string)=>list.filter(n=>f==='tudo'||(f==='north'||f==='south'?n.confs.includes(f):f==='meu'?n.clubs.includes(mine):f==='atletas'?!!n.athlete:n.kind!=='amistoso'&&n.kind!=='atleta'));
/** Front page: the main headline of the latest day plus up to three, alternating the kind when possible. */
export function frontPage(list:readonly News[],size=4):News[]{
 const out=list.slice(0,1);
 for(const fresh of [true,false])for(const n of list){if(out.length>=size)break;if(!out.includes(n)&&(!fresh||(n.day===list[0].day&&!out.some(o=>o.kind===n.kind))))out.push(n);}
 return out;
}
