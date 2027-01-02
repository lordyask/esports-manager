/**
 * Primeira Prova de Fogo: a guided friendly of six rounds, three attacking and three defending, on the same engine as every match.
 * It costs nothing and gives nothing: no energy, XP, money, table or news. Only the first finished result is kept in the career.
 * Optional field of the save: careers and builds without it keep working.
 */
import type {TeamPlan} from '../../src/tactical-types.ts';
import {CATALOG,ATHLETES} from './catalog.ts';
import type {Conference} from './countries.ts';
import {ovr} from './athletes.ts';
import type {Athlete} from './athletes.ts';
import {shownBy} from './engine-adapter.ts';
import {createRun,repeated,stepRound} from './match-experience.ts';
import type {Economy,Run,Slot,Step} from './match-experience.ts';
import {FOUNDERS} from './organization.ts';
import {REPERTORY} from './repertory.ts';
import type {Shown} from './repertory.ts';
import {seedOf} from './series.ts';

export const TRIAL_ROUNDS=6,TRIAL_HALF=3;
export const TRIAL_NAME='Primeira Prova de Fogo';
export interface Trial {day:number;rival:string;/** V or D of each round */history:string;}
export interface Lesson {title:string;text:string;}
export const LESSONS:readonly Lesson[]=[
 {title:'Escolha o plano',text:'Você ataca nos três primeiros rounds. Toque na estratégia para ver contra o que ela funciona e escolha o ponto A ou B. Todos começam com 1.000 créditos, então as compras deste round são pequenas.'},
 {title:'Cuide do dinheiro',text:'Vencer um round dá 4.000 créditos a cada atleta. Perder dá 2.000, e um pouco mais a cada derrota seguida. Eco guarda dinheiro, Semi compra arma intermediária e Forte compra o melhor equipamento que der.'},
 {title:'Não seja previsível',text:'O rival passa a responder quando você repete o plano ou o ponto em pelo menos 3 de 4 rounds. Neste round, experimente trocar um dos dois.'},
 {title:'Agora você defende',text:'Os lados trocaram. Escolha a estratégia de defesa e onde cada atleta começa. Quem está em outro ponto precisa de tempo para chegar e ajudar.'},
 {title:'Observe o round',text:'Siga os eventos no mapa. Em grande desvantagem, o capitão pode mandar guardar as armas para o round seguinte. A liderança dele e a Disciplina do time pesam nessa hora.'},
 {title:'A decisão é sua',text:'Último round, sem dica. Escolha o plano, a economia e as posições com o que você viu até aqui.'},
];
/** The club of the other conference with the closest average OVR: never an opponent of the regional phase. */
export function trialRival(conf:Conference,mine:readonly Athlete[]):string{
 const mean=(l:readonly Athlete[])=>l.reduce((n,a)=>n+ovr(a),0)/(l.length||1),own=mean(mine);
 return FOUNDERS.filter(f=>f.conference!==conf).map(f=>({id:f.slot as string,gap:Math.abs(mean((CATALOG.clubs[f.slot]??[]).map(x=>ATHLETES.get(x)!))-own)})).sort((x,y)=>x.gap-y.gap||(x.id<y.id?-1:1))[0].id;
}
/** Same club, line-up and orders always give the same rounds. */
export function createTrial(o:{salt:string;rival:string;mine:readonly Slot[];opp:readonly Athlete[];fatigue?:(id:string)=>number;trained?:(id:string,agent:string)=>number}):Run{
 const id=`prova:${o.salt}:${o.rival}`,run=createRun({id,seed:seedOf(id)||1,mine:o.mine,opp:o.opp,oppId:o.rival,initialAttack:'A',fatigue:o.fatigue,trained:o.trained});
 run.session.lastRound=TRIAL_ROUNDS;return run;
}
/** What the manager already showed. The sides change after three rounds, and not after six as in a full map. */
const shown=(r:Run):Shown[]=>shownBy(r.session,'A').map((p,i)=>({...p,attacked:i<TRIAL_HALF}));
export const trialRepeated=(r:Run)=>repeated(r,shown(r));
export function stepTrial(run:Run,plan:TeamPlan,eco:Economy):Step{
 if(run.done)throw new Error('A Prova de Fogo já terminou.');
 const past=shown(run),{run:next,replay}=stepRound(run,plan,eco,{plan:(round,side)=>REPERTORY.plan(run.oppId,side,round,run.session.id,past)}),n=next.history.length;
 const session=n===TRIAL_HALF?{...next.session,state:{...next.session.state,initialAttack:'B' as const}}:next.session;
 return {run:{...next,session,done:n>=TRIAL_ROUNDS},replay};
}
export const trialResult=(day:number,run:Run):Trial=>({day,rival:run.oppId,history:run.history.join('')});
export const trialScore=(t:Trial)=>{const mine=[...t.history].filter(x=>x==='V').length;return {mine,opp:t.history.length-mine};};
export const validTrial=(t:any,day:number):t is Trial=>!!t&&typeof t==='object'&&Number.isInteger(t.day)&&t.day>=1&&t.day<=day&&FOUNDERS.some(f=>f.slot===t.rival)&&typeof t.history==='string'&&/^[VD]{6}$/.test(t.history);
