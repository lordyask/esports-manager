// Run against either checkout; all data and the IDB factory are synthetic.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]??'.');
const require=createRequire(resolve(root,'package.json'));
globalThis.indexedDB=new (require('fake-indexeddb').IDBFactory)();
const moduleAt=p=>import(pathToFileURL(resolve(root,p)));
const game=await moduleAt('lib/game.ts'),career=await moduleAt('lib/career.ts'),io=await moduleAt('lib/storage.ts');
const {clubPlan}=await moduleAt('lib/club-policy.ts');
const {profiles,plans}=await moduleAt('test/fixtures.ts');
const {simulateRound}=await moduleAt('src/simulation.ts');
const {historyJSON,readHistory}=await moduleAt('lib/history.ts');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
for(const team of ['A','B'])for(const seed of [17,73]){
 const orders=structuredClone(plans);
 orders[team]={attack:'feint',site:'B',defense:'reading'};
 const result=simulateRound(profiles(),{map:'doca-v2',attacking:team,seed,plans:orders});
 console.log('T03',team,seed,'result/events/RNG',hash(result),hash(result.events),hash(result.rng));
}
const draft=game.suggestAssignments({...game.defaultDraft(),selected:['J12','J09','J02','J05','J24']});
let w=career.startCircuitCareer({...game.freshWorkspace(),draft},'p00-synthetic',7331);
w=career.startCareerMatch(career.advanceCareer(career.trainCareer(w,{kind:'attribute',attribute:0}),'event'));
// Audit timestamp only; career creation records wall time.
w.session.metadata.startedAt='2026-01-01T00:00:00.000Z';
let revision=0;
while(w.session.state.phase==='buy'){
 const s=w.session;
 const command={id:'p00-round-'+s.state.rounds,revision:s.state.rounds,buys:game.automaticBuys(s),plans:{A:w.draft.plan,B:clubPlan(s.metadata.opponentId,s.seed,s.state.rounds)}};
 const next=game.advanceSession(s,command);
 if(!s.state.rounds)assert.deepEqual(game.advanceSession(next,command),next);
 w=career.acceptCareerResult(w,next);
 if(w.session.state.rounds===3){
  revision=await io.commitWorkspace(w,revision);
  const loaded=await io.loadWorkspace();
  assert.deepEqual(loaded.data,w);assert.equal(loaded.revision,revision);
  await assert.rejects(io.commitWorkspace(w,0));
  w=loaded.data;
  console.log('T05',revision,hash(w.session.state),hash(w.session.records));
 }
}
revision=await io.commitWorkspace(w,revision);
const save=game.encodeSave(w);
assert.deepEqual(game.prepareImport(save).data,w);
assert.deepEqual(readHistory(historyJSON(w.history)),w.history);
for(const bad of ['{',JSON.stringify({...JSON.parse(save),schema:999})])assert.throws(()=>game.prepareImport(bad));
assert.deepEqual((await io.loadWorkspace()).data,w);
console.log('T04/T07',w.session.state.rounds,revision,'calendar/finance/development/history/workspace',hash(w.career),hash(w.career.circuit.finance),hash(w.development),hash(w.history),hash(w));
