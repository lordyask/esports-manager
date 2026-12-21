import test from 'node:test';
import assert from 'node:assert/strict';
import {CALENDAR,DAYS,dateOf,dayOf,dm,eventsOn,officialDays,officialOn} from '../lib/b3/calendar.ts';
import {advanceDay,blocker,clockProblem,enrollment,newClock,unread,welcome} from '../lib/b3/clock.ts';
import type {Clock,Message} from '../lib/b3/clock.ts';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {marketFor} from '../lib/b3/market.ts';
import {ECONOMY,salaryOf} from '../lib/b3/economy.ts';
import {openFinance,status} from '../lib/b3/finance.ts';
import {confirmOrganization,emptyDraft} from '../lib/b3/organization.ts';
import {decodeSave,emptyData,encodeSave,newProgress} from '../lib/b3/save.ts';
import {sha256} from '../src/hash.ts';

const org=confirmOrganization({...emptyDraft(),step:'review',conference:'north',country:'us',name:'Black Lynx',tag:'blx'});
const pick=marketFor(CATALOG,'north').free.slice(3,8);
const fin=()=>openFinance(pick.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)})));
/** Plays the whole journey, settling every official day as INC-05 will; used to check the clock in isolation. */
function run(){
 let clock:Clock=newClock(),finance=fin(),inbox:Message[]=newProgress(org).inbox!;const paidOn:number[]=[];
 while(clock.day<DAYS){
  const b=blocker(clock);if(b)clock={...clock,resolved:[...clock.resolved,b.day]};
  const r=advanceDay(clock,finance,inbox);assert.ok(r.ok);if(!r.ok)break;
  if(r.paid>0)paidOn.push(r.clock.day);({clock,finance,inbox}=r);
 }
 return {clock,finance,inbox,paidOn};
}

