import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {COUNTRIES,countriesOf,countryById,flag} from '../lib/b3/countries.ts';
import {FOUNDERS,confirmOrganization,emptyDraft,nameProblem,tagProblem,cleanTag,validOrganization,stepProblem} from '../lib/b3/organization.ts';
import type {Draft} from '../lib/b3/organization.ts';
import {decodeSave,emptyData,encodeSave,newMarket} from '../lib/b3/save.ts';
import {commit,load,openDb,reset} from '../lib/b3/store.ts';

const FOUNDER_COUNTRY:Record<string,string>={'N-T3-01':'us','N-T3-02':'us','N-T3-03':'ca','N-T3-04':'mx','N-T3-05':'mx','N-T3-06':'pa','S-T3-01':'br','S-T3-02':'ar','S-T3-03':'co','S-T3-04':'uy','S-T3-05':'ec','S-T3-06':'py'};
const good=():Draft=>({...emptyDraft(),step:'review',conference:'south',country:'br',name:'Black Lynx',tag:'blx'});

test('22 countries, 12 north and 10 south, unique ids, each in exactly one conference',()=>{
 assert.equal(COUNTRIES.length,22);assert.equal(countriesOf('north').length,12);assert.equal(countriesOf('south').length,10);assert.equal(flag('BR'),'🇧🇷');
 for(const f of FOUNDERS){const c=countryById(FOUNDER_COUNTRY[f.slot]);assert.equal(c?.conference,f.conference,f.slot);}
 assert.equal(new Set(COUNTRIES.map(c=>c.id)).size,22);assert.equal(new Set(COUNTRIES.map(c=>c.name)).size,22);
 for(const f of FOUNDERS)assert.ok(COUNTRIES.length>0&&f.tag.length===3);
});
test('name rules: 3-40 chars, case/accent-insensitive clash with AI organizations',()=>{
 assert.match(nameProblem('')!,/Informe/);assert.match(nameProblem('ab')!,/pelo menos 3/);assert.match(nameProblem('x'.repeat(41))!,/no máximo 40/);
 assert.equal(nameProblem('x'.repeat(40)),null);assert.equal(nameProblem('Black Lynx'),null);
 for(const n of ['nightfall','Dead  Signal','VALENCE','white ridge'])assert.match(nameProblem(n)!,/já pertence/);
 assert.match(nameProblem('Equinóx'.replace('ó','o'))!,/já pertence/);
 assert.match(nameProblem('ab\u0007c')!,/inválidos/);assert.match(nameProblem('---')!,/letras ou números/);
});
test('tag rules: 2-5 uppercase alphanumerics, clash with AI tags regardless of case',()=>{
 assert.match(tagProblem('')!,/Informe/);assert.match(tagProblem('a')!,/pelo menos 2/);assert.match(tagProblem('abcdef')!,/no máximo 5/);
 assert.match(tagProblem('a b')!,/somente letras/);assert.match(tagProblem('ab!')!,/somente letras/);
 for(const t of ['ntf','Dsg','VLC'])assert.match(tagProblem(t)!,/já pertence/);
 assert.equal(tagProblem('blx'),null);assert.equal(tagProblem('B1'),null);assert.equal(cleanTag('b-l x1!é'),'BLX1E');
});
test('country must belong to the chosen conference',()=>{
 assert.equal(stepProblem({...good(),country:'us'},'conference'),'O país escolhido não pertence a esta conferência.');
 assert.equal(stepProblem({...good(),country:null},'conference'),'Escolha o país da organização.');
});
test('confirm builds a Tier 3 organization replacing the NIGHTFALL slot of the conference',()=>{
 const o=confirmOrganization(good());
 assert.deepEqual({tier:o.tier,replaces:o.replaces,tag:o.tag,name:o.name},{tier:3,replaces:'S-T3-01',tag:'BLX',name:'Black Lynx'});
 assert.equal(confirmOrganization({...good(),conference:'north',country:'us'}).replaces,'N-T3-02');
 assert.ok(validOrganization(o));assert.ok(!validOrganization({...o,tag:'NTF'}));
 assert.throws(()=>confirmOrganization({...good(),name:'NIGHTFALL'}),/já pertence/);
 assert.deepEqual(Object.keys(o).sort(),['conference','country','emblem','name','replaces','tag','tier']);// no invented economy or roster
});
test('save digest, schema and tampering',()=>{
 const text=encodeSave({draft:good(),organization:null,market:null,finance:null},'t');
 assert.equal(decodeSave(text).data.draft?.name,'Black Lynx');
 assert.throws(()=>decodeSave(text.replace('Black Lynx','Black Lynz')),/modificado/);
 assert.throws(()=>decodeSave(text.replace('"schema":9','"schema":6')),/anterior/);
 assert.throws(()=>decodeSave('{'),/ilegível/);
});
test('persistence: draft survives reopen, confirm is atomic, stale revision refused',async()=>{
 const idb=new IDBFactory();let db=await openDb('t',idb);
 let l=await load(db);assert.equal(l.status,'empty');
 let rev=await commit(db,{draft:good(),organization:null,market:null,finance:null},0,'b');db.close();
 db=await openDb('t',idb);l=await load(db);assert.equal(l.status,'ok');assert.equal(l.data.draft?.tag,'blx');assert.equal(l.revision,rev);
 await assert.rejects(commit(db,emptyData(),0,'b'),/Outra aba/);
 rev=await commit(db,{draft:null,organization:confirmOrganization(good()),market:newMarket(),finance:null},rev,'b');
 l=await load(db);assert.equal(l.data.draft,null);assert.equal(l.data.organization?.name,'Black Lynx');
 await reset(db);assert.equal((await load(db)).status,'empty');
});
test('old or corrupt save is parked and replaced by an informed reset',async()=>{
 const idb=new IDBFactory(),db=await openDb('t',idb);
 const t=db.transaction('save','readwrite');t.objectStore('save').put({revision:5,text:'{"format":"esports-manager-beta","schema":6}'},'active');
 await new Promise(r=>t.oncomplete=r);
 const l=await load(db);assert.equal(l.status,'reset');assert.match((l as any).reason,/Formato/);
 assert.equal((await load(db)).status,'empty');
 const t2=db.transaction('save','readonly'),r=t2.objectStore('save').get('rejected');
 await new Promise(x=>t2.oncomplete=x);assert.ok(r.result.text.includes('esports-manager-beta'));
});
