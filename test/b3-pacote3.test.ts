import test from 'node:test';
import assert from 'node:assert/strict';
import {ATHLETES,CATALOG} from '../lib/b3/catalog.ts';
import {marketFor} from '../lib/b3/market.ts';
import {confirmOrganization,emptyDraft,FOUNDERS,replacedSlot} from '../lib/b3/organization.ts';
import type {Conference} from '../lib/b3/countries.ts';
import {openFinance} from '../lib/b3/finance.ts';
import {signPrincipal} from '../lib/b3/commercial.ts';
import {salaryOf} from '../lib/b3/economy.ts';
import {decodeSave,emptyData,encodeSave,newProgress} from '../lib/b3/save.ts';
import type {Data} from '../lib/b3/save.ts';
import {nextDay,settleOfficial} from '../lib/b3/advance.ts';
import type {Career,Play,Who} from '../lib/b3/advance.ts';
import {playRound,inPage} from '../lib/b3/round.ts';
import {squad} from '../lib/b3/series.ts';
import {attackingNow,defaultSlots} from '../lib/b3/match-experience.ts';
import {allInTeams} from '../lib/game.ts';
import {train} from '../lib/b3/day.ts';
import {standouts} from '../lib/b3/condition.ts';
import {LESSONS,TRIAL_ROUNDS,createTrial,stepTrial,trialRepeated,trialResult,trialRival,trialScore,validTrial} from '../lib/b3/trial.ts';
import {athleteCareer,officialHistory} from '../lib/b3/history.ts';
import {journey} from '../lib/b3/journey.ts';
import type {TeamPlan} from '../src/tactical-types.ts';

const setup=(conf:Conference)=>{
 const org=confirmOrganization({...emptyDraft(),step:'review',conference:conf,country:conf==='north'?'us':'br',name:'Black Lynx',tag:'blx'});
 const roster=marketFor(CATALOG,conf).free.slice(3,8),mine=replacedSlot(conf),name=(id:string)=>id===mine?org.name:FOUNDERS.find(f=>f.slot===id)?.name??id;
 const books=openFinance(roster.map(id=>({athlete:id,salary:salaryOf(ATHLETES.get(id)!)}))),finance=signPrincipal({...books,commercial:{principal:'pending',ai:{}}},'skx',conf),p=newProgress(org);
 const career:Career={clock:p.clock!,inbox:p.inbox!,competition:p.competition!,condition:p.condition!,finance},who:Who={me:{id:mine,conf,name},roster,salt:`${org.name}|${org.tag}`};
 const play:Play=(fx,start)=>playRound(fx,start,org,roster,[inPage(org,roster)]);
 return {org,conf,roster,mine,career,who,play};
};
type X=ReturnType<typeof setup>;
const data=(x:X,c:Career,extra:Partial<Data>={}):Data=>({...emptyData(),organization:x.org,market:{catalog:CATALOG.id,selection:[],roster:[...x.roster]},...c,...extra});
const plan:TeamPlan={attack:'control',defense:'balanced',site:'A'};
const trialRun=(x:X,salt='a')=>{const team=squad(x.mine,x.org,x.roster),rival=trialRival(x.conf,team);return createTrial({salt,rival,mine:defaultSlots(team),opp:squad(rival,x.org,x.roster)});};
const at=(x:X,c:Career,trial:any=null)=>journey({competition:c.competition,condition:c.condition,conf:x.conf,mine:x.mine,roster:x.roster,day:c.clock.day,trial});
const state=(j:ReturnType<typeof journey>,id:string)=>j.chapters.flatMap(c=>c.goals).find(g=>g.id===id)!;

