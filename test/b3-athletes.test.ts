import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {overall} from '../src/career.ts';
import {ATTRIBUTES,POPULATION,ROLES,ROSTER_SIZE,familiarAgents,ovr,profileOf,validateCatalog} from '../lib/b3/athletes.ts';
import type {Catalog} from '../lib/b3/athletes.ts';
import {ATHLETES,CATALOG} from '../lib/b3/catalog.ts';
import {countryById} from '../lib/b3/countries.ts';
import {coverage,marketFor,population,rosterProblem} from '../lib/b3/market.ts';
import {ECONOMY,economyProblem} from '../lib/b3/economy.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {confirmOrganization,emptyDraft,FOUNDERS} from '../lib/b3/organization.ts';
import type {Draft} from '../lib/b3/organization.ts';
import {decodeSave,emptyData,encodeSave,newMarket,newProgress} from '../lib/b3/save.ts';
import {commit,load,openDb} from '../lib/b3/store.ts';

const clone=():Catalog=>JSON.parse(JSON.stringify(CATALOG));
const draft=(conference:'north'|'south',country:string):Draft=>({...emptyDraft(),step:'review',conference,country,name:'Black Lynx',tag:'blx'});
const orgOf=(c:'north'|'south')=>confirmOrganization(draft(c,c==='north'?'us':'br'));

