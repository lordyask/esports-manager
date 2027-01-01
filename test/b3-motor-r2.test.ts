import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateRound} from '../src/simulation.ts';
import {ABILITIES,AGENTS} from '../src/abilities.ts';
import type {Agent} from '../src/abilities.ts';
import {BALANCE_DBO04B,BALANCE_R2} from '../src/tactical-types.ts';
import type {Balance,Profile,TacticalRole,TeamPlan} from '../src/tactical-types.ts';
import type {Attributes} from '../src/rules.ts';
import {TUNED,attackOrder,defenseOrder,defenseSpots,leadership,zoneOf} from '../src/motor-r2.ts';
import {validateStrategy} from '../src/strategies.ts';
import {CATALOG,ATHLETES} from '../lib/b3/catalog.ts';
import {shownBy,simulateMap,toProfiles} from '../lib/b3/engine-adapter.ts';
import {AGAINST_ATTACK,AGAINST_DEFENSE,REPERTORY,habit} from '../lib/b3/repertory.ts';
import type {Shown} from '../lib/b3/repertory.ts';
import {attackingNow,createRun,defaultEconomy,defaultSlots,repeated,stepRound} from '../lib/b3/match-experience.ts';
import {compositionNotes} from '../lib/b3/composition.ts';
import {validateSession} from '../lib/game.ts';
import {defensePlacements} from '../lib/plan-preview.ts';

const ids=Object.keys(CATALOG.clubs),team=(i:number)=>CATALOG.clubs[ids[i]].map(x=>ATHLETES.get(x)!);
const STD:TacticalRole[]=['Entry','Second','Support','Anchor','Lurker'],FIVE:Agent[]=['Estalo','Ímpeto','Farol','Bruma','Bastião'];
const five=(t:'A'|'B',roles:readonly TacticalRole[],o:{igl?:number;attrs?:(i:number)=>number[];turn?:number}={}):Profile[]=>roles.map((role,i)=>({id:`${t}:${i}`,team:t,agent:FIVE[(i+(o.turn??0))%5],role,igl:i===(o.igl??2),attrs:(o.attrs?.(i)??Array(8).fill(65)) as Attributes,agentFamiliarity:85,mapFamiliarity:50,morale:70,fatigue:10,weapon:role==='Main OP'?'precision':'main',shield:50,charges:[true,true,true],ult:0}));
const PLANS=Array.from({length:40},(_,q)=>({A:REPERTORY.plan('X','A',q,'t'),B:REPERTORY.plan('Y','B',q,'u')}));
/** Rounds won by the first team over the same seeds and plans, on both sides. */
function wins(a:(k:number)=>Profile[],b:(k:number)=>Profile[],n:number){
 let w=0;for(let k=0;k<n;k++)if(simulateRound([...a(k>>1),...b(k>>1)],{map:'doca-v2',attacking:k%2?'A':'B',seed:5000+k,plans:PLANS[(k>>1)%40],balance:BALANCE_R2}).winner==='A')w++;
 return w/n;
}
/** A defender that reaches a site, leaves and comes straight back to it, or turns around in a corridor. */
function turns(balance:Balance,n:number){
 let x=0;for(let k=0;k<n;k++){
  const r=simulateRound([...toProfiles(team(k%12),'A'),...toProfiles(team((k+5)%12),'B')],{map:'doca-v2',attacking:'A',seed:300+k,plans:PLANS[k%40],balance}),path:Record<string,string[]>={};
  for(const e of r.events)if(e.kind==='arrived'&&e.actor!.startsWith('B:')){const p=path[e.actor!]??=[];p.push(e.sector!);const [a,b,c]=p.slice(-3),site=(s:string)=>/^(A|B|cover_.)$/.test(s);if(a&&a===c&&(site(a)||!site(b)&&b!=='mid'))x++;}
 }
 return x/n;
}