test('Prova de Fogo: six rounds, three on each side, always the same for the same orders',()=>{
 for(const conf of ['north','south'] as const){
  const x=setup(conf),go=()=>{let run=trialRun(x);const sides:string[]=[];while(!run.done){sides.push(attackingNow(run));const r=stepTrial(run,plan,'semi');assert.equal(r.replay.attacking,sides.at(-1));run=r.run;}return {run,sides};};
  const one=go(),two=go();assert.deepEqual(one.sides,['A','A','A','B','B','B']);assert.equal(one.run.history.length,TRIAL_ROUNDS);assert.deepEqual(one.run,two.run);
  assert.equal(one.run.score.mine+one.run.score.opp,6);assert.throws(()=>stepTrial(one.run,plan,'eco'),/já terminou/);
  assert.notEqual(FOUNDERS.find(f=>f.slot===one.run.oppId)!.conference,conf);
  const t=trialResult(1,one.run);assert.deepEqual(trialScore(t),one.run.score);assert.ok(validTrial(t,1));
 }
 assert.equal(LESSONS.length,TRIAL_ROUNDS);
});
test('Prova de Fogo: money goes on after the sides change, and nothing is saved for later in the last round',()=>{
 const x=setup('south');let run=trialRun(x);for(let i=0;i<3;i++)run=stepTrial(run,plan,'eco').run;
 assert.ok(run.session.state.teams.A.every(a=>a.credits>1000));
 // Three attacking rounds alike are not a defensive habit.
 assert.deepEqual(trialRepeated(run),{plan:null,site:null});
 for(let i=0;i<2;i++){assert.deepEqual(allInTeams(run.session),[]);run=stepTrial(run,plan,'semi').run;}
 assert.deepEqual(allInTeams(run.session),['A','B']);
});
test('save: the result is optional, survives reloading and a broken one never costs the career',()=>{
 const x=setup('north'),good={day:1,rival:'S-T3-02',history:'VVDVDD'},d=data(x,x.career);
 const back=(trial:any)=>decodeSave(encodeSave({...d,trial},'t')).data;
 assert.deepEqual(back(good).trial,good);
 for(const bad of [undefined,null,{},{...good,day:2},{...good,rival:'X'},{...good,history:'VVD'},{...good,history:'VVDVDX'},'x']){const r=back(bad);assert.equal(r.trial,null);assert.deepEqual(r.organization,x.org);}
});
test('journey: starts with the trial, records training and gives nothing',()=>{
 const x=setup('south'),j=at(x,x.career);
 assert.equal(j.total,14);assert.equal(j.done,2);assert.equal(j.next[0].id,'prova');assert.equal(j.next[0].go,'trial');
 const before=JSON.stringify(x.career),after=at(x,x.career,{day:1,rival:'N-T3-01',history:'VVVDDD'});assert.equal(state(after,'prova').state,'done');assert.equal(after.next[0].id,'treino');assert.equal(JSON.stringify(x.career),before);
 const c={...x.career,clock:{day:5,resolved:[]}},trained={...c,condition:train(c.condition,5,c.competition,x.mine,x.roster,{kind:'attributes',focus:[0,0,0,0,0]} as any)};
 assert.deepEqual([state(at(x,trained),'treino').state,state(at(x,trained),'treino').day],['done',5]);
});
test('a whole season: history, evolution and milestones agree with the records, and every milestone closes',async()=>{
 const x=setup('south');let c=x.career;
 for(let n=0;n<200&&c.clock.day<71;n++){
  const {blocker}=await import('../lib/b3/clock.ts');
  c=blocker(c.clock,c.competition)?(await settleOfficial(c,x.who,x.play)).career:(await nextDay(c,x.who,x.play)).career;
 }
 if((await import('../lib/b3/clock.ts')).blocker(c.clock,c.competition))c=(await settleOfficial(c,x.who,x.play)).career;
 assert.equal(c.clock.day,71);assert.deepEqual(decodeSave(encodeSave(data(x,c),'t')).data.competition,c.competition);
 const own=[...c.competition.results,...c.competition.cup].filter(r=>r.a===x.mine||r.b===x.mine),wins=own.filter(r=>r.winner===x.mine);let best=0,rounds=0;
 for(const id of x.roster){
  const h=athleteCareer(ATHLETES.get(id)!,x.mine,c.competition,c.condition),lines=own.flatMap(r=>r.maps).flatMap(m=>m.players!.filter(p=>p.id===id));
  assert.equal(h.official.series.length,own.length);assert.equal(h.official.won,wins.length);
  assert.deepEqual([h.official.maps,h.official.k,h.official.d],[lines.length,lines.reduce((n,p)=>n+p.k,0),lines.reduce((n,p)=>n+p.d,0)]);
  assert.equal(h.official.top!.k,Math.max(...lines.map(p=>p.k)));assert.equal(h.official.series.reduce((n,s)=>n+s.k!,0),h.official.k);
  assert.ok(h.official.series.every((s,i,l)=>!i||l[i-1].day>=s.day));best+=h.official.best;
  assert.equal(h.evolution.attrs.reduce((n,a)=>n+a.to-a.from,0),c.condition.athletes[id].up.reduce((n,v)=>n+v,0));
 }
 assert.equal(best,own.length);rounds=own.reduce((n,r)=>n+standouts(r.maps).length,0);assert.equal(rounds,own.length*2);
 const j=at(x,c);assert.ok(j.chapters.flatMap(g=>g.goals).every(g=>g.state!=='open'||g.id==='prova'),JSON.stringify(j.next));
 assert.deepEqual(j.coach.series,[wins.length,own.length-wins.length]);assert.equal(j.coach.rounds,0);assert.equal(state(j,'comando').state,'missed');assert.equal(state(j,'estreia').day,15);
 // Rivals have public numbers too.
 const foe=CATALOG.clubs['S-T3-02'][0];assert.ok(officialHistory(foe,'S-T3-02',c.competition).maps>=10);
});
test('history: a series without recorded numbers stays listed and is never filled in',()=>{
 const x=setup('south'),map=(no:number,a:number,b:number)=>({no,seed:1,attacker:'A' as const,a,b});
 const comp={...x.career.competition,results:[{id:'south:R1:S-T3-01:S-T3-06',conf:'south' as const,round:1,day:15,a:'S-T3-01',b:'S-T3-06',maps:[map(1,5,13),map(2,13,9),map(3,13,8)],winner:'S-T3-01',engine:'e',repertory:'r',human:true}]};
 const h=officialHistory(x.roster[0],x.mine,comp);assert.equal(h.maps,0);assert.equal(h.series[0].k,null);assert.equal(h.series[0].score,'2–1');assert.equal(h.top,null);
 const j=at(x,{...x.career,clock:{day:16,resolved:[15]},competition:comp});assert.equal(state(j,'virada').day,15);assert.equal(state(j,'comando').state,'open');
});