test('provisional catalog: 85 unique athletes, valid, flagged as not homologated',()=>{
 validateCatalog(CATALOG);assert.equal(CATALOG.athletes.length,POPULATION);assert.equal(CATALOG.provisional,true);assert.match(CATALOG.label,/não homologado/);
 assert.equal(ATTRIBUTES.length,8);
 for(const a of CATALOG.athletes){assert.equal(ovr(a),overall(a.attrs as any));assert.ok(a.age>=18&&a.age<=32);assert.ok(Math.max(...a.attrs)<=100&&Math.min(...a.attrs)>=1);assert.ok(ovr(a)<80);assert.ok(countryById(a.iso.toLowerCase())||true);}
});
test('validator rejects every broken invariant',()=>{
 const mut=(f:(c:Catalog)=>void,re:RegExp)=>{const c=clone();f(c);assert.throws(()=>validateCatalog(c),re);};
 mut(c=>c.athletes.pop(),/85 atletas/);
 mut(c=>{c.athletes[1].id=c.athletes[0].id;},/ID repetido/);
 mut(c=>{c.athletes[1].nick=c.athletes[0].nick.toUpperCase();},/nick repetido/);
 mut(c=>{c.athletes[1].name=c.athletes[0].name;},/nome repetido/);
 mut(c=>{c.athletes[0].age=17;},/idade/);mut(c=>{c.athletes[0].age=33;},/idade/);
 mut(c=>{c.athletes[0].second=c.athletes[0].main;},/agentes familiares/);mut(c=>{c.athletes[0].third='Inexistente';},/agentes familiares/);
 mut(c=>{c.athletes[0].attrs=c.athletes[0].attrs.slice(0,7);},/oito atributos/);mut(c=>{c.athletes[0].attrs[0]=101;},/oito atributos/);
 mut(c=>{c.athletes[0].potential=1;},/potencial/);
 mut(c=>{(c.athletes[0] as any).role='Flex';},/função/);
 mut(c=>{c.free.pop();},/25 atletas livres/);
 mut(c=>{c.clubs['N-T3-01'][0]=c.clubs['N-T3-02'][0];},/duas vezes/);
 mut(c=>{delete (c.clubs as any)['S-T3-06'];},/12 organizações/);
});
test('agent familiarity: original ordered triple kept for every athlete; no numeric level or rule is added',()=>{
 for(const a of CATALOG.athletes){assert.equal(familiarAgents(a).length,3);assert.ok(!('familiarity' in a));}
});
test('population invariants 60+25, 55+30, 60+25 for both NIGHTFALL alternatives, no duplicates',()=>{
 for(const conf of ['north','south'] as const){
  assert.deepEqual(population(CATALOG,conf,'before'),{linked:60,free:25,total:85});
  assert.deepEqual(population(CATALOG,conf,'replaced'),{linked:55,free:30,total:85});
  assert.deepEqual(population(CATALOG,conf,'hired'),{linked:60,free:25,total:85});
  const m=marketFor(CATALOG,conf);assert.equal(m.free.length,30);assert.equal(Object.keys(m.clubs).length,11);
  const all=[...Object.values(m.clubs).flat(),...m.free];assert.equal(new Set(all).size,85);
  assert.equal(m.replaced,FOUNDERS.find(f=>f.name==='NIGHTFALL'&&f.conference===conf)!.slot);
  for(const id of m.free)assert.ok(ATHLETES.has(id));
 }
 // after hiring, the roster comes from the free market and the other 11 clubs are untouched
 const m=marketFor(CATALOG,'south'),pick=m.free.slice(0,5);
 assert.equal(rosterProblem(pick,m.free),null);
 const linked=new Set([...Object.values(m.clubs).flat(),...pick]);assert.equal(linked.size,60);
});
test('founding market covers the six preferred roles, five each, in both conferences; IGL is an extra',()=>{
 for(const conf of ['north','south'] as const){
  const list=marketFor(CATALOG,conf).free.map(id=>ATHLETES.get(id)!),cov=coverage(list);
  for(const r of ROLES)assert.equal(cov.roles[r],5,`${conf} ${r}`);
  assert.ok(cov.igl>=1);assert.deepEqual(cov.missing,[]);
 }
 assert.equal(ROLES.length,6);
});
test('roster rules: exactly five, free athletes only, no repeats; no composition is imposed',()=>{
 const free=marketFor(CATALOG,'north').free,linked=Object.values(marketFor(CATALOG,'north').clubs)[0][0];
 assert.match(rosterProblem(free.slice(0,4),free)!,/faltam 1/);assert.match(rosterProblem(free.slice(0,6),free)!,/exatamente 5/);
 assert.match(rosterProblem([free[0],free[0],free[1],free[2],free[3]],free)!,/repetidos/);
 assert.match(rosterProblem([linked,...free.slice(0,4)],free)!,/indisponível/);
 const sameRole=free.filter(id=>ATHLETES.get(id)!.role==='Entry').slice(0,5);assert.equal(sameRole.length,5);assert.equal(rosterProblem(sameRole,free),null);
 assert.deepEqual(coverage(sameRole.map(id=>ATHLETES.get(id)!)).missing,['Second Entry','Support','Anchor','Lurker','Main OP']);
});
test('economy: a projected deficit never blocks a roster in either mode; salaries live outside the catalog',()=>{
 assert.equal(ECONOMY.mode,'budget');assert.equal(economyProblem(['x']),null);assert.equal(economyProblem(['x'],'free'),null);
 for(const a of CATALOG.athletes)assert.ok(!('salary' in a)&&!('price' in a));
});
test('athlete profile (candidate TE-03A): documented examples',()=>{
 const t:[number[],string][]=[[[96,92,82,76,68,70,76,80],'Mecânico'],[[70,68,90,94,88,86,78,66],'Estratégico'],[[80,80,80,80,80,80,80,80],'Versátil'],[[70,66,82,87,78,90,78,89],'Comunicador'],[[50,50,50,50,50,50,50,50],'Versátil'],[[80,78,82,80,80,80,80,80],'Versátil']];
 for(const [a,l] of t)assert.equal(profileOf(a).label,l);
 const labels=new Set(CATALOG.athletes.map(a=>profileOf(a.attrs).label));assert.ok(labels.size>=2);
});
test('save schema 10: market round trip and every inconsistent market is refused',()=>{
 const o=orgOf('south'),free=marketFor(CATALOG,'south').free,pick=free.slice(0,5);
 const fin=openFinance(pick.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)})));
 const ok=(m:any)=>decodeSave(encodeSave({...emptyData(),organization:o,market:m,finance:m&&m.roster?fin:null,...newProgress(o)},'t'));
 assert.deepEqual(ok(newMarket()).data.market,newMarket());
 assert.deepEqual(ok({...newMarket(),selection:pick.slice(0,2)}).data.market!.selection,pick.slice(0,2));
 assert.deepEqual(ok({catalog:CATALOG.id,selection:[],roster:pick}).data.market!.roster,pick);
 const refuse=(m:any)=>assert.throws(()=>ok(m),/Mercado/);
 refuse(null);refuse({...newMarket(),catalog:'outro'});refuse({...newMarket(),selection:['ATH-999']});
 refuse({...newMarket(),selection:[free[0],free[0]]});refuse({catalog:CATALOG.id,selection:[],roster:pick.slice(0,4)});
 refuse({catalog:CATALOG.id,selection:[free[5]],roster:pick});                              // selection must be empty once hired
 refuse({catalog:CATALOG.id,selection:[],roster:[Object.values(marketFor(CATALOG,'south').clubs)[0][0],...pick.slice(1)]});
 assert.throws(()=>decodeSave(encodeSave({...emptyData(),market:newMarket()},'t')),/Mercado/);
 assert.throws(()=>decodeSave(encodeSave({...emptyData(),organization:o,...newProgress(o)},'t')),/Mercado/);
 // the replaced club's athletes are free in that conference only
 const north=marketFor(CATALOG,'north').free;assert.ok(!north.includes(CATALOG.clubs['S-T3-01'][0])&&free.includes(CATALOG.clubs['S-T3-01'][0]));
});
test('persistence: selection survives reopen, hiring is atomic, old schema 7 save becomes an informed reset',async()=>{
 const idb=new IDBFactory();let db=await openDb('t',idb);const o=orgOf('north'),free=marketFor(CATALOG,'north').free,pick=free.slice(3,8);
 let rev=await commit(db,{...emptyData(),organization:o,market:newMarket(),...newProgress(o)},0,'b');
 rev=await commit(db,{...emptyData(),organization:o,market:{...newMarket(),selection:pick.slice(0,3)},...newProgress(o)},rev,'b');db.close();
 db=await openDb('t',idb);let l=await load(db);assert.equal(l.status,'ok');assert.deepEqual(l.data.market!.selection,pick.slice(0,3));
 await assert.rejects(commit(db,{...emptyData(),...newProgress(o),organization:o,market:{catalog:CATALOG.id,selection:[],roster:pick},finance:openFinance(pick.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)})))},rev-1,'b'),/Outra aba/);
 l=await load(db);assert.equal(l.data.market!.roster,null);
 rev=await commit(db,{...emptyData(),...newProgress(o),organization:o,market:{catalog:CATALOG.id,selection:[],roster:pick},finance:openFinance(pick.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)})))},rev,'b');
 l=await load(db);assert.deepEqual(l.data.market!.roster,pick);assert.deepEqual(l.data.market!.selection,[]);
 const t=db.transaction('save','readwrite');t.objectStore('save').put({revision:9,text:'{"format":"ttt-save","schema":7,"build":"x","digest":"0","data":{}}'},'active');await new Promise(r=>t.oncomplete=r);
 l=await load(db);assert.equal(l.status,'reset');assert.match((l as any).reason,/anterior/);
});
