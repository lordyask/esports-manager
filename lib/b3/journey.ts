/**
 * Jornada do Treinador: milestones of the career. Nothing is stored and nothing is paid: each one is read from what the save
 * already records, so old careers see what they have done and reloading never changes it.
 */
import {bracket,phase} from './circuit.ts';
import type {Event} from './circuit.ts';
import {pointsWon} from './condition.ts';
import type {Condition} from './condition.ts';
import type {Conference} from './countries.ts';
import {DAYS} from './calendar.ts';
import type {Competition} from './standings.ts';
import {seen} from './news.ts';
import type {Trial} from './trial.ts';
import {TRIAL_NAME} from './trial.ts';

export type Go='trial'|'training'|'scrim'|'match'|'competitions';
export interface Goal {id:string;title:string;text:string;state:'done'|'open'|'missed';/** day it was reached, when the save knows it */day?:number;go?:Go;}
export interface Chapter {id:string;title:string;goals:Goal[];}
export interface Coach {series:[number,number];maps:[number,number];/** official rounds ordered by the manager */rounds:number;/** longest run of official wins */streak:number;/** attribute points the squad won */points:number;}
export interface Journey {chapters:Chapter[];done:number;total:number;/** open milestones, in order */next:Goal[];coach:Coach;}
export interface Desk {competition:Competition;condition:Condition;conf:Conference;mine:string;roster:readonly string[];day:number;trial:Trial|null;}

export function journey({competition:comp,condition:c,conf,mine,roster,day,trial}:Desk):Journey{
 const own=[...comp.results,...comp.cup].filter(r=>r.a===mine||r.b===mine).sort((x,y)=>x.day-y.day),wins=own.filter(r=>r.winner===mine);
 const confirmed=comp.confirmed[conf],event:Event|null=confirmed&&!confirmed.unresolved?confirmed.masters.includes(mine)?'masters':confirmed.rivals.includes(mine)?'rivals':null:null;
 const label=event==='masters'?'Masters':event==='rivals'?'Rivals':'Masters ou Rivals';
 const stageGames=event?comp.cup.filter(r=>r.group===event&&(r.a===mine||r.b===mine)):[],table=event?phase(event,comp):null,br=event?bracket(event,comp):null;
 const semi=!!br?.semis.some(f=>f.a===mine||f.b===mine),semiGame=stageGames.find(r=>r.stage==='sf'),finalGame=stageGames.find(r=>r.stage==='f');
 // The campaign ends out of the top four, with a lost semifinal, after the final or with the calendar.
 const over=day>=DAYS||!!table?.order&&!semi||!!semiGame&&semiGame.winner!==mine||!!finalGame;
 const goal=(id:string,title:string,text:string,at:number|null|undefined,lost:boolean,go?:Go):Goal=>at!=null?{id,title,text,state:'done',day:at}:lost?{id,title,text,state:'missed'}:{id,title,text,state:'open',...(go?{go}:{})};
 const first=(kinds:readonly string[])=>c.history.filter(e=>kinds.includes(e.kind)).sort((x,y)=>x.day-y.day)[0]?.day,ended=day>=DAYS;
 const comeback=wins.find(r=>{const m=r.maps[0];return (r.a===mine)!==(m.a>m.b);}),commanded=own.find(r=>r.maps.every(m=>m.manual===m.a+m.b));
 const chapters:Chapter[]=[
  {id:'fundacao',title:'Fundação',goals:[
   goal('organizacao','Fundar a organização','Nome, país e emblema definidos.',1,false),
   goal('elenco','Montar o elenco','Cinco atletas contratados.',1,false),
   goal('prova',TRIAL_NAME,'Amistoso guiado de 6 rounds: 3 de ataque e 3 de defesa. Não gasta energia nem dinheiro.',trial?.day,false,'trial')]},
  {id:'preparacao',title:'Preparação',goals:[
   goal('treino','Primeiro treino','Conclua um treino de atributos ou de agentes.',first(['attributes','agents']),ended,'training'),
   goal('amistoso','Testar o time','Dispute uma Scrim ou um Amistoso.',first(['scrim','amistoso']),ended,'scrim'),
   goal('ascensao','Entrar na Ascensão Nexus','Conclua as séries classificatórias da Ranqueada e receba uma classe.',c.nexus.np!==null?Math.max(1,...c.nexus.placement.map(p=>p.day)):null,ended,'training')]},
  {id:'challenger',title:'Challenger League',goals:[
   goal('estreia','Estreia oficial','Dispute sua primeira série oficial.',own[0]?.day,over,'match'),
   goal('vitoria','Primeira vitória oficial','Vença uma série oficial.',wins[0]?.day,over,'match'),
   goal('comando','Do primeiro ao último round','Comande uma série oficial inteira, sem simular.',commanded?.day,over,'match'),
   goal('virada','Virada','Vença uma série oficial depois de perder o primeiro mapa.',comeback?.day,over,'match'),
   goal('masters','Vaga no Masters','Termine a fase da conferência entre os classificados ao Masters.',event==='masters'?own.filter(r=>!('stage' in r)||r.stage==='tb'&&r.group===conf).at(-1)?.day:null,event==='rivals'||ended,'competitions')]},
  {id:'palco',title:`Palco maior: ${label}`,goals:[
   goal('palco-vitoria',`Vencer no ${label}`,'Ganhe uma série da fase entre conferências.',stageGames.find(r=>r.winner===mine)?.day,over,'competitions'),
   goal('semifinal','Chegar à semifinal','Termine a fase inicial entre os quatro primeiros.',semi?Math.max(...comp.cup.filter(r=>r.group===event&&(r.stage==='mr'||r.stage==='tb')).map(r=>r.day)):null,over,'competitions'),
   goal('titulo',`Ser campeão do ${label}`,'Vença a final.',br?.champion===mine?finalGame?.day:null,over,'competitions')]},
 ];
 let run=0,streak=0;for(const r of own){run=r.winner===mine?run+1:0;streak=Math.max(streak,run);}
 const maps=own.map(r=>seen(r,mine)),goals=chapters.flatMap(x=>x.goals);
 return {chapters,done:goals.filter(g=>g.state==='done').length,total:goals.length,next:goals.filter(g=>g.state==='open'),
  coach:{series:[wins.length,own.length-wins.length],maps:[maps.reduce((n,s)=>n+s.won,0),maps.reduce((n,s)=>n+s.lost,0)],rounds:own.reduce((n,r)=>n+r.maps.reduce((k,m)=>k+(m.manual??0),0),0),streak,points:roster.reduce((n,id)=>n+pointsWon(c,id),0)}};
}
