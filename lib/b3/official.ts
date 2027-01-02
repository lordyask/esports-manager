/**
 * INC-06 · Official series commanded by the manager, on the same engine, seeds, sides, rivals, energy and XP as the automatic
 * series (`playOfficial`). With the default plans, a club listed first in the fixture gets exactly the automatic result.
 * The screen always shows the manager as team A. The engine only accepts a purchase order from its team A, so when the club is
 * second in the fixture the map runs mirrored and the record is written back in the order of the fixture.
 */
import {ENGINE_VERSION} from '../../src/rules.ts';
import type {SimEvent,TeamPlan} from '../../src/tactical-types.ts';
import {automaticBuys} from '../game.ts';
import {ATHLETES} from './catalog.ts';
import {B3_BALANCE} from './balance.ts';
import type {AnyFixture} from './circuit.ts';
import {effective,energyOf,fatigueOf,masteryOf,rewardSeries,spendMap,standouts} from './condition.ts';
import type {Condition} from './condition.ts';
import {tally} from './engine-adapter.ts';
import type {Own} from './advance.ts';
import {decided} from './live.ts';
import type {Live,Order} from './live.ts';
import {createRun,defaultSlots,stepRound} from './match-experience.ts';
import type {Economy,Replay,Run,Slot} from './match-experience.ts';
import type {Organization} from './organization.ts';
import {MAX_ROUNDS,OT_RULE,decisiveAttacker} from './overtime.ts';
import {REPERTORY,repertoryOf} from './repertory.ts';
import type {Shown} from './repertory.ts';
import {shownBy} from './engine-adapter.ts';
import {seedOf,squad} from './series.ts';
import {seriesWinner} from './standings.ts';
import type {CupResult,MapResult,SeriesResult} from './standings.ts';
import {MECHANICS_ID} from './voluntary.ts';

export interface Seat {fixture:AnyFixture;org:Organization;roster:readonly string[];mine:string;condition:Condition;}
const RULES=`${ENGINE_VERSION}|${MECHANICS_ID}|${B3_BALANCE??''}`;
const flip=(t:'A'|'B')=>t==='A'?'B' as const:'A' as const;
const first=(s:Seat)=>s.fixture.a===s.mine;
export const rivalOf=(s:Seat)=>first(s)?s.fixture.b:s.fixture.a;
const teams=(s:Seat)=>({mine:squad(s.mine,s.org,s.roster),opp:squad(rivalOf(s),s.org,s.roster)});
/** Squads before map `no`: each map already played cost energy. */
function conditionFor(s:Seat,no:number):Condition{
 const t=teams(s);let c=s.condition;for(let i=1;i<no;i++)c=spendMap(c,[...t.mine,...t.opp]);return c;
}
const pack=(slots:readonly Slot[])=>slots.map(x=>({id:x.athlete.id,agent:x.agent,role:x.role,captain:x.captain}));
export function slotsOf(s:Seat,l:Live):Slot[]{return l.slots.map(x=>({athlete:effective(ATHLETES.get(x.id)!,s.condition),agent:x.agent as Slot['agent'],role:x.role,captain:x.captain}));}
export const startLive=(s:Seat,slots?:readonly Slot[]):Live=>({fixture:s.fixture.id,day:s.fixture.day,mechanics:RULES,repertory:REPERTORY.id,done:[],slots:pack(slots??defaultSlots(teams(s).mine.map(a=>effective(a,s.condition)))),orders:[],history:''});
/** Line-up of the next map. Only before its first round. */
export function withSlots(l:Live,slots:readonly Slot[]):Live{if(l.orders.length)throw new Error('O mapa já começou.');return {...l,slots:pack(slots)};}
export const mapNo=(l:Live)=>l.done.length+1;
/** Maps won by the manager and by the rival. */
export const seriesScore=(s:Seat,l:Live)=>{const a=l.done.filter(m=>m.a>m.b).length,b=l.done.length-a;return first(s)?{mine:a,opp:b}:{mine:b,opp:a};};
export const seriesOver=(l:Live)=>decided(l.done);

