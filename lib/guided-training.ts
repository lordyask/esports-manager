import {advanceSession,createSession,defaultDraft,suggestAssignments,type Session,type RoundRecord} from './game.ts';
import {DOCA_V2_AREAS,isDocaArea} from '../src/doca-v2.ts';
import type {Plan} from '../src/economy.ts';
import type {TeamPlan,SimEvent} from '../src/tactical-types.ts';
import {WEAPONS,SKILL_COSTS} from '../src/rules.ts';

export interface Guide {
 round:number; session:Session; plan:TeamPlan; played:boolean; grant:number;
}
const basicPlan:TeamPlan={attack:'fast',defense:'balanced',site:'A'};
const fullBudget=WEAPONS.main.price+50*20+SKILL_COSTS.reduce((sum,n)=>sum+n,0);
function trainingBlock(defending:boolean,seed:number){
 const draft=suggestAssignments({...defaultDraft(),org:'Equipe de treino',selected:['J01','J02','J04','J05','J24'],seed});
 const session=createSession(draft,defending?'guia-doca-defesa':'guia-doca-ataque');
 if(defending)session.state.initialAttack='B';
 return session;
}
export function startGuide():Guide{
 return {round:1,session:trainingBlock(false,60601),plan:{...basicPlan},played:false,grant:0};
}
export function playGuideRound(g:Guide,plan:TeamPlan,buy:Plan):Guide{
 if(g.played)throw new Error('Round de treino já concluído.');
 const session=advanceSession(g.session,{id:'treino-'+g.round,revision:g.session.state.rounds,plans:{A:plan,B:basicPlan},buys:buy});
 return {...g,plan,session,played:true};
}
export function nextGuideRound(g:Guide):Guide{
 if(!g.played||g.round>=6)throw new Error('Próximo round de treino indisponível.');
 const round=g.round+1;
 let session=g.session,grant=0;
 if(round===4)session=trainingBlock(true,60602);
 if(round===5){
  session=structuredClone(session);
  for(const account of session.state.teams.A){
   const credit=Math.max(0,fullBudget-account.credits);
   account.credits+=credit;grant+=credit;
  }
 }
 return {round,plan:round===4?{...basicPlan}:g.plan,session,grant,played:false};
}
export function feintFeedback(events:SimEvent[]){
 const seen=(kind:string)=>events.some(e=>e.team==='A'&&e.kind===kind);
 if(seen('strategy_shift'))return 'Pressão registrada em A. Sua equipe recebeu a ordem de girar para B.';
 return seen('feint_pressure')?'Pressão registrada em A. A ordem de girar para B não foi liberada.':'Sem pressão registrada em A. A ordem de girar para B não foi liberada.';
}
export function roundFact(record:RoundRecord,names:Record<string,string>){
 const site=record.command.plans.A.site;
 const arrival=record.result.events.find(e=>e.kind==='arrived'&&e.sector===site&&e.actor?.startsWith('A:'));
 if(arrival?.actor)return names[arrival.actor]+' chegou ao ponto '+site+'.';
 return firstContact(record)??('O round terminou aos '+(record.result.at/1000).toLocaleString('pt-BR')+' s de tempo simulado.');
}
export function firstContact(record:RoundRecord){
 const e=record.result.events.find(e=>e.kind==='first_contact'&&e.team==='A');
 return e?.sector&&isDocaArea(e.sector)?'No primeiro contato, o adversário foi registrado em '+DOCA_V2_AREAS[e.sector].name+'.':null;
}
