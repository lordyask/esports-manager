import {test} from 'node:test';
import assert from 'node:assert/strict';
import {prepareImport,decodeSave,encodeSave,advanceSession,freshWorkspace,defaultDraft,suggestAssignments,createSession,previewRound} from '../lib/game.ts';
import {roundsCSV} from '../lib/history.ts';
const ids=['J12','J09','J02','J05','J24'];
test('new saves use the Doca V2 revision and reject obsolete active maps',()=>{
 const w=freshWorkspace();assert.equal(w.draft.map,'doca-v2');assert.deepEqual(decodeSave(encodeSave(w)),w);
 assert.throws(()=>decodeSave(encodeSave({...w,draft:{...w.draft,map:'doca'}})),/Configuração salva inválida/);
});
test('round receipt preserves actual retained and partially bought equipment for both teams',()=>{
 const draft=suggestAssignments({...defaultDraft(),selected:ids}),session=createSession(draft,'equipment-snapshot');
 const [retained,poor]=session.state.teams.A;retained.weapon='main';retained.shield=17;retained.credits=0;poor.credits=0;
 const buys=Object.fromEntries(session.state.teams.A.map((p,i)=>[p.id,i===1?'full' as const:'eco' as const]));
 const preview=previewRound(session,buys),next=advanceSession(session,{id:'equipment-r0',revision:0,buys,plans:{A:draft.plan,B:draft.plan}});
 for(const team of ['A','B'] as const)for(const item of next.records[0].equipment[team]){
  const account=preview.state.teams[team].find(p=>p.id===item.id)!,profile=session.profiles.find(p=>p.id===item.id)!;
  assert.equal(item.weapon,account.weapon);assert.equal(item.shield,account.shield);assert.deepEqual(item.charges,account.charges);assert.deepEqual(item.attrs,profile.attrs);
 }
 assert.equal(next.records[0].equipment.A.find(p=>p.id===retained.id)!.weapon,'main');
 assert.equal(next.records[0].equipment.A.find(p=>p.id===poor.id)!.weapon,'basic');
 const w={...freshWorkspace(),draft,session:next,development:{...freshWorkspace().development!,used:true,matchId:next.id}};
 assert.deepEqual(decodeSave(encodeSave(w)).session!.records[0].equipment,next.records[0].equipment);
 assert.ok(roundsCSV([next]).includes('equipamento_efetivo_time'));const invalid=structuredClone(w);invalid.session!.records[0].equipment.A[0].shield=999;
 assert.throws(()=>decodeSave(encodeSave(invalid)),/Equipamento inicial inválido/);
});
