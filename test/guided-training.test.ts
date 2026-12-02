import test from 'node:test';
import assert from 'node:assert/strict';
import {freshWorkspace,defaultDraft,suggestAssignments,encodeSave,decodeSave,advanceSession} from '../lib/game.ts';
import {startCircuitCareer,advanceCareer,startCareerMatch} from '../lib/career.ts';
import {paths} from '../lib/first-access.ts';
import {startGuide,playGuideRound,nextGuideRound} from '../lib/guided-training.ts';

test('sair após Forte no quinto round preserva toda a carreira e a estreia',()=>{
 const draft=suggestAssignments({...defaultDraft(),selected:paths.economy.ids});
 const original=startCircuitCareer({...freshWorkspace(),draft},'official-isolation',7331);
 const skipped=structuredClone(original),played=structuredClone(original);
 let guide=startGuide();
 for(let n=1;n<=5;n++){
  guide=playGuideRound(guide,guide.plan,n===5?'full':'eco');
  if(n<5)guide=nextGuideRound(guide);
 }
 const reloaded=decodeSave(encodeSave(played));
 assert.deepEqual(reloaded,skipped);
 const first=(w:typeof skipped)=>{
  const ready=startCareerMatch(advanceCareer(w,'event'));
  return advanceSession(ready.session!,{id:'official-opening',revision:0,buys:'semi',plans:{A:w.draft.plan,B:w.draft.plan}}).records[0];
 };
 const a=first(skipped),b=first(reloaded);
 assert.equal(b.seed,a.seed);
 assert.deepEqual(b,a);
 console.log('Estreia pareada',a.seed,a.result.winner,a.result.events.length,'eventos');
});

import {previewRound} from '../lib/game.ts';
import {attackingTeam} from '../src/map.ts';
import {feintFeedback} from '../lib/guided-training.ts';

test('dois blocos de três, reserva didática após ambos os resultados e conclusão pelo sexto',()=>{
 let guide=startGuide();
 for(let round=1;round<=3;round++){
  assert.equal(guide.round,round);
  assert.equal(attackingTeam(guide.session.state),'A');
  guide=nextGuideRound(playGuideRound(guide,guide.plan,'eco'));
 }
 const outcomes=new Set<string>();
 for(const seed of [1,2]){
  const defense=structuredClone(guide);
  defense.session.seed=seed;
  assert.equal(defense.round,4);assert.equal(attackingTeam(defense.session.state),'B');
  // Controlled defensive setup exercises both real settlements without changing the circuit.
  const defenseAssignments=Object.fromEntries(defense.session.state.teams.A.map(p=>[p.id,'A' as const]));
  const fourth=playGuideRound(defense,{...defense.plan,defenseAssignments},'eco');
  const winner=fourth.session.records[0].result.winner;
  if(outcomes.has(winner))continue;
  outcomes.add(winner);
  for(const buy of ['semi','full'] as const){
   const fifth=nextGuideRound(fourth);
   assert.equal(fifth.round,5);assert.equal(attackingTeam(fifth.session.state),'B');
   const quote=previewRound(fifth.session,buy);
   assert.deepEqual(quote.warnings.A,[]);
   const played=playGuideRound(fifth,fifth.plan,buy);
   assert.deepEqual(played.session.records[1].purchases.A,quote.purchases.A);
   const sixth=nextGuideRound(played);
   assert.equal(sixth.round,6);assert.equal(attackingTeam(sixth.session.state),'B');
   const end=playGuideRound(sixth,{...sixth.plan,defense:'retake'},'full');
   assert.ok(end.played);assert.throws(()=>nextGuideRound(end));
   console.log('Round 4',winner,'round 5',buy,'gasto',quote.purchases.A.reduce((s,p)=>s+p.cost,0));
  }
 }
 assert.equal(outcomes.size,2);
});
test('a finta relata apenas pressão e liberação da equipe do treinador',()=>{
 const ev=(kind:string)=>({kind,at:24000,team:'A' as const});
 assert.match(feintFeedback([ev('feint_pressure'),ev('strategy_shift')]),/recebeu a ordem/);
 assert.match(feintFeedback([ev('feint_pressure')]),/Pressão registrada.*não foi liberada/);
 assert.match(feintFeedback([{...ev('strategy_shift'),team:'B'}]),/^Sem pressão/);
});
