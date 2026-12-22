import test from 'node:test';
import assert from 'node:assert/strict';
import {openFinance,processPayments,status} from '../lib/b3/finance.ts';
import {movements,nextPayment,totals} from '../lib/b3/finance-view.ts';

const open=()=>openFinance(['a','b','c','d','e'].map((athlete,i)=>({athlete,salary:2000+i*250})));

test('Financial Hub: abertura sem receita nem despesa',()=>{
 const f=open(),m=movements(f);
 assert.equal(m.length,1);assert.equal(m[0].kind,'capital');assert.equal(m[0].balance,f.capital);
 assert.deepEqual(totals(f),{revenue:0,expense:0,result:0});
 assert.equal(nextPayment(f)?.date,'2027-01-31');
});
test('Financial Hub: extrato, saldo e próximo pagamento seguem o livro-caixa real',()=>{
 const before=open(),snapshot=JSON.stringify(before);
 const f=processPayments(before,'2027-02-28').finance,m=movements(f);
 assert.deepEqual(m.map(x=>x.date),['2027-01-01','2027-01-31','2027-02-28']);
 assert.equal(m[1].entries.length,5);
 assert.equal(m.at(-1)!.balance,f.balance);
 assert.equal(totals(f).expense,f.capital-f.balance);
 assert.equal(nextPayment(f)?.date,'2027-03-12');
 assert.equal(nextPayment(f)?.amount,status(f).due);
 const end=processPayments(f,'2027-03-12').finance;
 assert.equal(nextPayment(end),null);
 movements(end);totals(end);
 assert.equal(JSON.stringify(before),snapshot);
});
