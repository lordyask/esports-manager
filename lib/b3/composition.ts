import {R2,leadership} from '../../src/motor-r2.ts';
import type {Athlete,Role} from './athletes.ts';

/** What each role does in the motor r2, and what the manager reads about the five before a map. Texts only: the rules are in src/motor-r2.ts. */
export const ROLE_TEXT:Record<Role,string>={
 Entry:'Abre o ponto: rende mais na entrada do ataque e na disputa do meio na defesa.',
 'Second Entry':'Entra logo atrás: rende mais na troca, nos segundos após a queda de um colega por perto.',
 Support:'Ajuda o time: usa habilidades mais rápido e por mais tempo, e quem está ao lado atira melhor.',
 Anchor:'Segura o ponto parado e só sai diante de um ataque em massa.',
 Lurker:'Age longe do grupo: rende sozinho, toma o meio e chega pela ligação.',
 'Main OP':'Forte de longe e parado, com a arma de precisão. Perde muito de perto e em movimento.',
};
export interface Seat5 {athlete:Athlete;role:Role;captain:boolean}
export const leadershipOf=(a:Athlete)=>Math.round(leadership(a.attrs));
export const leadershipLabel=(n:number)=>n>=75?'excelente':n>=65?'boa':n>=55?'regular':'fraca';
/** Notes about the line-up, worst first. Empty when the five cover different roles in their own places. */
export function compositionNotes(five:readonly Seat5[]):string[]{
 const count=new Map<Role,number>(),out:string[]=[];for(const s of five)count.set(s.role,(count.get(s.role)??0)+1);
 for(const [role,n] of count)if(n>1)out.push(`${n} ${role}: o ${n>2?'segundo rende metade e os outros, nada':'segundo rende metade'} na função, e o time perde entrosamento.`);
 for(const role of ['Entry','Second Entry','Support','Anchor'] as Role[])if(!count.has(role))out.push(`Sem ${role}.`);
 for(const s of five)if(s.role!==s.athlete.role)out.push(`${s.athlete.nick} joga fora da função (é ${s.athlete.role}).`);
 if(!five.some(s=>s.captain))out.push(`Sem capitão: o time usa ${Math.round(R2.noLeader*100)}% da melhor liderança do elenco.`);
 return out;
}
