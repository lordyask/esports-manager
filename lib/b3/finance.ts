import {ECONOMY,contractCost,contractPayments} from './economy.ts';
import type {EconomyConfig} from './economy.ts';
import {brandOf,commercialProblem,noCommercial} from './commercial.ts';
import type {Commercial,SponsorContract} from './commercial.ts';

/** Persistent financial state (Modelo B). Pure functions: nothing here reads a clock or mutates its input. */
export interface InstallmentRef {date:string;label:string;amount:number;}
export interface Contract {athlete:string;salary:number;start:string;end:string;installments:InstallmentRef[];}
export interface LedgerEntry {id:string;date:string;kind:'capital'|'salary'|'sponsor';amount:number;athlete?:string;brand?:string;memo:string;}
export interface Finance {capital:number;balance:number;contracts:Contract[];ledger:LedgerEntry[];commercial:Commercial;}

const CAPITAL_ENTRY='capital:initial';
/** Opens the organization's books at signing: the initial capital is the first ledger entry and every salary is fixed for the whole contract. */
export function openFinance(contracts:readonly {athlete:string;salary:number}[],cfg:EconomyConfig=ECONOMY):Finance{
 const cs:Contract[]=contracts.map(c=>({athlete:c.athlete,salary:c.salary,start:cfg.player.start,end:cfg.player.end,installments:contractPayments(c.salary,cfg.player)}));
 return {capital:cfg.capital,balance:cfg.capital,contracts:cs,ledger:[{id:CAPITAL_ENTRY,date:'2027-01-01',kind:'capital',amount:cfg.capital,memo:'Capital inicial da organização'}],commercial:noCommercial()};
}
const entryId=(c:Contract,i:number)=>`salary:${c.athlete}:${c.installments[i].date}`;
const sponsorId=(s:SponsorContract,i:number)=>`sponsor:${s.brand}:principal:${s.installments[i].date}`;
export const principalOf=(f:Finance):SponsorContract|null=>typeof f.commercial.principal==='object'?f.commercial.principal:null;
/** One receipt per contract and series: the id is what makes the bonus impossible to pay twice. */
export const bonusId=(brand:string,fixture:string)=>`sponsor:${brand}:win:${fixture}`;
export const isBonus=(e:LedgerEntry)=>e.kind==='sponsor'&&e.id.startsWith(`sponsor:${e.brand}:win:`);
/** Pays the principal's bonus for each official series the organization won among the results just recorded (any format; never per map or round). Earlier results are not revisited, so nothing is retroactive. */
export function payWinBonuses(f:Finance,results:readonly {id:string;winner:string}[],mine:string,date:string):{finance:Finance;paid:LedgerEntry[]}{
 const s=principalOf(f),brand=s&&brandOf(s.brand);
 if(!brand?.winBonus||date<s!.signed||date>s!.end)return {finance:f,paid:[]};
 const seen=new Set(f.ledger.map(e=>e.id)),paid:LedgerEntry[]=[];
 for(const r of results){
  const id=bonusId(brand.id,r.id);
  if(r.winner===mine&&!seen.has(id)){seen.add(id);paid.push({id,date,kind:'sponsor',amount:brand.winBonus,brand:brand.id,memo:`${brand.name} · bônus por vitória`});}
 }
 if(!paid.length)return {finance:f,paid};
 const ledger=[...f.ledger,...paid].sort(ledgerOrder);
 return {finance:{...f,ledger,balance:ledger.reduce((n,e)=>n+e.amount,0)},paid};
}
/** Order of the statement inside one day: opening capital, then money in, then money out. */
export const ledgerOrder=(a:LedgerEntry,b:LedgerEntry)=>a.date.localeCompare(b.date)||rank(a)-rank(b)||a.id.localeCompare(b.id);
const rank=(e:LedgerEntry)=>e.kind==='capital'?0:e.kind==='sponsor'?1:2;
/** Fixed sponsorship still to be received on a signed contract. */
export function guaranteed(f:Finance):number{
 const s=principalOf(f);if(!s)return 0;
 const ids=new Set(f.ledger.map(e=>e.id));
 return s.installments.reduce((n,p,i)=>n+(ids.has(sponsorId(s,i))?0:p.amount),0);
}
/** Pays every installment due on or before asOf (ISO date) that is not yet in the ledger. Idempotent: running it twice, or out of order, never duplicates a payment. */
export function processPayments(f:Finance,asOf:string):{finance:Finance;paid:number}{
 const seen=new Set(f.ledger.map(e=>e.id)),add:LedgerEntry[]=[];
 for(const c of f.contracts)c.installments.forEach((p,i)=>{
  const id=entryId(c,i);
  if(p.date<=asOf&&!seen.has(id)){seen.add(id);add.push({id,date:p.date,kind:'salary',amount:-p.amount,athlete:c.athlete,memo:`Salário ${p.label}`});}
 });
 const s=principalOf(f);
 s?.installments.forEach((p,i)=>{
  const id=sponsorId(s,i);
  if(p.date<=asOf&&!seen.has(id)){seen.add(id);add.push({id,date:p.date,kind:'sponsor',amount:p.amount,brand:s.brand,memo:`${brandOf(s.brand)!.name} · parcela ${p.label}`});}
 });
 if(!add.length)return {finance:f,paid:0};
 const ledger=[...f.ledger,...add].sort(ledgerOrder);
 return {finance:{...f,ledger,balance:ledger.reduce((n,e)=>n+e.amount,0)},paid:add.length};
}
export interface Status {balance:number;due:number;available:number;insufficient:boolean;}
/** Balance, payments still due on existing contracts, and what is left after them. Insufficient = the configured basis is negative: effective cash by default, or cash minus payments still due in the alternative mode. */
export function status(f:Finance,cfg:EconomyConfig=ECONOMY):Status{
 const ids=new Set(f.ledger.map(e=>e.id));
 const due=f.contracts.reduce((n,c)=>n+c.installments.reduce((m,p,i)=>m+(ids.has(entryId(c,i))?0:p.amount),0),0);
 const available=f.balance-due,basis=cfg.restriction==='cash'?f.balance:available;
 return {balance:f.balance,due,available,insufficient:basis<0};
}
/** Rule for new commitments. Mandatory participations and existing contracts are always preserved; a voluntary one (hiring, investment, optional registration) is allowed while the configured base (effective cash by default) covers its cost. A projected deficit alone never blocks. No bankruptcy, no automatic dismissal. */
export function canCommit(f:Finance,cost:number,kind:'voluntary'|'mandatory',cfg:EconomyConfig=ECONOMY):{allowed:boolean;reason:string|null}{
 if(kind==='mandatory')return {allowed:true,reason:null};
 const s=status(f,cfg),base=cfg.restriction==='cash'?s.balance:s.available;
 if(base<cost)return {allowed:false,reason:s.insufficient?'Caixa insuficiente: novos compromissos voluntários estão bloqueados. Contratos existentes e participações obrigatórias são preservados.':'Caixa insuficiente para esta operação voluntária.'};
 return {allowed:true,reason:null};
}
/** Full consistency check used when a save is loaded. Returns a reason or null. */
export function financeProblem(f:any,roster:readonly string[]):string|null{
 if(!f||typeof f!=='object'||!Number.isInteger(f.capital)||!Number.isInteger(f.balance)||!Array.isArray(f.contracts)||!Array.isArray(f.ledger))return 'Estado financeiro ilegível.';
 if(f.contracts.length!==roster.length||roster.some(id=>f.contracts.filter((c:Contract)=>c.athlete===id).length!==1))return 'Contratos não correspondem ao elenco.';
 const ids=new Set<string>();
 for(const e of f.ledger){
  if(!e||typeof e.id!=='string'||ids.has(e.id)||!Number.isInteger(e.amount)||typeof e.date!=='string')return 'Extrato inválido ou duplicado.';
  ids.add(e.id);
 }
 if(f.ledger.reduce((n:number,e:LedgerEntry)=>n+e.amount,0)!==f.balance)return 'Saldo não confere com o extrato.';
 if(!ids.has(CAPITAL_ENTRY)||f.ledger.find((e:LedgerEntry)=>e.id===CAPITAL_ENTRY)?.amount!==f.capital)return 'Capital inicial ausente do extrato.';
 for(const c of f.contracts as Contract[]){
  if(!Number.isInteger(c.salary)||c.salary<=0||!Array.isArray(c.installments)||!c.installments.length||c.installments.some(p=>!Number.isInteger(p.amount)||p.amount<0))return 'Contrato inválido.';
  for(let i=0;i<c.installments.length;i++){const e=f.ledger.find((x:LedgerEntry)=>x.id===entryId(c,i));if(e&&e.amount!==-c.installments[i].amount)return 'Pagamento do extrato difere do contrato.';}
 }
 for(const e of f.ledger as LedgerEntry[])if(e.kind==='salary'&&!ids.has(e.id))return 'Extrato inválido.';
 for(const e of f.ledger as LedgerEntry[])if(e.kind==='salary'){
  const c=f.contracts.find((x:Contract)=>x.athlete===e.athlete);if(!c||!c.installments.some((_:InstallmentRef,i:number)=>entryId(c,i)===e.id))return 'Pagamento sem contrato correspondente.';
 }
 const bad=commercialProblem(f.commercial);if(bad)return bad;
 const s=principalOf(f as Finance);
 for(const e of f.ledger as LedgerEntry[])if(e.kind==='sponsor'){
  const i=s?s.installments.findIndex((_,n)=>sponsorId(s,n)===e.id):-1,expected=!s||e.brand!==s.brand?null:isBonus(e)?brandOf(s.brand)!.winBonus:i<0?null:s.installments[i].amount;
  if(!expected||e.amount!==expected)return 'Receita de patrocínio sem contrato correspondente.';
 }
 return null;
}
export const totalCost=(f:Finance)=>f.contracts.reduce((n,c)=>n+c.installments.reduce((m,p)=>m+p.amount,0),0);
export {contractCost};
