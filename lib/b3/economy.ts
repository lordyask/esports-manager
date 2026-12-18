import {ovr} from './athletes.ts';
import type {Athlete} from './athletes.ts';

/** Founding economy of Beta 3 (TTT-INC-02, Direction decisions of 18/12/2026). Pure and configurable: every number a playtest may want to tune lives in ECONOMY.
 *  Money is always an integer number of credits. Rounding rule (single, everywhere): half up on exact integer arithmetic, see divRound(). */
export type EconomyMode='free'|'budget';
export interface Payment {date:string;label:string;num:number;den:number;}
export interface Schedule {start:string;end:string;payments:Payment[];}
export interface Band {from:number;label:string;}
export interface ProfileRule {id:'A'|'B'|'C'|'D';label:string;minPercent:number;}
export interface EconomyConfig {
 /** 'budget' = founding economy active; 'free' = LAB toggle without money. */
 mode:EconomyMode;
 capital:number;
 salary:{base:number;slope:number;ovrWeight:number;potWeight:number;ovrRef:number;potRef:number;step:number;min:number;max:number};
 /** Contracts hired by the manager start on 02/01; pre-existing AI contracts are counted from 01/01. */
 player:Schedule;ai:Schedule;
 bands:Band[];
 /** Informative management profiles by percentage of the initial capital committed over the whole contract. First rule whose minPercent is reached wins. */
 profiles:ProfileRule[];
 /** Which measure restricts new VOLUNTARY commitments. Default 'cash' (Direction 18/12): effective cash on hand, future salaries are NOT reserved in advance; the projected deficit only raises alerts. 'available' (balance minus payments still due) is kept as an alternative for tests. */
 restriction:'available'|'cash';
}
const month:Payment[]=[
 {date:'2027-01-31',label:'31/01',num:30,den:31},{date:'2027-02-28',label:'28/02',num:1,den:1},{date:'2027-03-12',label:'12/03',num:12,den:31},
];
export const ECONOMY:EconomyConfig={
 mode:'budget',capital:40000,
 salary:{base:3150,slope:15.5,ovrWeight:12,potWeight:5,ovrRef:54,potRef:80,step:50,min:2000,max:5000},
 player:{start:'2027-01-02',end:'2027-03-12',payments:month},
 ai:{start:'2027-01-01',end:'2027-03-12',payments:[{...month[0],num:31},month[1],month[2]]},
 bands:[{from:2000,label:'Econômico'},{from:2500,label:'Regular'},{from:3000,label:'Valorizado'},{from:3800,label:'Destaque'},{from:4500,label:'Elite do Tier 3'}],
 profiles:[
  {id:'A',label:'All-in Competitivo',minPercent:100},{id:'B',label:'Ambicioso',minPercent:90},{id:'C',label:'Equilibrado',minPercent:85},{id:'D',label:'Econômico',minPercent:0},
 ],
 restriction:'cash',
};

/** Integer division rounded half up (positive operands). The only monetary rounding of the game. */
export const divRound=(num:number,den:number)=>Math.floor((2*num+den)/(2*den));
const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;
/** Sum of the payment fractions of a schedule as one reduced fraction. */
export function scheduleFactor(s:Schedule):{num:number;den:number}{
 let num=0,den=1;
 for(const p of s.payments){const n=num*p.den+p.num*den,d=den*p.den,g=gcd(n,d);num=n/g;den=d/g;}
 return {num,den};
}
export const dayMonth=(iso:string)=>`${iso.slice(8,10)}/${iso.slice(5,7)}`;