test('motor r2: deterministic, and the session that carries it is valid',()=>{
 const o={id:'r2:M1',seed:11,plan:(s:'A'|'B',r:number,past:Shown[])=>REPERTORY.plan(ids[s==='A'?0:1],s,r,'r2:M1',past)};
 const a=simulateMap(team(0),team(1),o),b=simulateMap(team(0),team(1),o);
 assert.equal(a.session.balance,BALANCE_R2);assert.deepEqual(a.session,b.session);assert.doesNotThrow(()=>validateSession(a.session));
 assert.throws(()=>validateSession({...a.session,balance:'other' as Balance}));
});
test('movement: defenders no longer walk back and forth between the gallery and the site',()=>{
 const before=turns(BALANCE_DBO04B,60),after=turns(BALANCE_R2,60);
 assert.ok(before>1.5,`before ${before}`);assert.ok(after<before/5,`after ${after}`);
});
test('roles: places come from the role, and expecting a site reinforces it',()=>{
 const t=STD.map((role,slot)=>({id:role,role,slot})),order=defenseOrder(t).map(x=>x.id);
 assert.equal(order[0],'Anchor');assert.equal(order[4],'Lurker');
 const approach=attackOrder(t).map(x=>x.id);assert.equal(approach[0],'Lurker');assert.ok(approach.indexOf('Entry')<approach.indexOf('Anchor'));
 assert.deepEqual(defenseSpots({defense:'balanced'}),['A','B','A','B','mid']);
 assert.deepEqual(defenseSpots({defense:'balanced',expect:'B'}),['A','B','A','B','B']);
 assert.equal(zoneOf('link_a'),'A');assert.equal(zoneOf('mid'),null);
 const plan:TeamPlan={attack:'fast',defense:'balanced',site:'A'};
 assert.doesNotThrow(()=>validateStrategy({...plan,expect:'A'}));assert.throws(()=>validateStrategy({...plan,expect:'C' as 'A'}));
 // The map shows the same place the engine uses; without roles (Beta 2) the agent still decides.
 const players=STD.map((role,i)=>({id:role as string,name:role as string,agent:AGENTS[i],role}));
 assert.equal(defensePlacements(plan,players).Lurker,'mid');
 assert.equal(defensePlacements(plan,players.map(({role:_,...p})=>p)).Lurker,'mid');
 assert.equal(defensePlacements(plan,[...players].map((p,i)=>({...p,agent:AGENTS[4-i]}))).Lurker,'mid');
});
test('roles: five of the same role lose to five different roles',()=>{
 const mixed=(k:number)=>five('B',STD,{turn:k+2});
 const even=wins(k=>five('A',STD,{turn:k}),mixed,200);assert.ok(Math.abs(even-.5)<.12,`even ${even}`);
 for(const role of ['Entry','Lurker','Main OP'] as TacticalRole[]){const w=wins(k=>five('A',Array(5).fill(role),{turn:k}),mixed,200);assert.ok(w<.45,`${role} ${w}`);}
});
test('IGL: the quality of the leader changes the rounds won in every plan',()=>{
 const lead=(v:number)=>(i:number)=>[65,65,65,...(i===2?[v,65,v,v,v]:[65,65,65,65,65])];
 const good=wins(k=>five('A',STD,{turn:k,attrs:lead(95)}),k=>five('B',STD,{turn:k+2}),240),none=wins(k=>five('A',STD,{turn:k,igl:-1}),k=>five('B',STD,{turn:k+2}),240);
 assert.ok(good>none+.04,`good ${good} none ${none}`);
 assert.ok(Math.abs(leadership([0,0,0,80,0,60,70,50])-(28+18+14+7.5))<1e-9);
});
test('abilities: only numbers of known abilities change',()=>{
 const names=new Set(Object.values(ABILITIES).flat().map(a=>a.name));for(const n of Object.keys(TUNED))assert.ok(names.has(n),n);
});
test('repertory 3: answers what the opponent repeats, and only what it already saw',()=>{
 const shown=(attacked:boolean,plan:TeamPlan,n:number):Shown[]=>Array.from({length:n},()=>({attacked,plan})),P:TeamPlan={attack:'split',defense:'retake',site:'A'};
 assert.equal(habit(['x','x']),null);assert.equal(habit(['x','y','x','x']),'x');assert.equal(habit(['x','x','x','y','y','z']),null);
 const share=(past:Shown[],f:(p:TeamPlan)=>boolean)=>Array.from({length:600},(_,i)=>REPERTORY.plan('N-T3-01','B',i%24,`m${i}`,past)).filter(f).length/600;
 const counter=(p:TeamPlan)=>p.defense===AGAINST_ATTACK.split,exploit=(p:TeamPlan)=>p.attack===AGAINST_DEFENSE.retake;
 assert.ok(share([],counter)<.4);assert.ok(share(shown(true,P,3),counter)>.55);assert.ok(share(shown(false,P,3),exploit)>.55);
 assert.equal(share([],p=>!!p.expect),0);assert.ok(Math.abs(share(shown(true,P,4),p=>p.expect==='A')-.35)<.08);
 assert.deepEqual(REPERTORY.plan('N-T3-01','B',5,'m',shown(true,P,4)),REPERTORY.plan('N-T3-01','B',5,'m',shown(true,P,4)));
});
test('repertory 3: the history of a map matches who attacked, and the manager is warned',()=>{
 let run=createRun({id:'rep',seed:4,mine:defaultSlots(team(0)),opp:team(1),oppId:ids[1]});const attacked:boolean[]=[];
 assert.deepEqual(repeated(run),{plan:null,site:null});
 for(let k=0;k<3;k++){attacked.push(attackingNow(run)==='A');run=stepRound(run,{attack:'feint',defense:'reading',site:'B'},defaultEconomy(run),{plan:(r,s,past)=>{assert.equal(past.length,r);return REPERTORY.plan(ids[1],s,r,'rep',past);}}).run;}
 assert.deepEqual(shownBy(run.session,'A').map(p=>p.attacked),attacked);
 assert.deepEqual(shownBy(run.session,'B').map(p=>p.attacked),attacked.map(x=>!x));
 assert.deepEqual(repeated(run),{plan:'feint',site:'B'});
});
test('composition: notes for repeated, missing and improvised roles, and a missing captain',()=>{
 const t=team(3),ok=(['Entry','Second Entry','Support','Anchor','Lurker'] as const).map((role,i)=>({athlete:{...t[i],role},role,captain:i===0}));
 assert.deepEqual(compositionNotes(ok),[]);
 const bad=compositionNotes(ok.map(s=>({...s,role:'Entry' as const,captain:false}))).join(' ');
 assert.match(bad,/5 Entry/);assert.match(bad,/Sem Support/);assert.match(bad,/fora da função/);assert.match(bad,/Sem capitão/);
});
