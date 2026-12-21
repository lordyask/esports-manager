import type {Account,Plan,BuyPlan,Purchase} from './economy.ts';
import {validateAccount,quoteBuy,settleRound,halfReset,overtimeKit} from './economy.ts';
import type {RoundResult} from './round.ts';
import type {Team} from './rules.ts';
import {integer} from './rules.ts';
export interface MapState {teams: {A: Account[]; B: Account[]}; score: {A:number;B:number}; rounds: number; loss: {A:number;B:number}; initialAttack: Team; phase: 'buy'|'play'|'finished'; winner: Team|null;overtimePairLimit?:number;decider?:Decider;}
/** Overtime closing rule: at `tie`–`tie` one round decides the map, so no map exceeds 2×tie+1 rounds. `attacking` is fixed when the map is created. */
export interface Decider {tie:number;attacking:Team;}
export function createMap(A:Account[],B:Account[],initialAttack:Team='A',overtimePairLimit?:number,decider?:Decider):MapState {
  if(A.length!==5||B.length!==5||new Set([...A,...B].map(a=>a.id)).size!==10||!['A','B'].includes(initialAttack))throw new Error('Map requires ten unique players');
  [...A,...B].forEach(validateAccount);
  const reset=(a:Account)=>({...halfReset(a),ult:0});
  if(overtimePairLimit!==undefined)integer(overtimePairLimit,1,20,'overtime pair limit');
  if(decider!==undefined){integer(decider.tie,13,60,'decisive tie');if(!['A','B'].includes(decider.attacking))throw new Error('Invalid decider side');}
  return {...(decider===undefined?{}:{decider:{...decider}}),teams:{A:A.map(reset),B:B.map(reset)},score:{A:0,B:0},rounds:0,loss:{A:0,B:0},initialAttack,phase:'buy',winner:null,...(overtimePairLimit===undefined?{}:{overtimePairLimit})};
}
export function attackingTeam(s:Pick<MapState,'initialAttack'|'rounds'>&Partial<Pick<MapState,'score'|'decider'>>):Team {
  if(s.decider&&s.score?.A===s.decider.tie&&s.score.B===s.decider.tie)return s.decider.attacking;
  const swap=s.rounds>=24 ? (s.rounds-24)%2===1 : Math.floor(s.rounds/6)%2===1;
  return swap?(s.initialAttack==='A'?'B':'A'):s.initialAttack;
}
export const isRegulationSideSwitch=(rounds:number)=>rounds>0&&rounds<24&&rounds%6===0;
export function beginRound(input:MapState,A:BuyPlan,B:BuyPlan,options:{precision?:Partial<Record<Team,string[]>>}={}) {
  if(input.phase!=='buy')throw new Error('Invalid map phase');
  const s=structuredClone(input);
  if(s.rounds===12){s.teams.A=s.teams.A.map(halfReset);s.teams.B=s.teams.B.map(halfReset);s.loss={A:0,B:0};}
  const purchases:Record<Team,Purchase[]>={A:[],B:[]};
  const warnings:{A:string[];B:string[]}={A:[],B:[]};
  for(const team of ['A','B'] as const){
    if(s.rounds>=24)s.teams[team]=s.teams[team].map(a=>overtimeKit(a,options.precision?.[team]?.includes(a.id)??a.weapon==='precision'));
    else {const q=quoteBuy(s.teams[team],team==='A'?A:B,{help:true,precision:options.precision?.[team]});s.teams[team]=q.accounts;warnings[team]=q.missing;purchases[team]=q.purchases;}
  }
  s.phase='play';return {state:s,attacking:attackingTeam(s),warnings,purchases};
}
export function completeRound(input:MapState,result:RoundResult,kills:Record<string,number>={}) {
  if(input.phase!=='play')throw new Error('Invalid map phase');
  const s=structuredClone(input),ids=new Set([...s.teams.A,...s.teams.B].map(a=>a.id));
  if(!['A','B'].includes(result.winner)||result.actors.length!==10||new Set(result.actors.map(a=>a.id)).size!==10||result.actors.some(a=>!ids.has(a.id)))throw new Error('Round roster mismatch');
  for(const team of ['A','B'] as const){
    const won=team===result.winner;s.loss[team]=won?0:s.loss[team]+1;
    s.teams[team]=s.teams[team].map(a=>{
      const end=result.actors.find(p=>p.id===a.id)!;
      if(end.team!==team)throw new Error('Team mismatch');
      integer(kills[a.id]??0,0,5,'kills');
      return settleRound({...a,shield:end.vital.shield/100,charges:end.charges,ult:end.ult},won,s.loss[team],end.vital.life>0,(kills[a.id]??0)>0);
    });
  }
  s.score[result.winner]++;s.rounds++;
  if((s.rounds<=24&&s.score[result.winner]>=13)||(s.rounds>24&&s.rounds%2===0&&Math.abs(s.score.A-s.score.B)>=2)||(s.decider&&s.rounds===s.decider.tie*2+1)){
    s.winner=result.winner;s.phase='finished';
  }else if(s.overtimePairLimit!==undefined&&s.rounds>=24+s.overtimePairLimit*2){s.winner=null;s.phase='finished';}
  else s.phase='buy';
  return s;
}
