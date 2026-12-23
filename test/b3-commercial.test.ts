import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {CATALOG,athleteById} from '../lib/b3/catalog.ts';
import {PRINCIPALS,aiChoice,aiPrincipals,fixedPayments,fixedRevenue,signPrincipal} from '../lib/b3/commercial.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {financeProblem,guaranteed,isBonus,openFinance,payWinBonuses,processPayments,totalCost} from '../lib/b3/finance.ts';
import {recordDay} from '../lib/b3/clock.ts';
import {scheduleOn} from '../lib/b3/circuit.ts';
import {emptyCompetition} from '../lib/b3/standings.ts';
import {movements,totals} from '../lib/b3/finance-view.ts';
import {marketFor} from '../lib/b3/market.ts';
import {confirmOrganization,emptyDraft,replacedSlot} from '../lib/b3/organization.ts';
import {sha256} from '../src/hash.ts';
import {decodeSave,emptyData,encodeSave,newProgress,SAVE_SCHEMA} from '../lib/b3/save.ts';
import {commit,load,openDb} from '../lib/b3/store.ts';

const org=confirmOrganization({...emptyDraft(),conference:'south',country:'br',name:'Teste Clube',tag:'TST',step:'review'});
const roster=marketFor(CATALOG,'south').free.slice(0,5);
const open=()=>openFinance(roster.map(id=>({athlete:id,salary:salaryOf(athleteById(id)!)})));
const pending=()=>({...open(),commercial:{principal:'pending' as const,ai:{}}});
const data=(finance:ReturnType<typeof open>)=>({...emptyData(),organization:org,market:{catalog:CATALOG.id,selection:[],roster:[...roster]},finance,...newProgress(org)});

test('founding values match SP-09 (signing 02/01)',()=>{
 assert.deepEqual(PRINCIPALS.map(b=>fixedRevenue(b.id)),[16484,12952,5887]);
 assert.deepEqual(fixedPayments('wynx').map(p=>[p.date,p.amount]),[['2027-01-31',6774],['2027-02-28',7000],['2027-03-12',2710]]);
});
test('one signature, or none, and it is final',()=>{
 for(const choice of ['wynx','skx','pulse','none'] as const){
  const f=signPrincipal(pending(),choice,'south');
  assert.equal(financeProblem(f,roster),null);
  assert.equal(f.balance,40000,'nothing is advanced on signing');
  assert.equal(guaranteed(f),choice==='none'?0:fixedRevenue(choice));
  assert.throws(()=>signPrincipal(f,'wynx','south'),/já foi feita/);
 }
});
test('fixed revenue is paid with payroll, once, and closes on 12/03',()=>{
 const f=signPrincipal(pending(),'skx','south');
 assert.equal(processPayments(f,'2027-01-30').paid,0);
 const jan=processPayments(f,'2027-01-31').finance;
 assert.equal(jan.ledger.filter(e=>e.kind==='sponsor').length,1);
 assert.equal(jan.ledger.filter(e=>e.kind==='salary').length,5);
 assert.equal(processPayments(jan,'2027-01-31').paid,0);
 const end=processPayments(jan,'2027-03-12').finance;
 assert.equal(end.balance,40000-totalCost(f)+12952);
 assert.equal(totals(end).revenue,12952);
 assert.equal(guaranteed(end),0);
 assert.equal(financeProblem(end,roster),null);
 const day=movements(end).filter(m=>m.date==='2027-01-31').map(m=>m.kind);
 assert.deepEqual(day,['sponsor','salary'],'money in is listed before money out');
});
test('a sponsor entry without its contract is rejected',()=>{
 const f=processPayments(signPrincipal(pending(),'pulse','south'),'2027-01-31').finance;
 assert.match(financeProblem({...f,commercial:{...f.commercial,principal:'none'}},roster)!,/patrocínio/);
 const c=f.commercial.principal as any;
 assert.match(financeProblem({...f,commercial:{...f.commercial,principal:{...c,brand:'wynx'}}},roster)!,/patrocínio/i);
});
test('AI organizations choose by the provisional ECO-02 rule; the manager keeps the other eleven slots',()=>{
 assert.equal(aiChoice(43000,40),'wynx');assert.equal(aiChoice(42999,55),'skx');assert.equal(aiChoice(42999,54.9),'pulse');
 for(const conf of ['north','south'] as const)assert.equal(Object.keys(aiPrincipals(conf)).length,11);
});
test('pending choice survives a reload on day 1 only; older careers are restarted',async()=>{
 assert.equal(decodeSave(encodeSave(data(pending()),'t')).data.finance!.commercial.principal,'pending');
 const later=data(pending());later.clock={day:2,resolved:[]};
 assert.throws(()=>decodeSave(encodeSave(later,'t')),/pendente/);
 const db=await openDb('commercial',new IDBFactory());
 await commit(db,data(signPrincipal(pending(),'wynx','south')),0,'t');
 assert.equal((await load(db)).status,'ok');
 const old=data(open()) as any;delete old.finance.commercial;
 const text=JSON.stringify({format:'ttt-save',schema:SAVE_SCHEMA-1,build:'t',digest:sha256(JSON.stringify(old)),data:old});
 await new Promise<void>((ok,no)=>{const t=db.transaction('save','readwrite');t.objectStore('save').put({revision:1,text},'active');t.oncomplete=()=>ok();t.onerror=()=>no(t.error);});
 const l=await load(db);
 assert.equal(l.status,'reset');assert.equal(l.data.organization,null);
});

