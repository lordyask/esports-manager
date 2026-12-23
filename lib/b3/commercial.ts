import {ovr} from './athletes.ts';
import {ATHLETES,CATALOG} from './catalog.ts';
import {ECONOMY,contractPayments,salaryOf} from './economy.ts';
import type {Finance,InstallmentRef} from './finance.ts';
import {FOUNDERS,replacedSlot} from './organization.ts';
import type {Conference} from './countries.ts';

/** Sponsorship & Commercial Ecosystem, first increment (TTT-SP-09): the founding principal sponsor. Candidate values approved for LAB playtest only (Direction, 22/12).
 *  Fixed revenue is paid with payroll; the bonus per official series won is paid when the result is recorded. */
export type SponsorId='wynx'|'skx'|'pulse';
/** Kill switch: false stops new offers. Contracts already signed keep being read and paid. */
export const SPONSORSHIP_ENABLED=true;
export interface Brand {id:SponsorId;name:string;segment:string;profile:string;monthly:number;winBonus:number;}
export const PRINCIPALS:readonly Brand[]=[
 {id:'wynx',name:'WYNX Fibra',segment:'Telecomunicações',profile:'Estabilidade',monthly:7000,winBonus:0},
 {id:'skx',name:'SKX Periféricos',segment:'Periféricos gamer',profile:'Equilíbrio',monthly:5500,winBonus:800},
 {id:'pulse',name:'PULSE',segment:'Bebidas energéticas',profile:'Performance',monthly:2500,winBonus:1600},
];
export const brandOf=(id:string)=>PRINCIPALS.find(b=>b.id===id);
export interface SponsorContract {brand:SponsorId;signed:string;end:string;installments:InstallmentRef[];}
/** 'pending' exists only between hiring the founding roster and answering the offers. The choice is final for the whole First Journey. */
export interface Commercial {principal:'pending'|'none'|SponsorContract;/** principal of every AI organization, by founding slot */ai:Record<string,SponsorId>;}
export const noCommercial=():Commercial=>({principal:'none',ai:{}});

/** Fixed revenue of a manager contract, pro rata exactly like the founding salaries (30/31, 1, 12/31). */
export const fixedPayments=(brand:SponsorId):InstallmentRef[]=>contractPayments(brandOf(brand)!.monthly,ECONOMY.player);
export const fixedRevenue=(brand:SponsorId)=>fixedPayments(brand).reduce((n,p)=>n+p.amount,0);

/** Experimental rule inherited from ECO-02, validated provisionally (Direction 22/12, to be reviewed with Myu). */
export function aiChoice(obligation:number,meanOvr:number):SponsorId{return obligation>=43000?'wynx':meanOvr>=55?'skx':'pulse';}
export function aiPrincipals(conf:Conference):Record<string,SponsorId>{
 const mine=replacedSlot(conf),out:Record<string,SponsorId>={};
 for(const f of FOUNDERS)if(f.slot!==mine){
  const squad=(CATALOG.clubs[f.slot]??[]).map(id=>ATHLETES.get(id)!);
  const obligation=squad.reduce((n,a)=>n+contractPayments(salaryOf(a),ECONOMY.ai).reduce((m,p)=>m+p.amount,0),0);
  out[f.slot]=aiChoice(obligation,squad.reduce((n,a)=>n+ovr(a),0)/(squad.length||1));
 }
 return out;
}

/** Answers the founding offers. Signs once: a second answer is refused. */
export function signPrincipal(f:Finance,choice:SponsorId|'none',conf:Conference):Finance{
 if(f.commercial.principal!=='pending')throw new Error('A escolha do patrocinador principal já foi feita.');
 if(choice!=='none'&&!brandOf(choice))throw new Error('Proposta desconhecida.');
 const principal=choice==='none'?'none' as const:{brand:choice,signed:ECONOMY.player.start,end:ECONOMY.player.end,installments:fixedPayments(choice)};
 return {...f,commercial:{principal,ai:aiPrincipals(conf)}};
}

/** Save-integrity check of the commercial state. Returns a reason or null. */
export function commercialProblem(c:any):string|null{
 if(!c||typeof c!=='object'||!c.ai||typeof c.ai!=='object')return 'Estado comercial ilegível.';
 if(Object.entries(c.ai).some(([slot,id])=>!FOUNDERS.some(f=>f.slot===slot)||!brandOf(String(id))))return 'Patrocínio de organização inválido.';
 const p=c.principal;
 if(p==='pending'||p==='none')return null;
 if(!p||!brandOf(p.brand)||p.signed!==ECONOMY.player.start||p.end!==ECONOMY.player.end||JSON.stringify(p.installments)!==JSON.stringify(fixedPayments(p.brand)))return 'Contrato de patrocínio inválido.';
 return null;
}
