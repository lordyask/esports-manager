import test from 'node:test';
import assert from 'node:assert/strict';
import {AGENTS} from '../src/abilities.ts';
import {DOCA_V2_AREAS} from '../src/doca-v2.ts';
import {planPreview,defensePlacements} from '../lib/plan-preview.ts';
import type {TeamPlan} from '../src/tactical-types.ts';

const team=[6,1,7,3,4].map(n=>({id:'A:'+n,name:'Titular '+n,agent:AGENTS[n]}));
const initial:TeamPlan={attack:'feint',site:'B',defense:'balanced'};
test('A finta inverte a pressão e conserva o destino final para ambos os pontos',()=>{
 for(const site of ['A','B'] as const){
  const phases=planPreview({...initial,site},'attack',team);
  assert.deepEqual(phases.map(p=>p.groups[0].area),[site==='A'?'B':'A',site]);
  assert.match(phases[1].detail,/18 s de ação.*atacante vivo/);
  assert.deepEqual(phases[0].groups[0].players,team);
 }
});
test('A divisão usa posições relativas entre os cinco agentes, independente da ordem visual',()=>{
 for(const site of ['A','B'] as const){
  const [approach]=planPreview({...initial,site,attack:'split'},'attack',team);
  assert.deepEqual(approach.groups.map(g=>g.area),site==='A'?['link_a','corridor_a']:['link_b','corridor_b']);
  assert.deepEqual(approach.groups.map(g=>g.players.map(p=>p.id)),[['A:1','A:4','A:7'],['A:3','A:6']]);
 }
});
test('A prévia usa os destinos e atribuições do plano sem modificar os dados',()=>{
 for(const [defense,counts] of Object.entries({balanced:[2,2,1,0],reading:[2,2,1,0],retake:[1,1,0,3],aggressive:[1,1,3,0]})){
  const plan={...initial,defense:defense as TeamPlan['defense']};
  const phases=planPreview(plan,'defense',team);
  assert.deepEqual(phases[0].groups.map(g=>g.players.length),counts);
  assert.ok(phases.slice(1).every(p=>p.groups.length===0));
 }
 const overrides=Object.fromEntries(team.map(p=>[p.id,'B' as const]));
 const plan={...initial,defenseAssignments:overrides};
 const before=structuredClone({plan,team});
 assert.deepEqual(planPreview(plan,'defense',team)[0].groups.map(g=>g.players.length),[0,5,0,0]);
 assert.deepEqual(defensePlacements(plan,team),overrides);
 assert.deepEqual({plan,team},before);
 for(const attack of ['control','fast','feint','split'] as const){
  const phases=planPreview({...initial,attack},'attack',team);
  assert.ok(phases.every(p=>p.groups.every(g=>g.area in DOCA_V2_AREAS)));
  assert.equal(phases.at(-1)?.groups[0].area,'B');
  if(attack==='control')assert.equal(phases[0].groups[0].area,'mid');
 }
});