const matchId=(s:Seat,no:number)=>`${s.fixture.id}:M${no}`;
const attackerOf=(no:number)=>no%2===1?'A' as const:'B' as const;
function freshMap(s:Seat,l:Live):Run{
 const no=mapNo(l),id=matchId(s,no),seed=seedOf(id),now=conditionFor(s,no),opp=teams(s).opp.map(a=>effective(a,s.condition)),own=first(s),side=(t:'A'|'B')=>own?t:flip(t);
 return createRun({id,seed,mine:slotsOf(s,l),opp,oppId:rivalOf(s),initialAttack:side(attackerOf(no)),decider:side(decisiveAttacker(seed)),fatigue:x=>fatigueOf(energyOf(now,x)),trained:(x,agent)=>masteryOf(now,x,agent).up});
}
const rival=(s:Seat,l:Live)=>{const r=repertoryOf(l.repertory),id=matchId(s,mapNo(l));return {plan:(round:number,side:'A'|'B',past:Shown[])=>r.plan(rivalOf(s),side,round,id,past)};};
const planOf=(o:Order):TeamPlan=>({attack:o.attack,defense:o.defense,site:o.site,...(o.expect?{expect:o.expect}:{}),...(o.at?{defenseAssignments:Object.fromEntries(Object.entries(o.at).map(([id,v])=>[`A:${id}`,v]))}:{})} as TeamPlan);
/** The plan and the economy the club would use without the manager. */
function usual(s:Seat,l:Live,run:Run):Order{
 const p=repertoryOf(l.repertory).plan(s.mine,'A',run.session.state.rounds,matchId(s,mapNo(l)),shownBy(run.session,'B'));
 return {attack:p.attack,defense:p.defense,site:p.site,...(p.expect?{expect:p.expect}:{}),eco:automaticBuys(run.session) as Economy};
}

/** Rebuilds the current map from the stored orders. `restarted` = the rules changed since it was saved, so this map starts again. */
export function resume(s:Seat,saved:Live):{live:Live;run:Run;restarted:boolean}{
 const again=():{live:Live;run:Run;restarted:boolean}=>{const live={...saved,mechanics:RULES,orders:[],history:''};return {live,run:freshMap(s,live),restarted:saved.orders.length>0};};
 if(saved.mechanics!==RULES)return again();
 let run=freshMap(s,saved);const opp=rival(s,saved);
 for(const o of saved.orders)run=stepRound(run,planOf(o),o.eco,opp).run;
 return run.history.join('')===saved.history&&!run.done?{live:saved,run,restarted:false}:again();
}
/** Result of a finished map, in the order of the fixture. `manual` = rounds ordered by the manager. */
function record(s:Seat,l:Live,run:Run,manual:number):MapResult{
 const no=mapNo(l),seed=run.session.seed,t=teams(s),own=first(s),count=tally();
 for(const r of run.session.records)count.add(r.result.events as SimEvent[]);
 const lines=count.lines(t.mine,t.opp),players=own?lines:[...lines.slice(5),...lines.slice(0,5)].map(x=>({...x,team:flip(x.team)}));
 const {mine,opp}=run.score;
 return {no,seed,attacker:attackerOf(no),a:own?mine:opp,b:own?opp:mine,rule:OT_RULE,...(B3_BALANCE?{balance:B3_BALANCE}:{}),...(mine+opp===MAX_ROUNDS?{sd:decisiveAttacker(seed)}:{}),players,...(manual?{manual}:{})};
}
const close=(s:Seat,l:Live,run:Run,manual:number):Live=>({...l,done:[...l.done,record(s,l,run,manual)],orders:[],history:''});

/** One round with the manager's order. The caller saves `live` before showing anything of `run` or `replay`. */
export function command(s:Seat,l:Live,run:Run,o:Order):{live:Live;run:Run;replay:Replay}{
 if(seriesOver(l)||run.done)throw new Error('Este mapa já terminou.');
 const r=stepRound(run,planOf(o),o.eco,rival(s,l)),next={...l,orders:[...l.orders,o],history:r.run.history.join('')};
 return {live:r.run.done?close(s,next,r.run,next.orders.length):next,run:r.run,replay:r.replay};
}
/** Finishes the current map with the usual plans of the club, without replays. `pause` lets the screen breathe. */
export async function simulateMapRest(s:Seat,l:Live,run:Run,pause:()=>Promise<void>=async()=>{}):Promise<{live:Live;run:Run}>{
 if(seriesOver(l)||run.done)throw new Error('Este mapa já terminou.');
 let now=run;const opp=rival(s,l);
 for(let n=0;!now.done;n++){const o=usual(s,l,now);now=stepRound(now,planOf(o),o.eco,opp).run;if(n%4===3)await pause();}
 return {live:close(s,l,now,l.orders.length),run:now};
}
export async function simulateSeriesRest(s:Seat,l:Live,run:Run,pause?:()=>Promise<void>):Promise<Live>{
 let live=l,now=run;
 while(!seriesOver(live)){if(now.done)now=freshMap(s,live);({live,run:now}=await simulateMapRest(s,live,now,pause));}
 return live;
}
/** The finished series, ready to be recorded with the others of the day, and the squads after it. Nothing is paid here. */
export function outcome(s:Seat,l:Live):Own{
 if(l.fixture!==s.fixture.id||!seriesOver(l))throw new Error('A série ainda não terminou.');
 const t=teams(s),both=[...t.mine,...t.opp],f=s.fixture;
 return {result:{...f,maps:l.done,winner:seriesWinner(l.done,f.a,f.b),engine:ENGINE_VERSION,repertory:l.repertory,human:true} as SeriesResult|CupResult,condition:rewardSeries(conditionFor(s,l.done.length+1),both,l.done.length,standouts(l.done)),athletes:both.map(a=>a.id)};
}
