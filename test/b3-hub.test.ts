import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {PROFILE_KEY,factsOf,hubPath,mergeEvents,parseProfile,publish,summaryOf} from '../lib/hub.ts';
import {commit,load,openDb,reset} from '../lib/b3/store.ts';
import {emptyData,newMarket,newProgress} from '../lib/b3/save.ts';
import {confirmOrganization,emptyDraft} from '../lib/b3/organization.ts';

const org=()=>confirmOrganization({...emptyDraft(),step:'review',conference:'south',country:'br',name:'Teste Hub',tag:'HUB'});
const career=()=>({...emptyData(),organization:org(),market:newMarket(),...newProgress(org())});
const memory=()=>{const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);},map:m};};
let n=0;
const setup=async()=>{const db=await openDb('hub'+n++,new IDBFactory()),storage=memory();return {db,storage,env:{storage,gameVersion:'t',environment:'lab',key:'k',now:()=>'2027-01-01T00:00:00Z',newId:()=>'career-'+n++}};};

test('the adapter is off without a hub and only accepts same-site paths',()=>{
 assert.equal(hubPath(undefined),null);assert.equal(hubPath('/'),'/');
 for(const bad of ['https://x.dev/','//x.dev','central','/a b'])assert.throws(()=>hubPath(bad));
});
test('the shared profile is validated and never invented',()=>{
 assert.equal(parseProfile(null),null);assert.equal(parseProfile('{'),null);
 assert.equal(parseProfile(JSON.stringify({schemaVersion:1,profileId:'p',nickname:'a'})),null);
 assert.equal(parseProfile(JSON.stringify({schemaVersion:1,profileId:'p',nickname:'  Yask '}))!.nickname,'Yask');
});
test('publishing is repeatable, leaves the save untouched and keeps history across a restart',async()=>{
 const {db,storage,env}=await setup();
 assert.equal((await publish(db,env)).status,'empty');
 await commit(db,career(),0,'t');
 storage.setItem(PROFILE_KEY,JSON.stringify({schemaVersion:1,profileId:'p1',nickname:'Yask'}));
 const before=(await load(db)),a=await publish(db,env),b=await publish(db,env);
 assert.equal(a.status,'ready');assert.equal(a.careerId,b.careerId);assert.deepEqual(a.events,b.events);
 assert.deepEqual(a.events.map(e=>e.type),['CAREER_STARTED']);assert.equal(a.events[0].profileId,'p1');
 assert.deepEqual(await load(db),before);
 await reset(db);
 const empty=await publish(db,env);assert.equal(empty.summary,null);assert.equal(empty.events.length,1);
 await commit(db,career(),0,'t');
 const next=await publish(db,env);assert.notEqual(next.careerId,a.careerId);assert.equal(next.events.length,2);
});
test('an unreadable save is reported as such, not as a first visit',async()=>{
 const {db,env}=await setup(),t=db.transaction('save','readwrite');
 t.objectStore('save').put({revision:1,text:'{'},'active');await new Promise(r=>{t.oncomplete=r;});
 assert.equal((await publish(db,env)).status,'unreadable');
});
test('facts come from official records; journey end reports the economic history',()=>{
 const base=career(),data={...base,clock:{...base.clock!,day:71},finance:{capital:0,balance:5,contracts:[],commercial:{principal:'none',ai:{}},ledger:[{amount:10},{amount:-20},{amount:15}]}} as any;
 const facts=factsOf(data,'c'),end=facts.find(f=>f.type==='JOURNEY_COMPLETED')!;
 assert.equal(end.payload.everNegative,true);assert.equal(end.payload.finalBalance,5);
 assert.equal(facts.filter(f=>f.type==='SERIES_COMPLETED').length,0);
 assert.equal(summaryOf(data)!.journeyCompleted,true);
 const stamp={profileId:null,gameVersion:'t',environment:'lab',timestamp:'x'},once=mergeEvents([],facts,stamp);
 assert.equal(mergeEvents(once,facts,{...stamp,timestamp:'y'}).length,once.length);
});
