import test from 'node:test';
import assert from 'node:assert/strict';
import {MODES,planProblem} from '../lib/b3/training.ts';
test('seis modos de treinamento',()=>assert.equal(MODES.length,6));
test('modos que dependem de partidas não registram plano',()=>{for(const m of ['ranked','scrim','amistoso'] as const)assert.match(planProblem({mode:m,athletes:['a']})!,/partidas/);});
test('atributos exige foco e atletas',()=>{
 assert.ok(planProblem({mode:'atributos',athletes:[]}));
 assert.ok(planProblem({mode:'atributos',athletes:['a']}));
 assert.ok(planProblem({mode:'atributos',athletes:['a'],target:'Inexistente'}));
 assert.equal(planProblem({mode:'atributos',athletes:['a','b'],target:'Mira'}),null);
});
test('agentes exige um atleta e um agente',()=>{
 assert.ok(planProblem({mode:'agentes',athletes:['a','b'],target:'Jett'}));
 assert.ok(planProblem({mode:'agentes',athletes:['a']}));
 assert.equal(planProblem({mode:'agentes',athletes:['a'],target:'Jett'}),null);
});
test('descanso exige nível; atleta repetido é rejeitado',()=>{
 assert.equal(planProblem({mode:'descanso',athletes:['a'],target:'Leve'}),null);
 assert.ok(planProblem({mode:'descanso',athletes:['a'],target:'x'}));
 assert.ok(planProblem({mode:'descanso',athletes:['a','a'],target:'Leve'}));
});
