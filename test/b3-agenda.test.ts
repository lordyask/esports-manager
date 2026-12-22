import test from 'node:test';
import assert from 'node:assert/strict';
import {HORIZON,INTERVAL,PROFILE_OF,PROFILES,acceptance,agendaProblem,bookedOn,cancel,dateProblem,datesFor,endDay,levelOf,offersFor,plan,relationPoints,request,requestProblem,respond,startDay,todayOffers} from '../lib/b3/agenda.ts';
import type {Ctx,Invite,Kind} from '../lib/b3/agenda.ts';
import {emptyCondition} from '../lib/b3/condition.ts';
import {emptyCompetition} from '../lib/b3/standings.ts';
import {FOUNDERS} from '../lib/b3/organization.ts';
import {CATALOG} from '../lib/b3/catalog.ts';
import {officialOn,dayOf} from '../lib/b3/calendar.ts';
import {settleNight} from '../lib/b3/day.ts';
import {sha256} from '../src/hash.ts';
import {decodeSave,encodeSave,emptyData,newMarket,newProgress,SAVE_SCHEMA} from '../lib/b3/save.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {ATHLETES} from '../lib/b3/catalog.ts';
import {confirmOrganization,emptyDraft} from '../lib/b3/organization.ts';

const mine='N-T3-02',roster=CATALOG.clubs[mine]??CATALOG.free.slice(0,5);
const ctx=(day:number,salt='t'):Ctx=>({condition:emptyCondition(),day,competition:emptyCompetition(),mine,roster,salt});
const withInvites=(x:Ctx,invites:Invite[]):Ctx=>({...x,condition:{...x.condition,agenda:{offers:null,invites}}});
const tired=(x:Ctx,ids:readonly string[],energy:number):Ctx=>({...x,condition:{...x.condition,athletes:Object.fromEntries(ids.map(id=>[id,{energy,xp:Array(8).fill(0),up:Array(8).fill(0),agents:{}}]))}});
const inv=(o:Partial<Invite>&{slot:string;date:number}):Invite=>({id:`${o.created??o.date}:${o.kind??'scrim'}:${o.slot}:${o.date}`,kind:'scrim',from:'manager',created:o.date,status:'confirmado',...o});
/** First day and rival where a request is accepted / refused. */
function find(accepted:boolean,kind:Kind='amistoso'){
 for(let n=0;n<200;n++){
  const x=ctx(5,'s'+n);
  for(const slot of todayOffers(x)[kind]){const d=datesFor(x,kind,slot)[0];if(d===undefined)continue;const r=request(x,kind,slot,d);if(r.accepted===accepted)return {x,slot,date:d,r};}
 }
 throw new Error('not found');
}

