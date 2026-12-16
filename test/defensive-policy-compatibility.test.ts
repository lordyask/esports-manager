import 'fake-indexeddb/auto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freshWorkspace,defaultDraft,suggestAssignments,advanceSession,automaticBuys,createSession,encodeSave,decodeSave,normalizedWorkspace} from '../lib/game.ts';
import type {Session,Workspace} from '../lib/game.ts';
import {startCircuitCareer,trainCareer,advanceCareer,startCareerMatch,acceptCareerResult} from '../lib/career.ts';
import {createNpcSession,npcCommand,acceptNpcResult} from '../lib/circuit.ts';
import {pendingNpc} from '../lib/circuit-state.ts';
import {clubPlan} from '../lib/club-policy.ts';
import {historyJSON,readHistory} from '../lib/history.ts';
import {BETA_2_1_1_MECHANICS,BETA_2_1_MECHANICS,MECHANICS,PREVIOUS_MECHANICS,mechanicsMatch,tacticalPolicyFor} from '../src/content.ts';
import {sha256} from '../src/hash.ts';
import {attackingTeam} from '../src/map.ts';
import {simulateRound} from '../src/simulation.ts';

function oldSession(s:Session){s.mechanics=structuredClone(PREVIOUS_MECHANICS);return s;}
function step(w:Workspace){
 const s=w.session!;
 const plans={A:w.draft.plan,B:clubPlan(s.metadata!.opponentId!,s.seed,s.state.rounds)};
 return acceptCareerResult(w,advanceSession(s,{id:`r${s.state.rounds}`,revision:s.state.rounds,buys:automaticBuys(s),plans}));
}
function completeOwn(w:Workspace){while(w.session!.state.phase==='buy')w=step(w);return w;}
async function installRawSave(raw:string){
 await new Promise<void>((resolve,reject)=>{const t=db.transaction('workspace','readwrite');t.objectStore('workspace').put({revision:1,text:raw},'active');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});db.close();
}

test('both exact 0.6.1 policy revisions are recognized without accepting other mechanics',()=>{
 assert.equal(PREVIOUS_MECHANICS.contentHash,'60821438f979c30d04fe17daf414ddd15ae01e1e74efafc2ef392f407c91a4e9');
 assert.equal(tacticalPolicyFor(PREVIOUS_MECHANICS),'doca-v2-tactical-r4');assert.equal(tacticalPolicyFor(BETA_2_1_MECHANICS),'doca-v2-tactical-r5');
 assert.notEqual(MECHANICS.contentHash,PREVIOUS_MECHANICS.contentHash);
 assert.equal(mechanicsMatch({...PREVIOUS_MECHANICS,contentHash:'different'}),false);
 assert.throws(()=>tacticalPolicyFor({...MECHANICS,contentHash:'different'}),/incompatível/);
});

test('the published Beta 2.1 save replays round two exactly; new user and NPC sessions use r7',()=>{
 // Golden SHA-256 of the complete next session calculated independently by 851a11e.
 assert.equal(BETA_2_1_MECHANICS.contentHash,'c77ea0aa2221851fd120fa4d4fc6d6f3498317140d31d616d938762a90d354de');
 const draft=suggestAssignments({...defaultDraft(),selected:['J12','J09','J02','J05','J24'],seed:73});
 const original=createSession(draft,'b1-beta21-replay');
 assert.equal(tacticalPolicyFor(original.mechanics),'doca-v2-tactical-r7');
 const career=startCircuitCareer({...freshWorkspace(),draft},'new-circuit-b1',73).career!;
 const npc=createNpcSession(career.circuit!.matches.find(m=>m.a!=='user')!);
 assert.deepEqual(npc.mechanics,original.mechanics);
 original.state.overtimePairLimit=3; // Recorded in the published Beta 2.1 save.
 original.mechanics=structuredClone(BETA_2_1_MECHANICS);
 const command=(s:Session)=>({id:'round-'+s.state.rounds,revision:s.state.rounds,buys:automaticBuys(s),plans:{A:draft.plan,B:draft.plan}});
 const session=advanceSession(original,command(original));
 const w=freshWorkspace();
 w.draft=draft;
 w.session=session;
 w.development!.used=true;
 w.development!.matchId=session.id;
 const envelope=JSON.parse(encodeSave(w));
 envelope.mechanics=BETA_2_1_MECHANICS;
 const loaded=decodeSave(JSON.stringify(envelope)).session!;
 const next=advanceSession(loaded,command(loaded));
 assert.deepEqual(next.mechanics,BETA_2_1_MECHANICS);
 assert.equal(sha256(JSON.stringify(next)),'8e7f2f08ed365ec33ae18e51d30225ac636a08b506b80f7cf9522a898f6a054e');
});

test('a saved r6 match with preserve replays the published next round',()=>{
 // Complete session digest from f6e3f96, with preserve selected for both teams.
 assert.equal(BETA_2_1_1_MECHANICS.contentHash,'99fc3b08b1dbec3ada3bb072284727f7dc4511cc717ff5e3708ac797c63cb1a1');
 const draft=suggestAssignments({...defaultDraft(),selected:['J12','J09','J02','J05','J24'],seed:73});
 draft.plan={...draft.plan,attack:'control',attackInstruction:'preserve'};
 const session=createSession(draft,'b4-r6-replay');
 session.state.overtimePairLimit=3; // Recorded in the published Beta 2.1.1 save.
 session.mechanics=structuredClone(BETA_2_1_1_MECHANICS);
 const command=(s:Session)=>({id:'round-'+s.state.rounds,revision:s.state.rounds,buys:automaticBuys(s),plans:{A:draft.plan,B:draft.plan}});
 const w=freshWorkspace();
 w.draft=draft;
 w.session=advanceSession(session,command(session));
 w.development!.used=true;
 w.development!.matchId=session.id;
 const envelope=JSON.parse(encodeSave(w));
 envelope.mechanics=BETA_2_1_1_MECHANICS;
 const loaded=decodeSave(JSON.stringify(envelope)).session!;
 assert.equal(sha256(JSON.stringify(advanceSession(loaded,command(loaded)))),'4d6a0ddb816fef310d128a8dad5225c38598a002fc1fc66410188a97c8128bda');
});
