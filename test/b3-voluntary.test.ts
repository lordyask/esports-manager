import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {emptyCondition,energyOf,vital} from '../lib/b3/condition.ts';
import type {Condition} from '../lib/b3/condition.ts';
import {emptyCompetition} from '../lib/b3/standings.ts';
import {agendaProblem,cancel,endDay,relationPoints} from '../lib/b3/agenda.ts';
import type {Ctx,Directive,Invite,Kind} from '../lib/b3/agenda.ts';
import {finishSession,planFor,playMap,playProblem} from '../lib/b3/voluntary.ts';
import {pickAgents} from '../lib/b3/engine-adapter.ts';
import {trainProblem} from '../lib/b3/day.ts';
import {replacedSlot} from '../lib/b3/organization.ts';

const mine=replacedSlot('north'),roster=CATALOG.clubs[mine]??[];
const rival='N-T3-01',rival2='N-T3-03';
const inv=(kind:Kind,slot:string,date=5,status:Invite['status']='confirmado'):Invite=>({id:`${date}:${kind}:${slot}:${date}`,kind,slot,from:'manager',created:date,date,status});
const ctx=(invites:Invite[],day=5,condition:Condition=emptyCondition()):Ctx=>({condition:{...condition,agenda:{offers:null,matches:[],invites}},day,competition:emptyCompetition(),mine,roster,salt:'Time|TT'});
const step=(x:Ctx,id:string,d:Directive|null=null):Ctx=>({...x,condition:playMap(x,id,d).condition});

test('a Scrim is three maps even when decided, with energy and XP per map for both clubs',()=>{
 const s=inv('scrim',rival);let x=ctx([s]);
 const before=vital(x.condition,roster[0]);
 x=step(x,s.id);
 assert.equal(x.condition.agenda.invites[0].status,'iniciado');
 assert.equal(energyOf(x.condition,roster[0]),91);assert.equal(energyOf(x.condition,CATALOG.clubs[rival][0]),91);
 assert.ok(vital(x.condition,roster[0]).xp[5]>before.xp[5]);assert.equal(vital(x.condition,roster[0]).xp[0],0);
 assert.match(trainProblem(x.condition,5,x.competition,mine,roster)??'',/já foi feita/);
 x=step(x,s.id);x=step(x,s.id);
 assert.equal(x.condition.agenda.invites[0].status,'concluido');assert.equal(x.condition.agenda.matches[0].maps.length,3);
 assert.equal(energyOf(x.condition,roster[0]),73);assert.equal(relationPoints(x.condition.agenda,rival),1);
 assert.throws(()=>playMap(x,s.id,null));
 assert.equal(agendaProblem(x.condition.agenda,5),null);
 for(const m of x.condition.agenda.matches[0].maps){
  assert.equal(m.attack[0]+m.defense[0],m.a);assert.equal(m.players.filter(p=>p.team==='A').reduce((n,p)=>n+p.k,0),m.players.filter(p=>p.team==='B').reduce((n,p)=>n+p.d,0));
 }
});

test('the same save gives the same map: reloading never re-rolls',()=>{
 const s=inv('scrim',rival),x=ctx([s]);
 assert.deepEqual(playMap(x,s.id,null).condition,playMap(structuredClone(x),s.id,null).condition);
});

test('every Scrim directive changes what the team does on Doca V2',()=>{
 const s=inv('scrim',rival),x=ctx([s]);
 const base=playMap(x,s.id,{mode:'equilibrado'}).condition.agenda.matches[0].maps[0];
 const team=roster.map(id=>ATHLETES.get(id)!),usual=pickAgents(team).map(p=>p.agent);
 // first free alternative for one athlete
 let agents:string[]|null=null;
 for(let i=0;i<team.length&&!agents;i++)for(const g of [team[i].main,team[i].second,team[i].third])if(!usual.includes(g as never)){agents=usual.map((u,k)=>k===i?g:u);break;}
 const plans=(d:Directive|null)=>JSON.stringify(Array.from({length:8},(_,r)=>planFor(d,mine,r)));
 for(const mode of ['ofensivo','defensivo'] as const)assert.notEqual(plans({mode}),plans(null));
 const fixed=planFor({mode:'especifica',attack:'split',defense:'retake'},mine,3);assert.deepEqual([fixed.attack,fixed.defense],['split','retake']);
 assert.ok(agents,'squad has an alternative agent');
 const comp=playMap(x,s.id,{mode:'composicao',agents:agents!}).condition.agenda.matches[0].maps[0];
 assert.notDeepEqual(comp.players,base.players);
 assert.throws(()=>playMap(x,s.id,{mode:'composicao',agents:[usual[0],usual[0],usual[0],usual[0],usual[0]]}));
});

