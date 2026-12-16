import {ROLES,ROSTER_SIZE} from './athletes.ts';
import type {Athlete,Catalog,Role} from './athletes.ts';
import {economyProblem} from './economy.ts';
import type {Conference} from './countries.ts';
import {replacedSlot} from './organization.ts';

/** Founding market of the chosen conference: the NIGHTFALL variant of that conference is replaced, its five athletes join the 25 free ones.
 *  The market is shared by North and South and the manager chooses before any AI club. */
export function marketFor(c:Catalog,conference:Conference){
 const replaced=replacedSlot(conference);
 const clubs=Object.fromEntries(Object.entries(c.clubs).filter(([s])=>s!==replaced)) as Record<string,string[]>;
 const free=[...c.free,...c.clubs[replaced]].sort();
 return {replaced,clubs,free};
}
export type Phase='before'|'replaced'|'hired';
/** Population invariants: 60+25, 55+30, then 60+25 after the manager hires five. */
export function population(c:Catalog,conference:Conference,phase:Phase){
 const m=marketFor(c,conference),ai=Object.values(m.clubs).reduce((n,l)=>n+l.length,0);
 if(phase==='before')return {linked:ai+ROSTER_SIZE,free:c.free.length,total:ai+ROSTER_SIZE+c.free.length};
 if(phase==='replaced')return {linked:ai,free:m.free.length,total:ai+m.free.length};
 return {linked:ai+ROSTER_SIZE,free:m.free.length-ROSTER_SIZE,total:ai+m.free.length};
}
/** Why the picks cannot be confirmed as a roster, or null. "Free" economy has no extra rule; no composition is imposed. */
export function rosterProblem(picks:readonly string[],free:readonly string[]):string|null {
 if(new Set(picks).size!==picks.length)return 'Há atletas repetidos na seleção.';
 if(picks.some(id=>!free.includes(id)))return 'Há atleta indisponível na seleção.';
 if(picks.length<ROSTER_SIZE)return `Escolha ${ROSTER_SIZE} atletas (faltam ${ROSTER_SIZE-picks.length}).`;
 if(picks.length>ROSTER_SIZE)return `O elenco tem exatamente ${ROSTER_SIZE} titulares.`;
 return economyProblem(picks);
}
/** Informative coverage of preferred roles and IGL. Never blocks a roster. */
export function coverage(list:readonly Athlete[]){
 const roles=Object.fromEntries(ROLES.map(r=>[r,list.filter(a=>a.role===r).length])) as Record<Role,number>;
 return {roles,missing:ROLES.filter(r=>!roles[r]),igl:list.filter(a=>a.igl).length};
}