test('calendar: 71 days, key dates and official days match the regulation',()=>{
 assert.equal(DAYS,71);assert.equal(dateOf(1),'2027-01-01');assert.equal(dateOf(71),'2027-03-12');
 assert.equal(dayOf('2027-01-15'),15);assert.equal(dayOf('2027-02-28'),59);assert.equal(dayOf('2027-03-12'),71);assert.equal(dm(38),'07/02');
 assert.deepEqual(officialDays().filter(d=>officialOn(d)),[15,18,21,24,27,38,45,52]);
 assert.deepEqual(CALENDAR.filter(e=>e.official==='qualified').map(e=>e.day),[63,66]);
 assert.deepEqual(CALENDAR.filter(e=>e.kind==='payment').map(e=>dm(e.day)),['31/01','28/02','12/03']);
 const ids=CALENDAR.map(e=>e.id);assert.equal(new Set(ids).size,ids.length);
 for(const e of CALENDAR){assert.ok(e.day>=1&&e.to<=DAYS&&e.day<=e.to,e.id);}
 for(let d=1;d<=DAYS;d++)assert.ok(CALENDAR.filter(e=>e.official==='all'&&eventsOn(d).includes(e)).length<=1,'one official series per day');
 // the ten full days without official matches, 28/01 to 06/02
 for(let d=28;d<=37;d++)assert.equal(officialOn(d),null);
});
test('clock: stops on the first official day until it is settled; then continues',()=>{
 let c=newClock(),f=fin(),i=newProgress(org).inbox!;
 for(let n=1;n<15;n++){const r=advanceDay(c,f,i);assert.ok(r.ok);if(r.ok)({clock:c,finance:f,inbox:i}=r);}
 assert.equal(c.day,15);assert.equal(blocker(c)?.id,'challenger-1');
 const r=advanceDay(c,f,i);assert.equal(r.ok,false);assert.match((r as any).reason,/Rodada 1.*15\/01/);
 const ok=advanceDay({...c,resolved:[15]},f,i);assert.ok(ok.ok&&ok.clock.day===16);
});
test('clock: salaries are paid once, on the contract dates, and the journey ends at day 71',()=>{
 const {clock,finance,inbox,paidOn}=run();
 assert.equal(clock.day,71);assert.deepEqual(paidOn,[31,59,71]);
 const total=finance.contracts.reduce((n,c)=>n+c.installments.reduce((m,p)=>m+p.amount,0),0);
 assert.equal(finance.balance,ECONOMY.capital-total);assert.equal(status(finance).due,0);
 assert.equal(finance.ledger.filter(e=>e.kind==='salary').length,15);
 assert.equal(clockProblem(clock,finance,inbox),null);
 assert.deepEqual(inbox.filter(m=>m.kind==='payment').map(m=>m.day),[31,59,71]);
 assert.equal(inbox.filter(m=>m.id==='welcome').length,1);
 const end=advanceDay(clock,finance,inbox);assert.equal(end.ok,false);assert.match((end as any).reason,/fim/);
});
test('clock: advancing is pure and never duplicates messages or payments',()=>{
 let c:Clock={day:30,resolved:[15,18,21,24,27]};const f=fin(),i=newProgress(org).inbox!;
 const a=advanceDay(c,f,i),b=advanceDay(c,f,i);assert.deepEqual(a,b);
 assert.ok(a.ok&&a.paid===5);
 // replaying the same day from the saved result changes nothing
 if(a.ok){const again=advanceDay({day:30,resolved:c.resolved},a.finance,a.inbox);assert.ok(again.ok&&again.paid===0&&again.finance.balance===a.finance.balance);assert.equal(again.ok&&again.inbox.filter(m=>m.id==='pay:2027-01-31').length,1);}
});
test('inbox: welcome message names the organization, the conference and the first round',()=>{
 const m=welcome(org);assert.match(m.body,/Black Lynx/);assert.match(m.body,/North/);assert.match(m.body,/15\/01/);assert.equal(unread([m]),1);
});
test('inbox: automatic enrollment notice names conference, rivals, rounds and destinations; a new career has it once',()=>{
 const m=enrollment(org);
 assert.equal(m.id,'enroll');assert.match(m.body,/inscrita automaticamente/);assert.match(m.body,/North/);
 for(const r of ['15/01','18/01','21/01','24/01','27/01'])assert.match(m.body,new RegExp(r));
 assert.match(m.body,/28\/01/);assert.match(m.body,/Masters/);assert.match(m.body,/Rivals/);
 assert.match(m.body,/DEAD SIGNAL/);assert.doesNotMatch(m.body,/NIGHTFALL/,'the replaced founder slot is not a rival');
 assert.doesNotMatch(m.body,/RECKON|ALTURA/,'south rivals do not appear');
 const inbox=newProgress(org).inbox!;assert.equal(inbox.filter(x=>x.id==='enroll').length,1);assert.ok(clockProblem(newClock(),fin(),inbox)===null);
});
test('inbox: older careers receive the enrollment notice once, on the next advance',()=>{
 const old=newProgress(org).inbox!.filter(m=>m.id!=='enroll'),me={id:'me',conf:'north' as const,name:()=>'Black Lynx'};
 const a=advanceDay(newClock(),fin(),old,undefined,me);assert.ok(a.ok);
 assert.equal(a.ok&&a.inbox.filter(m=>m.id==='enroll').length,1);
 const b=a.ok?advanceDay(a.clock,a.finance,a.inbox,a.competition,me):a;assert.ok(b.ok&&b.inbox.filter(m=>m.id==='enroll').length===1);
});
function envelope(schema:number,data:unknown){return JSON.stringify({format:'ttt-save',schema,build:'t',digest:sha256(JSON.stringify(data)),data});}
test('save: schema 10 round trip; a schema 9 career is migrated to day 1 with a welcome message',()=>{
 const data={...emptyData(),organization:org,market:{catalog:CATALOG.id,selection:[],roster:pick},finance:fin(),...newProgress(org)};
 assert.deepEqual(decodeSave(encodeSave(data,'t')).data,data);
 const old={draft:null,organization:org,market:data.market,finance:data.finance};
 const mig=decodeSave(envelope(9,old)).data;assert.equal(mig.clock!.day,1);assert.equal(mig.inbox![0].id,'welcome');assert.deepEqual(mig.finance,data.finance);
 const draftOnly=decodeSave(envelope(9,{draft:data.draft,organization:null,market:null,finance:null})).data;assert.equal(draftOnly.clock,null);
});
test('save: inconsistent clocks are refused',()=>{
 const base={...emptyData(),organization:org,market:{catalog:CATALOG.id,selection:[],roster:pick},finance:fin(),...newProgress(org)};
 const bad=(d:any,re:RegExp)=>assert.throws(()=>decodeSave(encodeSave(d,'t')),re);
 bad({...base,clock:{day:72,resolved:[]}},/Relógio/);
 bad({...base,clock:{day:20,resolved:[]}},/sem resultado/);
 bad({...base,clock:{day:31,resolved:[15,18,21,24,27]}},/Pagamentos vencidos/);
 bad({...base,clock:{day:10,resolved:[15]}},/resolvidas/);
 bad({...base,clock:null,inbox:null},/Relógio/);
 bad({...emptyData(),clock:newClock(),inbox:[]},/Relógio/);
 bad({...base,inbox:[...base.inbox!,base.inbox![0]]},/entrada/);
 bad({...base,inbox:[{...base.inbox![0],day:5}]},/Mensagem/);
});