/** Formula M2 (Direction 18/12/2026): clamp(round50(base + slope·(12·(OVR−54) + 5·(pot−80))), 2000, 5000). Exact in binary floating point for the catalog values. */
export function salaryOf(a:Pick<Athlete,'attrs'|'potential'>,cfg:EconomyConfig=ECONOMY):number{
 const s=cfg.salary,score=s.ovrWeight*(ovr(a)-s.ovrRef)+s.potWeight*(a.potential-s.potRef);
 const stepped=Math.floor((s.base+s.slope*score)/s.step+0.5)*s.step;
 return Math.min(s.max,Math.max(s.min,stepped));
}
export const bandOf=(salary:number,cfg:EconomyConfig=ECONOMY)=>[...cfg.bands].reverse().find(b=>salary>=b.from)?.label??cfg.bands[0].label;

/** Contract payments of one athlete: every installment but the last is rounded on its own, the last closes the total, so the sum is the contract cost exactly. */
export function contractPayments(salary:number,s:Schedule):{date:string;label:string;amount:number}[]{
 const f=scheduleFactor(s),total=divRound(salary*f.num,f.den);
 let paid=0;
 return s.payments.map((p,i)=>{
  const amount=i===s.payments.length-1?total-paid:divRound(salary*p.num,p.den);paid+=amount;return {date:p.date,label:p.label,amount};
 });
}
export const contractCost=(salary:number,s:Schedule)=>contractPayments(salary,s).reduce((n,p)=>n+p.amount,0);

/** Profile by exact integer comparison: cost·100 ≥ minPercent·capital. */
export function profileOf(cost:number,cfg:EconomyConfig=ECONOMY):ProfileRule{
 return cfg.profiles.find(p=>cost*100>=p.minPercent*cfg.capital)??cfg.profiles[cfg.profiles.length-1];
}

export interface Projection {
 salaries:number[];payroll:number;cost:number;percent:number;profile:ProfileRule;
 balance:number;extraRevenue:number;cashflow:{date:string;label:string;cash:number}[];firstNegative:string|null;alerts:string[];
}
/** Contract projection of a group of salaries under a schedule, without revenue and without any other expense. Used before hiring (manager) and for AI organizations. */
export function project(salaries:readonly number[],s:Schedule,cfg:EconomyConfig=ECONOMY):Projection{
 const pays=salaries.map(x=>contractPayments(x,s)),cost=pays.reduce((n,p)=>n+p.reduce((m,q)=>m+q.amount,0),0);
 let cash=cfg.capital;
 const cashflow=s.payments.map((p,i)=>{cash-=pays.reduce((n,l)=>n+l[i].amount,0);return {date:p.date,label:p.label,cash};});
 const balance=cfg.capital-cost,neg=cashflow.find(c=>c.cash<0)??null,profile=profileOf(cost,cfg);
 const payroll=salaries.reduce((n,x)=>n+x,0),fmt=(n:number)=>n.toLocaleString('pt-BR');
 const alerts:string[]=[];
 if(balance<0)alerts.push(`Déficit projetado de ${fmt(-balance)} créditos sem receitas: o contrato custa mais que o capital inicial.`);
 if(neg)alerts.push(`O caixa fica negativo em ${neg.label} sem receitas adicionais.`);
 if(profile.id==='A')alerts.push('Perfil All-in: a sustentação depende de receitas extras. Gastar muito não garante resultado.');
 return {salaries:[...salaries],payroll,cost,percent:Math.round(cost*1000/cfg.capital)/10,profile,balance,extraRevenue:Math.max(0,-balance),cashflow,firstNegative:neg?neg.label:null,alerts};
}
export const projectRoster=(list:readonly Pick<Athlete,'attrs'|'potential'>[],cfg:EconomyConfig=ECONOMY)=>project(list.map(a=>salaryOf(a,cfg)),cfg.player,cfg);
export const projectAi=(list:readonly Pick<Athlete,'attrs'|'potential'>[],cfg:EconomyConfig=ECONOMY)=>project(list.map(a=>salaryOf(a,cfg)),cfg.ai,cfg);

/** Extra roster rule of the active economy mode, or null when the roster is allowed. A projected deficit NEVER blocks the founding roster (Modelo B). */
export function economyProblem(_picks:readonly string[],_mode:EconomyMode=ECONOMY.mode):string|null{return null;}