test('profiles: fixed per slot, three of each, weights add to 100',()=>{
 assert.equal(Object.keys(PROFILE_OF).length,12);
 for(const id of ['A','B','C','D'] as const){assert.equal(Object.values(PROFILE_OF).filter(p=>p===id).length,3);assert.equal(Object.values(PROFILES[id].weights).reduce((a,b)=>a+b,0),100);}
});
test('offers: at most three real rivals, never the manager, stable across reloads and answers',()=>{
 const x=ctx(5);
 for(const kind of ['scrim','amistoso'] as const){
  const list=offersFor(x,kind);assert.ok(list.length<=3&&list.length>0);
  assert.deepEqual(offersFor(ctx(5),kind),list);
  for(const s of list){assert.notEqual(s,mine);assert.ok(FOUNDERS.some(f=>f.slot===s));}
 }
 const {x:a,slot,date,r}=find(false);
 assert.deepEqual(todayOffers({...a,condition:r.condition}),todayOffers(a));
 assert.equal(request(a,'amistoso',slot,date).accepted,false,'same save, same answer');
});
test('refusal: recorded, free, blocks the pair for three days, another rival can be asked the same day',()=>{
 const {x,slot,r}=find(false);const after={...x,condition:r.condition};
 assert.deepEqual(r.condition.athletes,x.condition.athletes);assert.equal(r.condition.lock,null);
 assert.match(requestProblem(after,'amistoso',slot)!,/Recusado/);
 assert.match(requestProblem({...after,day:7},'amistoso',slot)!,/Recusado/);
 assert.equal(requestProblem({...after,day:8},'amistoso',slot),null);
 const other=todayOffers(after).amistoso.find(s=>s!==slot);
 if(other)assert.equal(requestProblem(after,'amistoso',other),null);
 assert.throws(()=>request(after,'amistoso',slot,x.day),/Recusado/);
});
test('cancellation: free, same date cannot be booked again, the interval only counts performed activities',()=>{
 const {x,slot,date,r}=find(true);const after={...x,condition:r.condition};
 assert.equal(bookedOn(r.condition,date).length,1);
 const c=cancel(after,r.condition.agenda.invites[0].id);
 assert.deepEqual(c.condition.athletes,x.condition.athletes);assert.equal(c.notes.length,1);
 const cancelled={...x,condition:c.condition,day:x.day+1};
 assert.equal(dateProblem({...after,condition:c.condition},'amistoso',slot,date),'Esta data com o rival foi cancelada.');
 assert.doesNotMatch(dateProblem(cancelled,'amistoso',slot,date+1)??'',/Intervalo/);
});
test('calendar: official days and dates outside three days are never bookable',()=>{
 const day=dayOf('2027-01-15');assert.ok(officialOn(day));
 const x=ctx(day-1);
 for(const f of FOUNDERS)if(f.slot!==mine){assert.match(dateProblem(x,'scrim',f.slot,day)!,/oficial/);assert.match(dateProblem(x,'scrim',f.slot,day-1+HORIZON)!,/janela/);}
 assert.match(dateProblem(ctx(2),'amistoso','N-T3-01',2)!,/04\/01/);
 // Knockout days stay reserved while the fixtures are unknown.
 assert.match(dateProblem(ctx(dayOf('2027-03-03')),'amistoso','N-T3-01',dayOf('2027-03-04'))!,/oficial/);
 assert.match(dateProblem(ctx(70),'amistoso','N-T3-01',71)!,/janela/);
});
test('energy and agenda: scrim needs more than 48, one category per date, two friendlies, intervals of 7 and 10',()=>{
 const low=tired(ctx(5),roster,48);
 assert.match(dateProblem(low,'scrim','N-T3-01',5)!,/energia/);assert.equal(dateProblem(low,'amistoso','N-T3-01',5),null);
 const booked=withInvites(ctx(5),[inv({slot:'N-T3-01',date:5,kind:'amistoso'})]);
 assert.match(dateProblem(booked,'scrim','N-T3-03',5)!,/outra categoria/);
 assert.equal(dateProblem(booked,'amistoso','N-T3-03',5),null);
 assert.match(dateProblem(booked,'amistoso','N-T3-01',5)!,/este rival/);
 const two=withInvites(ctx(5),[inv({slot:'N-T3-01',date:5,kind:'amistoso'}),inv({slot:'N-T3-03',date:5,kind:'amistoso'})]);
 assert.match(dateProblem(two,'amistoso','N-T3-04',5)!,/completa/);
 for(const kind of ['scrim','amistoso'] as const){
  const done=(day:number)=>withInvites(ctx(day),[inv({slot:'N-T3-01',date:4,kind,status:'concluido'})]);
  assert.match(dateProblem(done(4+INTERVAL[kind]-1),kind,'N-T3-01',4+INTERVAL[kind]-1)!,/Intervalo/);
  assert.doesNotMatch(dateProblem(done(4+INTERVAL[kind]),kind,'N-T3-01',4+INTERVAL[kind])??'',/Intervalo/);
 }
});
test('relationship: one point per activity, at most one a week; levels 0-1, 2-4, 5+',()=>{
 const a={offers:null,invites:[4,5,11,18].map(date=>inv({slot:'N-T3-01',date,status:'concluido'}))};
 assert.equal(relationPoints(a,'N-T3-01'),3);
 assert.deepEqual([0,1,2,4,5,9].map(levelOf),['Neutro','Neutro','Cordial','Cordial','Parceiro de treino','Parceiro de treino']);
});
test('SC-14: three days, stable, official and confirmed first; a tired rival is unavailable',()=>{
 const x=ctx(13),p=plan(x,'N-T3-01');
 assert.equal(p.length,3);assert.deepEqual(plan(ctx(13),'N-T3-01'),p);assert.equal(p[2].intent,'official');
 const booked=withInvites(ctx(5),[inv({slot:'N-T3-01',date:6,kind:'amistoso',created:5})]);
 assert.equal(plan(booked,'N-T3-01')[1].intent,'amistoso');assert.equal(plan(booked,'N-T3-01')[1].confirmed,true);
 const low=tired(ctx(5),CATALOG.clubs['N-T3-01'],20);
 assert.equal(plan(low,'N-T3-01')[0].intent,'rest');assert.match(dateProblem(low,'amistoso','N-T3-01',5)!,/rival/);
 assert.ok(!offersFor(low,'scrim').includes('N-T3-01'));
});
test('day turn: unanswered invitations expire, today closes without cost, objective causes cancel with a notice',()=>{
 const x=withInvites(ctx(5),[inv({slot:'N-T3-01',date:5,kind:'amistoso'}),inv({slot:'N-T3-03',date:6,kind:'amistoso',created:5,from:'rival',status:'recebido'})]);
 const end=endDay(x);
 assert.deepEqual(end.condition.agenda.invites.map(i=>i.status),['encerrado','expirado']);assert.deepEqual(end.condition.athletes,x.condition.athletes);assert.equal(end.notes.length,1);
 const low=tired(withInvites(ctx(6),[inv({slot:'N-T3-01',date:6,created:5,kind:'amistoso'})]),CATALOG.clubs['N-T3-01'],30);
 const start=startDay(low);assert.equal(start.condition.agenda.invites[0].status,'cancelado');assert.match(start.notes[0].body,/Indisponibilidade/);
 assert.equal(start.condition.agenda.offers!.day,6);
 assert.throws(()=>respond({...x,condition:end.condition},x.condition.agenda.invites[1].id,true),/não está mais/);
});
test('a full season of day turns keeps the agenda valid; invitations arrive and can be answered',()=>{
 let c=emptyCondition(),received=0,accepted=0,emptyDays=0;const competition=emptyCompetition();
 for(let day=1;day<71;day++){
  const base={day,competition,mine,roster,salt:'season'};
  for(const i of c.agenda.invites.filter(i=>i.status==='recebido')){received++;try{c=respond({...base,condition:c},i.id,true).condition;accepted++;}catch(e){assert.ok(e instanceof Error);}}
  const offers=todayOffers({...base,condition:c});if(!offers.scrim.length&&!offers.amistoso.length)emptyDays++;
  for(const kind of ['scrim','amistoso'] as const){const slot=offers[kind][0];if(!slot)continue;const x={...base,condition:c};if(requestProblem(x,kind,slot))continue;const d=datesFor(x,kind,slot)[0];if(d!==undefined){const p=acceptance(x,kind,slot,d);assert.ok(p>=5&&p<=95);c=request(x,kind,slot,d).condition;}}
  c=endDay({...base,condition:c}).condition;c=settleNight(c,day,competition,mine,roster,'season');c=startDay({...base,day:day+1,condition:c}).condition;
  assert.equal(agendaProblem(c.agenda,day+1),null,`day ${day+1}`);
 }
 const by=(s:string)=>c.agenda.invites.filter(i=>i.status===s).length;
 console.log('agenda season: invitations',received,'accepted',accepted,'| requests refused',by('recusado'),'closed',by('encerrado'),'cancelled',by('cancelado'),'| days with no offer',emptyDays);
 assert.ok(received>0);
});
test('save 17: the agenda survives a round trip and schema 16 migrates to an empty one',()=>{
 const org=confirmOrganization({...emptyDraft(),step:'review',conference:'north',country:'us',name:'Black Lynx',tag:'BLX'}),five=CATALOG.free.slice(0,5);
 const data={...emptyData(),organization:org,market:{...newMarket(),roster:five},finance:openFinance(five.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)}))),...newProgress(org)};
 assert.equal(SAVE_SCHEMA,19);
 const {agenda,...rest}=data.condition!,old={...data,condition:rest};
 assert.deepEqual(decodeSave(JSON.stringify({format:'ttt-save',schema:16,build:'t',digest:sha256(JSON.stringify(old)),data:old})).data.condition!.agenda,agenda);
 const bad={...data,condition:{...data.condition!,agenda:{offers:null,invites:[{id:'x',kind:'scrim',slot:'nope',from:'manager',created:1,date:1,status:'confirmado'}]}}};
 assert.throws(()=>decodeSave(encodeSave(bad as any,'t')),/Condição/);
});
