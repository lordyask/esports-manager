import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {ovr} from '../lib/b3/athletes.ts';
import {marketFor,rosterProblem} from '../lib/b3/market.ts';
import {ECONOMY,bandOf,contractCost,contractPayments,divRound,profileOf,project,projectAi,projectRoster,salaryOf,scheduleFactor} from '../lib/b3/economy.ts';
import type {EconomyConfig} from '../lib/b3/economy.ts';
import {canCommit,financeProblem,openFinance,processPayments,status,totalCost} from '../lib/b3/finance.ts';
import {confirmOrganization,emptyDraft,FOUNDERS} from '../lib/b3/organization.ts';
import {decodeSave,emptyData,encodeSave,newMarket,newProgress} from '../lib/b3/save.ts';
import {commit,load,openDb} from '../lib/b3/store.ts';

const sal=(id:string)=>salaryOf(ATHLETES.get(id)!);
const org=(c:'north'|'south')=>confirmOrganization({...emptyDraft(),step:'review',conference:c,country:c==='north'?'us':'br',name:'Black Lynx',tag:'blx'});
const fin=(ids:string[])=>openFinance(ids.map(id=>({athlete:id,salary:sal(id)})));

test('85 salaries match the approved M2 table (research CSV), multiples of 50 within 2.000-5.000',()=>{
 const rows=readFileSync(new URL('../tools/b3-economia/rework-fundador/salarios-fundador-v0.2.csv',import.meta.url),'utf8').replace(/^\uFEFF/,'').trim().split('\n').slice(1).map(l=>l.split(';'));
 assert.equal(rows.length,85);
 for(const r of rows){assert.equal(sal(r[0]),Number(r[7]),r[1]);}
 for(const a of CATALOG.athletes){const s=salaryOf(a);assert.ok(s>=2000&&s<=5000&&s%50===0);}
 const bands:Record<string,number>={};for(const a of CATALOG.athletes){const b=bandOf(salaryOf(a));bands[b]=(bands[b]??0)+1;}
 assert.deepEqual(bands,{'Elite do Tier 3':8,'Destaque':17,'Valorizado':28,'Regular':19,'Econômico':13});
});
test('catalog v0.2 corrected is the active one: 10 potentials adjusted, still not homologated',()=>{
 assert.equal(CATALOG.id,'ttt-fj-catalogo-fundador-candidato-v0.2');assert.equal(ATHLETES.get('ATH-085')!.potential,70);assert.equal(ATHLETES.get('ATH-063')!.potential,85);
 assert.equal(CATALOG.provisional,true);
});
test('salary formula: boundaries and independence from the catalog',()=>{
 const a=(attrs:number[],potential:number)=>({attrs,potential});
 assert.equal(salaryOf(a([54,54,54,54,54,54,54,54],80)),3150);
 assert.equal(salaryOf(a([30,30,30,30,30,30,30,30],40)),2000);assert.equal(salaryOf(a([70,70,70,70,70,70,70,70],95)),5000);
 const base=a([60,58,57,55,52,50,49,48],85);assert.equal(salaryOf({...base,attrs:[...base.attrs]}),salaryOf(base));
 for(const x of CATALOG.athletes)assert.ok(ovr(x)<=x.potential);
});
test('contract: 73/31 for the manager, 74/31 for pre-existing AI contracts; installments add up exactly',()=>{
 assert.deepEqual(scheduleFactor(ECONOMY.player),{num:73,den:31});assert.deepEqual(scheduleFactor(ECONOMY.ai),{num:74,den:31});
 assert.equal(ECONOMY.player.start,'2027-01-02');assert.equal(ECONOMY.ai.start,'2027-01-01');assert.equal(ECONOMY.player.end,'2027-03-12');
 for(const s of [2000,2050,3150,4450,5000]){
  const p=contractPayments(s,ECONOMY.player);
  assert.equal(p.length,3);assert.equal(p[0].amount,divRound(s*30,31));assert.equal(p[1].amount,s);
  assert.equal(p.reduce((n,x)=>n+x.amount,0),divRound(s*73,31));assert.equal(contractCost(s,ECONOMY.player),divRound(s*73,31));
  assert.ok(Math.abs(p[2].amount-s*12/31)<1.01);
  assert.equal(contractCost(s,ECONOMY.ai),divRound(s*74,31));
 }
 assert.equal(contractCost(3100,ECONOMY.player),7300);// 3100·73/31 exactly
 assert.equal(divRound(5,2),3);assert.equal(divRound(4,2),2);assert.equal(divRound(7,3),2);
});
test('projection, installments and ledger agree to the credit for every possible quintet sample',()=>{
 for(const c of ['north','south'] as const){
  const free=marketFor(CATALOG,c).free;
  for(let i=0;i+5<=free.length;i+=3){
   const ids=free.slice(i,i+5),p=projectRoster(ids.map(id=>ATHLETES.get(id)!)),f=fin(ids);
   assert.equal(totalCost(f),p.cost);assert.equal(p.balance,ECONOMY.capital-p.cost);
   const paid=processPayments(f,'2027-12-31').finance;
   assert.equal(paid.balance,p.balance);assert.equal(paid.balance,f.capital-p.cost);
   assert.equal(paid.ledger.filter(e=>e.kind==='salary').length,15);assert.equal(financeProblem(paid,ids),null);
   assert.equal(p.cashflow[2].cash,p.balance);assert.equal(p.payroll,ids.reduce((n,id)=>n+sal(id),0));
  }
 }
});
test('profile classification at the exact boundaries (cost vs capital, integer comparison)',()=>{
 const id=(c:number)=>profileOf(c).id;
 assert.equal(id(40000),'A');assert.equal(id(39999),'B');assert.equal(id(36000),'B');assert.equal(id(35999),'C');
 assert.equal(id(34000),'C');assert.equal(id(33999),'D');assert.equal(id(0),'D');assert.equal(id(60000),'A');
 const cfg:EconomyConfig={...ECONOMY,capital:10000};assert.equal(profileOf(10000,cfg).id,'A');assert.equal(profileOf(8499,cfg).id,'D');
});
test('profile distribution with the corrected calendar is meaningful in both NIGHTFALL alternatives',()=>{
 for(const c of ['north','south'] as const){
  const free=marketFor(CATALOG,c).free,pay=free.map(sal),n=free.length,count={A:0,B:0,C:0,D:0};let total=0;
  for(let a=0;a<n;a++)for(let b=a+1;b<n;b++)for(let d=b+1;d<n;d++)for(let e=d+1;e<n;e++)for(let f=e+1;f<n;f++){
   const cost=[a,b,d,e,f].reduce((s,i)=>s+contractCost(pay[i],ECONOMY.player),0);count[profileOf(cost).id]++;total++;
  }
  assert.equal(total,142506);
  for(const k of ['A','B','C','D'] as const)assert.ok(count[k]/total>0.1,`${c} ${k} ${count[k]/total}`);
 }
});
test('deficit rosters are allowed; projection warns and reports the extra revenue needed',()=>{
 const free=marketFor(CATALOG,'north').free,top=[...free].sort((a,b)=>sal(b)-sal(a)).slice(0,5);
 assert.equal(rosterProblem(top,free),null);
 const p=projectRoster(top.map(id=>ATHLETES.get(id)!));
 assert.ok(p.balance<0&&p.extraRevenue===-p.balance&&p.profile.id==='A'&&p.alerts.length>=2);assert.ok(p.firstNegative);
 const cheap=[...free].sort((a,b)=>sal(a)-sal(b)).slice(0,5),q=projectRoster(cheap.map(id=>ATHLETES.get(id)!));
 assert.equal(q.profile.id,'D');assert.equal(q.extraRevenue,0);assert.deepEqual(q.alerts,[]);
});
test('payments are processed on their dates, never twice, in any order',()=>{
 const ids=marketFor(CATALOG,'south').free.slice(0,5),f=fin(ids);
 const a=processPayments(f,'2027-01-30');assert.equal(a.paid,0);assert.equal(a.finance,f);
 const b=processPayments(f,'2027-01-31');assert.equal(b.paid,5);
 const again=processPayments(b.finance,'2027-01-31');assert.equal(again.paid,0);assert.equal(again.finance,b.finance);
 const c=processPayments(b.finance,'2027-02-28'),d=processPayments(c.finance,'2027-03-12');
 assert.equal(c.paid,5);assert.equal(d.paid,5);assert.equal(processPayments(d.finance,'2028-01-01').paid,0);
 const direct=processPayments(f,'2027-03-12').finance;assert.deepEqual(direct.ledger,d.finance.ledger);assert.equal(direct.balance,d.finance.balance);
 assert.equal(new Set(direct.ledger.map(e=>e.id)).size,direct.ledger.length);
 assert.equal(f.balance,f.capital);assert.equal(f.ledger.length,1);// input untouched
});
test('Modelo B: default is effective cash; a projected deficit alerts but does not block; mandatory and existing obligations preserved',()=>{
 assert.equal(ECONOMY.restriction,'cash');
 const free=marketFor(CATALOG,'north').free,top=[...free].sort((a,b)=>sal(b)-sal(a)).slice(0,5),f=fin(top),s=status(f);
 assert.ok(s.available<0&&s.balance===ECONOMY.capital&&!s.insufficient);// deficit projected, cash intact
 assert.equal(canCommit(f,1000,'voluntary').allowed,true);assert.equal(canCommit(f,ECONOMY.capital,'voluntary').allowed,true);
 assert.equal(canCommit(f,ECONOMY.capital+1,'voluntary').allowed,false);assert.match(canCommit(f,ECONOMY.capital+1,'voluntary').reason!,/Caixa insuficiente/);
 assert.equal(canCommit(f,10**9,'mandatory').allowed,true);assert.equal(f.contracts.length,5);
 // alternative configuration (not the default): future salaries are reserved
 const alt={...ECONOMY,restriction:'available' as const},sa=status(f,alt);
 assert.ok(sa.insufficient);assert.equal(canCommit(f,1,'voluntary',alt).allowed,false);assert.match(canCommit(f,1,'voluntary',alt).reason!,/bloqueados/);assert.equal(canCommit(f,1e9,'mandatory',alt).allowed,true);
 const cheap=[...free].sort((a,b)=>sal(a)-sal(b)).slice(0,5),g=fin(cheap),sg=status(g,alt);
 assert.equal(canCommit(g,sg.available,'voluntary',alt).allowed,true);assert.equal(canCommit(g,sg.available+1,'voluntary',alt).allowed,false);
 // effective cash insufficiency: payments really debited exceed the cash
 const broke=processPayments(fin(top),'2027-03-12').finance,sb=status(broke);
 assert.ok(broke.balance<0&&sb.insufficient);assert.equal(canCommit(broke,1,'voluntary').allowed,false);assert.equal(canCommit(broke,1,'mandatory').allowed,true);
 assert.equal(broke.contracts.length,5);assert.equal(financeProblem(broke,top),null);
 const paid=processPayments(g,'2027-03-12').finance,sp=status(paid);assert.equal(sp.due,0);assert.equal(sp.available,sg.available);
});
test('save: finance persists and is recovered; tampering and missing finance are refused',async()=>{
 const o=org('north'),pick=marketFor(CATALOG,'north').free.slice(3,8),f=processPayments(fin(pick),'2027-01-31').finance;
 const data={...emptyData(),organization:o,market:{catalog:CATALOG.id,selection:[],roster:pick},finance:f,...newProgress(o)};
 const back=decodeSave(encodeSave(data,'t')).data;assert.deepEqual(back.finance,f);
 assert.throws(()=>decodeSave(encodeSave({...data,finance:null},'t')),/financeiro/);
 assert.throws(()=>decodeSave(encodeSave({...data,market:newMarket(),finance:f},'t')),/financeiro/);
 assert.throws(()=>decodeSave(encodeSave({...data,finance:{...f,balance:f.balance+1}},'t')),/financeiro/);
 assert.throws(()=>decodeSave(encodeSave({...data,finance:{...f,ledger:[...f.ledger,f.ledger[1]]}},'t')),/financeiro/);
 assert.throws(()=>decodeSave(encodeSave({...data,finance:{...f,contracts:f.contracts.slice(1)}},'t')),/financeiro/);
 assert.throws(()=>decodeSave(encodeSave({...data,finance:{...f,ledger:f.ledger.map(e=>e.kind==='salary'?{...e,amount:e.amount-1}:e),balance:f.balance-5}},'t')),/financeiro/);
 const idb=new IDBFactory();let db=await openDb('t',idb);
 let rev=await commit(db,data,0,'b');db.close();db=await openDb('t',idb);
 const l=await load(db);assert.equal(l.status,'ok');assert.deepEqual(l.data.finance,f);
 // a payment processed after reopening is not duplicated
 const again=processPayments(l.data.finance!,'2027-01-31');assert.equal(again.paid,0);
 rev=await commit(db,{...data,finance:processPayments(l.data.finance!,'2027-03-12').finance},rev,'b');
 const l2=await load(db);assert.equal(l2.data.finance!.ledger.length,16);assert.equal(l2.data.finance!.balance,ECONOMY.capital-totalCost(l2.data.finance!));
});
test('an old schema 8 career becomes an informed reset',async()=>{
 const db=await openDb('t',new IDBFactory()),t=db.transaction('save','readwrite');
 t.objectStore('save').put({revision:3,text:'{"format":"ttt-save","schema":8,"build":"x","digest":"0","data":{}}'},'active');await new Promise(r=>t.oncomplete=r);
 const l=await load(db);assert.equal(l.status,'reset');assert.match((l as any).reason,/schema 8/);
});
test('AI organizations: same formula, contracts counted from 01/01, no artificial revenue; rosters untouched',()=>{
 for(const c of ['north','south'] as const){
  const m=marketFor(CATALOG,c);let deficit=0;
  assert.equal(Object.keys(m.clubs).length,11);
  for(const [slot,ids] of Object.entries(m.clubs)){
   assert.deepEqual(ids,CATALOG.clubs[slot]);
   const p=projectAi(ids.map(id=>ATHLETES.get(id)!)),mine=project(ids.map(sal),ECONOMY.ai);
   assert.equal(p.cost,mine.cost);assert.equal(p.cost,ids.reduce((n,id)=>n+divRound(sal(id)*74,31),0));
   assert.equal(ECONOMY.capital,40000);if(p.balance<0)deficit++;
   assert.ok(FOUNDERS.some(f=>f.slot===slot));
  }
  assert.ok(deficit>0);// deficit is allowed and reported, not corrected
 }
});
test('the 85 athletes keep their elite members linked to AI organizations (no redistribution)',()=>{
 const linked=new Set(Object.values(CATALOG.clubs).flat());
 const elite=CATALOG.athletes.filter(a=>salaryOf(a)>=4500).map(a=>a.id);
 assert.equal(elite.length,8);assert.ok(elite.filter(id=>linked.has(id)).length>=5);
});