test('Amistoso: one map, 10 energy, two different rivals a day, nothing else booked after',()=>{
 const a=inv('amistoso',rival),b=inv('amistoso',rival2);let x=ctx([a,b]);
 x=step(x,a.id,{mode:'ofensivo'});
 assert.equal(x.condition.agenda.matches[0].maps[0].directive,null);
 assert.equal(x.condition.agenda.invites[0].status,'concluido');assert.equal(energyOf(x.condition,roster[0]),90);
 assert.equal(playProblem(x,b.id),null);x=step(x,b.id);
 assert.equal(energyOf(x.condition,roster[0]),80);assert.equal(x.condition.history.length,1);
 assert.equal(agendaProblem(x.condition.agenda,5),null);
});

test('ending early or advancing the day keeps only the maps played; unplayed reservations cost nothing',()=>{
 const s=inv('scrim',rival);let x=step(ctx([s]),s.id);
 assert.throws(()=>cancel(x,s.id));
 const ended={...x,condition:finishSession(x,s.id).condition};
 assert.equal(ended.condition.agenda.invites[0].status,'parcial');assert.equal(energyOf(ended.condition,roster[0]),91);assert.equal(agendaProblem(ended.condition.agenda,5),null);
 assert.equal(endDay(x).condition.agenda.invites[0].status,'parcial');
 const idle=ctx([inv('scrim',rival)]),closed=endDay(idle);
 assert.equal(closed.condition.agenda.invites[0].status,'encerrado');assert.deepEqual(closed.condition.athletes,{});
});

test('a tired squad cannot start, and a match is only played on its date',()=>{
 const s=inv('scrim',rival,6);assert.match(playProblem(ctx([s],5),s.id)??'',/data marcada/);
 const tired:Condition={...emptyCondition(),athletes:{[roster[0]]:{energy:48,xp:Array(8).fill(0),up:Array(8).fill(0),agents:{}}}};
 const t=inv('scrim',rival);assert.match(playProblem(ctx([t],5,tired),t.id)??'',/energia 48/);
});

test('a schema 17 career opens with an empty match list, and a played match survives save and load',async()=>{
 const {decodeSave,encodeSave,emptyData,newMarket,newProgress,SAVE_SCHEMA}=await import('../lib/b3/save.ts');
 const {confirmOrganization,emptyDraft}=await import('../lib/b3/organization.ts');
 const {marketFor}=await import('../lib/b3/market.ts');
 const {openFinance}=await import('../lib/b3/finance.ts');
 const {salaryOf}=await import('../lib/b3/economy.ts');
 const {athleteById}=await import('../lib/b3/catalog.ts');
 const {sha256}=await import('../src/hash.ts');
 assert.equal(SAVE_SCHEMA,18);
 const o=confirmOrganization({...emptyDraft(),conference:'north',country:'us',name:'Time Teste',tag:'TTS'});
 const five=marketFor(CATALOG,'north').free.slice(0,5),p=newProgress(o);
 const data={...emptyData(),organization:o,market:{...newMarket(),roster:five},finance:openFinance(five.map(id=>({athlete:id,salary:salaryOf(athleteById(id)!)}))),...p};
 const old=structuredClone(data) as any;delete old.condition.agenda.matches;
 const loaded=decodeSave(JSON.stringify({format:'ttt-save',schema:17,build:'t',digest:sha256(JSON.stringify(old)),data:old})).data;
 assert.deepEqual(loaded.condition!.agenda.matches,[]);
 // Day 1 of the career; play a booked Scrim on it (rules only, the calendar gate is checked elsewhere).
 const s=inv('scrim',rival,1);
 const c=playMap({condition:{...loaded.condition!,agenda:{offers:null,matches:[],invites:[s]}},day:1,competition:loaded.competition!,mine,roster:five,salt:'Time Teste|TTS'},s.id,null).condition;
 const back=decodeSave(encodeSave({...loaded,condition:c},'t')).data;
 assert.deepEqual(back.condition,c);
});
