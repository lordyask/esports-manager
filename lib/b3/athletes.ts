import {overall} from '../../src/career.ts';
import {AGENTS} from '../../src/abilities.ts';
import {FOUNDERS} from './organization.ts';

/** Athlete data contract of Beta 3 (P01.D02): eight attributes, OVR by the existing overall() formula, six preferred roles, IGL as an extra responsibility. */
export const ROLES=['Entry','Second Entry','Support','Anchor','Lurker','Main OP'] as const;
export type Role=typeof ROLES[number];
export const ATTRIBUTES=['Mira','Movimentação','Posicionamento','Leitura','Utilitários','Comunicação','Disciplina','Emocional'] as const;
export interface Athlete {id:string;nick:string;name:string;country:string;iso:string;age:number;attrs:number[];potential:number;role:Role;igl:boolean;main:string;second:string;third:string;legacy?:string;}
/** Agent familiarity is kept as the original ordered triple (main, second, third), exactly like the Beta 2 data. No numeric level is stored: the engine-side values (lib/game.ts familiarity) stay derived from this order and are not changed here. */
export const familiarAgents=(a:Pick<Athlete,'main'|'second'|'third'>)=>[a.main,a.second,a.third];
export interface Catalog {id:string;provisional:boolean;label:string;note?:string;athletes:Athlete[];clubs:Record<string,string[]>;free:string[];}

export const POPULATION=85,CLUBS=12,ROSTER_SIZE=5,FREE_AT_START=25,AGE_MIN=18,AGE_MAX=32;
/** OVR exactly as the engine computes it (src/career.ts). */
export const ovr=(a:Pick<Athlete,'attrs'>)=>overall(a.attrs as any);
export const ovrShown=(a:Pick<Athlete,'attrs'>)=>Math.round(ovr(a));

/** Throws a precise message when the catalog breaks a P01.D02 invariant. The only door for any catalog file, provisional or official. */
export function validateCatalog(c:Catalog):void {
 const bad=(m:string)=>{throw new Error(`Catálogo inválido: ${m}`);};
 if(!c||typeof c.id!=='string'||!c.id)bad('sem identificador.');
 if(!Array.isArray(c.athletes)||c.athletes.length!==POPULATION)bad(`são necessários ${POPULATION} atletas.`);
 const ids=new Set<string>(),nicks=new Set<string>(),names=new Set<string>();
 for(const a of c.athletes){
  if(!a.id||ids.has(a.id))bad(`ID repetido ou vazio (${a.id}).`);ids.add(a.id);
  const nick=a.nick?.trim().toLowerCase(),name=a.name?.trim().toLowerCase();
  if(!nick||nicks.has(nick))bad(`nick repetido ou vazio (${a.id}).`);nicks.add(nick);
  if(!name||names.has(name))bad(`nome repetido ou vazio (${a.id}).`);names.add(name);
  if(!a.country||!/^[A-Z]{2}$/.test(a.iso))bad(`nacionalidade inválida (${a.id}).`);
  if(!Number.isInteger(a.age)||a.age<AGE_MIN||a.age>AGE_MAX)bad(`idade fora de ${AGE_MIN}–${AGE_MAX} (${a.id}).`);
  if(!Array.isArray(a.attrs)||a.attrs.length!==8||a.attrs.some(v=>!Number.isInteger(v)||v<1||v>100))bad(`os oito atributos devem ser inteiros de 1 a 100 (${a.id}).`);
  if(typeof a.potential!=='number'||a.potential>100||a.potential<ovr(a))bad(`potencial deve estar entre o OVR e 100 (${a.id}).`);
  if(!ROLES.includes(a.role))bad(`função preferencial inválida (${a.id}).`);
  if(typeof a.igl!=='boolean')bad(`marca de IGL inválida (${a.id}).`);
  const ag=familiarAgents(a);if(ag.some(x=>!(AGENTS as readonly string[]).includes(x))||new Set(ag).size!==3)bad(`agentes familiares devem ser três agentes existentes e distintos (${a.id}).`);
 }
 const slots=FOUNDERS.map(f=>f.slot),seen=new Set<string>();
 if(!c.clubs||Object.keys(c.clubs).sort().join()!==[...slots].sort().join())bad('as 12 organizações fundadoras devem ter elenco.');
 for(const s of slots){const l=c.clubs[s];if(!Array.isArray(l)||l.length!==ROSTER_SIZE)bad(`${s} precisa de ${ROSTER_SIZE} titulares.`);for(const id of l){if(!ids.has(id)||seen.has(id))bad(`atleta ${id} inexistente ou vinculado duas vezes.`);seen.add(id);}}
 if(!Array.isArray(c.free)||c.free.length!==FREE_AT_START)bad(`são necessários ${FREE_AT_START} atletas livres.`);
 for(const id of c.free){if(!ids.has(id)||seen.has(id))bad(`atleta ${id} inexistente ou duplicado entre vinculados e livres.`);seen.add(id);}
 if(seen.size!==POPULATION)bad('vinculados e livres não cobrem os 85 atletas.');
}

/** Attribute groups of the candidate Athlete Profile (TE-03A). Descriptive label only: no bonus, no change to values. */
export const PROFILE_GROUPS:{label:string;idx:number[]}[]=[
 {label:'Mecânico',idx:[0,1,2]},{label:'Tático',idx:[2,4,6]},{label:'Estratégico',idx:[2,3,5]},{label:'Comunicador',idx:[5,3,7]},{label:'Competitivo',idx:[6,7]},
];
export function profileOf(attrs:readonly number[]):{label:string;near:string[]} {
 const m=attrs.reduce((x,y)=>x+y,0)/8;
 if(Math.max(...attrs)-Math.min(...attrs)<=12)return {label:'Versátil',near:[]};
 const scores=PROFILE_GROUPS.map(g=>({label:g.label,v:g.idx.reduce((x,i)=>x+attrs[i],0)/g.idx.length-m})).sort((a,b)=>b.v-a.v);
 if(scores[0].v-scores[1].v>=2)return {label:scores[0].label,near:[]};
 return {label:'Híbrido',near:scores.filter(s=>scores[0].v-s.v<2).map(s=>s.label)};
}
