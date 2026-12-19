import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG} from '../lib/b3/catalog.ts';
import {marketFor} from '../lib/b3/market.ts';
import {confirmOrganization,emptyDraft} from '../lib/b3/organization.ts';
import {CLASSES,athleteRanking,conferenceTable} from '../lib/b3/competitions.ts';

const org=confirmOrganization({...emptyDraft(),step:'review',conference:'north',country:'us',name:'Black Lynx',tag:'blx'});
const pick=marketFor(CATALOG,'north').free.slice(3,8);
test('conference tables have six organizations; the human club replaces NIGHTFALL only in its own conference',()=>{
 const n=conferenceTable('north',org,pick),s=conferenceTable('south',org,pick);
 assert.equal(n.length,6);assert.equal(s.length,6);
 assert.ok(n.some(r=>r.me)&&!s.some(r=>r.me));
 assert.ok(!n.some(r=>r.name==='NIGHTFALL')&&s.some(r=>r.name==='NIGHTFALL'));
 for(let i=1;i<n.length;i++)assert.ok(n[i-1].ovr>=n[i].ovr);
});
test('athlete ranking covers the 12 clubs (60 athletes), sorted by OVR, with the human roster',()=>{
 const r=athleteRanking(org,pick);assert.equal(r.length,60);assert.equal(r.filter(x=>x.me).length,5);
 assert.equal(new Set(r.map(x=>x.id)).size,60);for(let i=1;i<r.length;i++)assert.ok(r[i-1].ovr>=r[i].ovr);
});
test('Ascensão Nexus: 21 classes with the approved entry NP',()=>{
 assert.equal(CLASSES.length,21);assert.equal(CLASSES[0].np,0);assert.equal(CLASSES[3].name,'Contender I');assert.equal(CLASSES[3].np,1000);assert.equal(CLASSES[20].name,'Apex Legend');assert.equal(CLASSES[20].np,20000);
 for(let i=1;i<CLASSES.length;i++)assert.ok(CLASSES[i].np>CLASSES[i-1].np);
});
