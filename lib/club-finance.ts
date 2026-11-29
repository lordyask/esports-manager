import type {Staff} from './staff.ts';
import catalog from '../data/catalog.json' with {type:'json'};
export const PRIZES=[8000,5000,3000,2000,1000,1000,0,0] as const;
export interface ClubContract {playerId:string;monthlySalary:number;startDay:1;endDayExclusive:366;}
export const sponsors={wynx:{name:'Wynx Fibra',signature:400000,bonus:0},skx:{name:'Skx Periféricos',signature:200000,bonus:400000}} as const;
export interface Sponsorship {brand:keyof typeof sponsors;day:number;}
export interface LedgerEntry {id:string;day:number;kind:'initial'|'entry'|'salary'|'operation'|'prize'|'signature'|'bonus'|'staff';cents:number;}
export interface ClubFinance {closedThrough:number;contracts:ClubContract[];ledger:LedgerEntry[];}
export function payroll(roster:string[]){return roster.reduce((n,id)=>{const p=catalog.players.find(p=>p.id===id);if(!p)throw new Error('Atleta contratual desconhecido.');return n+p.salary;},0);}
export function salaryAccrued(roster:string[],days:number){return Math.round(payroll(roster)*100*days/30);}
/** Reconstruct the unique ledger from elapsed days, never increment an already-settled balance. */
export function clubFinance(roster:string[],closedThrough:number,place?:number,sponsor?:Sponsorship,hire?:Staff['hire']):ClubFinance {
 if(!Number.isInteger(closedThrough)||closedThrough<0||closedThrough>28||place!==undefined&&(!Number.isInteger(place)||place<1||place>8||closedThrough!==28))throw new Error('Fechamento financeiro inválido.');
 const ledger:LedgerEntry[]=[{id:'initial',day:1,kind:'initial',cents:3000000},{id:'entry',day:1,kind:'entry',cents:-100000}];
 for(const day of [7,14,21,28])if(day<=closedThrough){ledger.push({id:`salary:${day}`,day,kind:'salary',cents:-(salaryAccrued(roster,day)-salaryAccrued(roster,day-7))},{id:`operation:${day}`,day,kind:'operation',cents:-70000});}
 if(place!==undefined)ledger.push({id:'prize',day:28,kind:'prize',cents:PRIZES[place-1]*100});
 if(sponsor){
  const terms=sponsors[sponsor.brand];
  ledger.push({id:'signature',day:sponsor.day,kind:'signature',cents:terms.signature});
  if(terms.bonus&&place!==undefined&&place<=4)ledger.push({id:'bonus',day:28,kind:'bonus',cents:terms.bonus});
  ledger.sort((a,b)=>a.day-b.day);
 }
 if(hire){ledger.push({id:'staff',day:hire.day,kind:'staff',cents:-hire.amount*100});ledger.sort((a,b)=>a.day-b.day);}
 return {closedThrough,contracts:roster.map(playerId=>({playerId,monthlySalary:catalog.players.find(p=>p.id===playerId)!.salary,startDay:1,endDayExclusive:366})),ledger};
}
export const cashCents=(finance:ClubFinance)=>finance.ledger.reduce((n,e)=>n+e.cents,0);

/** Project from actual cash and the remaining entries in the contractual schedule. */
export function financeOutlook(roster:string[],finance:ClubFinance){
 const unpaid=clubFinance(roster,28).ledger.filter(e=>
  e.day>finance.closedThrough&&(e.kind==='salary'||e.kind==='operation'));
 const due=unpaid[0]?.day;
 const cost=(kind:'salary'|'operation',day?:number)=>unpaid.reduce((sum,e)=>
  e.kind===kind&&(day===undefined||e.day===day)?sum-e.cents:sum,0);
 const cash=cashCents(finance),salary=cost('salary'),operation=cost('operation');
 const nextSalary=cost('salary',due),nextOperation=cost('operation',due);
 return {cash,due,nextSalary,nextOperation,nextCost:nextSalary+nextOperation,salary,operation,projected:cash-salary-operation};
}
