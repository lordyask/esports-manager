import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {professionalScore} from '../src/combat.ts';
import {ATTRIBUTES,ovr} from '../lib/b3/athletes.ts';
import {leadership} from '../src/motor-r2.ts';
import {ATTRIBUTE_INFO,DUEL_WEIGHTS,ENTRY_WEIGHTS,LEADERSHIP_WEIGHTS,RETAKE_WEIGHTS} from '../lib/b3/attribute-info.ts';
import {CATALOG} from '../lib/b3/catalog.ts';
import {duelIndex,growthOf,leadershipIndex,scout} from '../lib/b3/scout.ts';

const sum=(w:readonly number[])=>w.reduce((a,b)=>a+b,0);
const NEUTRAL={agent:50,map:50,morale:50,fatigue:0};
test('detail texts are locked to the engine: duel weights match professionalScore',()=>{
 assert.equal(sum(DUEL_WEIGHTS),100);assert.equal(sum(ENTRY_WEIGHTS),100);assert.equal(sum(RETAKE_WEIGHTS),100);assert.equal(sum(LEADERSHIP_WEIGHTS),100);
 const base=[50,50,50,50,50,50,50,50],b=professionalScore(base as any,NEUTRAL);
 DUEL_WEIGHTS.forEach((w,i)=>{const a=[...base];a[i]=60;assert.ok(Math.abs(professionalScore(a as any,NEUTRAL)-b-w/10)<1e-9,`attribute ${ATTRIBUTES[i]}`);});
 for(const a of CATALOG.athletes)assert.ok(Math.abs(duelIndex(a.attrs)-professionalScore(a.attrs as any,NEUTRAL))<1e-9);
});
test('the other documented uses still exist in the engine source (update attribute-info.ts if this fails)',()=>{
 const sim=fs.readFileSync(new URL('../src/simulation.ts',import.meta.url),'utf8'),car=fs.readFileSync(new URL('../src/career.ts',import.meta.url),'utf8');
 assert.ok(sim.includes('entry:this.#collectiveScore(u,['+ENTRY_WEIGHTS.join(',')+'])'));
 assert.ok(sim.includes('retake:this.#collectiveScore(u,['+RETAKE_WEIGHTS.join(',')+'])'));
 assert.ok(sim.includes('b.attrs[3]*.35+b.attrs[5]*.30+b.attrs[6]*.20+b.attrs[7]*.15'));
 for(const use of ['(u.attrs[7]-50)*R2.composure','(u.attrs[5]-50)*R2.communication','(u.attrs[6]-50)*R2.discipline','(u.attrs[4]-50)*R2.utility'])assert.ok(sim.includes(use),use);
 assert.deepEqual([3,5,6,7].map(i=>Math.round(leadership(Array.from({length:8},(_,k)=>k===i?100:0)))),[3,5,6,7].map(i=>LEADERSHIP_WEIGHTS[i]));
 assert.ok(sim.includes('300+(100-u.attrs[6])*3+(100-u.attrs[5])*2'));
 assert.ok(car.includes('won?4:-(4-.02*emotional)'));
});
test('attribute info: eight attributes, full names, importance derived from the duel weight',()=>{
 assert.equal(ATTRIBUTE_INFO.length,8);
 ATTRIBUTE_INFO.forEach((i,k)=>{assert.equal(i.name,ATTRIBUTES[k]);assert.ok(i.meaning.length>10);});
 assert.deepEqual(ATTRIBUTE_INFO.map(i=>i.importance),['Alta','Média','Alta','Média','Situacional','Situacional','Situacional','Situacional']);
 assert.ok(ATTRIBUTE_INFO.slice(4).every(i=>i.uses.length>0));
});
test('athlete preview: generated from data only, covers strengths, weaknesses, growth and duel',()=>{
 for(const a of CATALOG.athletes){
  const s=scout(a);assert.equal(s.strengths.length,2);assert.equal(s.weaknesses.length,2);
  assert.ok(s.strengths[0].value>=s.strengths[1].value&&s.weaknesses[0].value<=s.weaknesses[1].value);
  assert.ok(s.text.includes(ATTRIBUTES[s.strengths[0].index])&&s.text.includes(`potencial ${a.potential}`)||s.text.includes(`${a.potential}`));
  assert.equal(/responsabilidade de IGL/.test(s.text),a.igl);assert.ok(Math.abs(s.leadership-leadershipIndex(a.attrs))<1e-9);assert.equal(s.ovr,ovr(a));
 }
 const t=(o:number,p:number)=>growthOf({attrs:Array(8).fill(o),potential:p});
 assert.equal(t(48,90),'long');assert.equal(t(60,85),'long');assert.equal(t(60,84),'balanced');assert.equal(t(60,70),'balanced');assert.equal(t(62,65),'ready');assert.equal(t(60,69),'ready');
 assert.equal(JSON.stringify(scout(CATALOG.athletes[0])),JSON.stringify(scout(CATALOG.athletes[0])));
});