const mine=replacedSlot('south');
const win=(id:string,winner=mine)=>({id,winner});
test('one bonus per series won, never per defeat, never twice, never for WYNX',()=>{
 const f=signPrincipal(pending(),'skx','south');
 const a=payWinBonuses(f,[win('s1'),win('s2','S-T3-02'),win('tb1')],mine,'2027-01-15');
 assert.deepEqual(a.paid.map(e=>e.amount),[800,800],'a tiebreak series pays too');
 assert.equal(a.finance.balance,41600);
 assert.equal(payWinBonuses(a.finance,[win('s1')],mine,'2027-01-15').paid.length,0);
 assert.equal(financeProblem(a.finance,roster),null);
 assert.equal(payWinBonuses(signPrincipal(pending(),'wynx','south'),[win('s1')],mine,'2027-01-15').paid.length,0);
 assert.equal(payWinBonuses(signPrincipal(pending(),'none','south'),[win('s1')],mine,'2027-01-15').paid.length,0);
 assert.match(financeProblem({...a.finance,commercial:{...a.finance.commercial,principal:'none'}},roster)!,/patrocínio/);
 assert.equal(guaranteed(a.finance),12952,'bonuses do not consume the fixed revenue');
});
test('the official day settles the bonus once, and a receipt without a won series is refused',()=>{
 const me={id:mine,conf:'south' as const,name:(id:string)=>id};
 let comp=emptyCompetition(),fin=signPrincipal(pending(),'pulse','south'),wins=0;
 for(const day of [15,18,21,24,27]){
  const clock={day,resolved:[15,18,21,24,27].filter(d=>d<day)};
  const results=scheduleOn(day,comp).map(x=>{const home=x.a===mine||x.b===mine,winner=home?mine:x.a;if(home)wins++;
   return {id:x.id,day,conf:x.conf,round:x.round,a:x.a,b:x.b,winner,maps:winner===x.a?[{map:'m',a:13,b:5},{map:'m',a:13,b:7}]:[{map:'m',a:5,b:13},{map:'m',a:7,b:13}],human:home};});
  const out=recordDay(clock,comp,results as any,me,fin);comp=out.competition;fin=out.finance!;
  assert.equal(out.messages.filter(m=>m.id.startsWith('spw:')).length,1);
  assert.throws(()=>recordDay(out.clock,comp,results as any,me,fin),/já foi concluído/);
 }
 assert.equal(wins,5);
 assert.equal(fin.ledger.filter(isBonus).length,5);
 assert.equal(fin.balance,40000+5*1600);
});
test('a save with a bonus for a series that was not won is rejected',()=>{
 const f=payWinBonuses(signPrincipal(pending(),'skx','south'),[win('ghost')],mine,'2027-01-02').finance;
 const d=data(f);
 assert.throws(()=>decodeSave(encodeSave(d,'t')),/sem vitória/);
});
