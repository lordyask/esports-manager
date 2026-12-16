import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshWorkspace,defaultDraft,suggestAssignments,encodeSave,decodeSave,prepareImport,createSession,advanceSession,automaticBuys} from '../lib/game.ts';
import {startCircuitCareer,advanceCareer,trainCareer,startCareerMatch} from '../lib/career.ts';
import {growthFor} from '../lib/development.ts';
import {MECHANICS} from '../src/content.ts';
import {PLAYERS} from '../lib/game.ts';
import {sha256} from '../src/hash.ts';
const ids=['J12','J09','J02','J05','J24'];
const base=()=>({...freshWorkspace(),draft:suggestAssignments({...defaultDraft(),org:'Equipe teste',tag:'TST',color:'#123abc',crest:2,selected:ids})});
test('mechanics mismatch rejected at envelope and session even with a recomputed payload digest',()=>{
 const w=base();w.session=createSession(w.draft,'version');w.development!.used=true;w.development!.matchId='version';const a=JSON.parse(encodeSave(w));a.mechanics.contentHash='changed';assert.throws(()=>decodeSave(JSON.stringify(a)),/incompatível/);
 const b=JSON.parse(encodeSave(w));b.data.session.mechanics.contentHash='changed';b.digest=sha256(JSON.stringify(b.data));assert.throws(()=>decodeSave(JSON.stringify(b)),/versão|incompatível|mecânica/i);assert.equal(MECHANICS.engine,'0.6.1');assert.equal(PLAYERS.find(p=>p.id==='J11')!.name,'Prisma');assert.equal(PLAYERS.find(p=>p.id==='J11')!.main,'Farol');
});