import test from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,athleteById} from '../lib/b3/catalog.ts';
import {pickAgents,simulateMap,toProfiles} from '../lib/b3/engine-adapter.ts';
import {validateStrategy} from '../src/strategies.ts';

const team=(slot:string)=>CATALOG.clubs[slot].map(id=>athleteById(id)!);
const plan=()=>({attack:'control' as const,defense:'balanced' as const,site:'A' as const});

test('every founding club converts to engine profiles with distinct agents and valid roles',()=>{
 for(const slot of Object.keys(CATALOG.clubs)){
  const t=team(slot),agents=pickAgents(t);
  assert.equal(new Set(agents.map(a=>a.agent)).size,5,slot);
  const p=toProfiles(t,'A');assert.equal(p.length,5);
  for(const x of p){assert.equal(x.attrs.length,8);assert.ok(['Entry','Second','Support','Anchor','Lurker','Main OP'].includes(x.role!));}
 }
 assert.doesNotThrow(()=>validateStrategy(plan()));
});
test('proof: the existing engine plays a full map between two catalog clubs, deterministically',()=>{
 const slots=Object.keys(CATALOG.clubs),a=team(slots[0]),b=team(slots[1]);
 const x=simulateMap(a,b,{id:'proof',seed:9,plan}),y=simulateMap(a,b,{id:'proof',seed:9,plan});
 assert.equal(x.session.state.phase,'finished');
 assert.ok(Math.max(x.scoreA,x.scoreB)>=13&&x.scoreA!==x.scoreB);
 assert.equal(x.rounds,x.scoreA+x.scoreB);
 assert.deepEqual([x.scoreA,x.scoreB,x.winner],[y.scoreA,y.scoreB,y.winner]);
 const z=simulateMap(a,b,{id:'proof',seed:10,plan});assert.ok(z.rounds>0);
});
