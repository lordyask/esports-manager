/** Read-only views over the persisted finance state, for the Financial Hub screens. No economic rule lives here and nothing is written. */
import type {Finance,LedgerEntry} from './finance.ts';

export interface Movement {key:string;date:string;kind:LedgerEntry['kind'];amount:number;balance:number;entries:LedgerEntry[];}
/** Ledger grouped by date and kind, oldest first, each row with the balance after it. */
export function movements(f:Finance):Movement[]{
 const out:Movement[]=[];let balance=0;
 for(const e of [...f.ledger].sort((a,b)=>a.date.localeCompare(b.date)||(a.kind==='capital'?-1:b.kind==='capital'?1:a.id.localeCompare(b.id)))){
  balance+=e.amount;
  const key=`${e.date}:${e.kind}`,last=out[out.length-1];
  if(last?.key===key){last.amount+=e.amount;last.balance=balance;last.entries.push(e);}
  else out.push({key,date:e.date,kind:e.kind,amount:e.amount,balance,entries:[e]});
 }
 return out;
}
/** Money in and out after the opening capital, which is a balance and not a revenue. */
export function totals(f:Finance):{revenue:number;expense:number;result:number}{
 let revenue=0,expense=0;
 for(const e of f.ledger)if(e.kind!=='capital'){if(e.amount>0)revenue+=e.amount;else expense-=e.amount;}
 return {revenue,expense,result:revenue-expense};
}
/** Earliest unpaid installment date and everything due on it. */
export function nextPayment(f:Finance):{date:string;amount:number}|null{
 const paid=new Set(f.ledger.map(e=>e.id));
 const open=f.contracts.flatMap(c=>c.installments.filter(p=>!paid.has(`salary:${c.athlete}:${p.date}`)));
 if(!open.length)return null;
 const date=open.reduce((m,p)=>p.date<m?p.date:m,open[0].date);
 return {date,amount:open.filter(p=>p.date===date).reduce((n,p)=>n+p.amount,0)};
}
