import type {Conference} from './countries.ts';
import {countryById} from './countries.ts';

/** Founding AI organizations (HZN-UNI-005). The manager replaces the NIGHTFALL variant of the chosen conference. */
export const FOUNDERS=[
 {slot:'N-T3-01',name:'DEAD SIGNAL',tag:'DSG',conference:'north'},{slot:'N-T3-02',name:'NIGHTFALL',tag:'NTF',conference:'north'},
 {slot:'N-T3-03',name:'WHITE RIDGE',tag:'WRG',conference:'north'},{slot:'N-T3-04',name:'JAGUAR',tag:'JGR',conference:'north'},
 {slot:'N-T3-05',name:'SAVAGE FLOW',tag:'SVF',conference:'north'},{slot:'N-T3-06',name:'CROSSWAKE',tag:'CWK',conference:'north'},
 {slot:'S-T3-01',name:'NIGHTFALL',tag:'NTF',conference:'south'},{slot:'S-T3-02',name:'RECKON',tag:'RKN',conference:'south'},
 {slot:'S-T3-03',name:'ALTURA',tag:'ALT',conference:'south'},{slot:'S-T3-04',name:'BREAKWATER',tag:'BKW',conference:'south'},
 {slot:'S-T3-05',name:'EQUINOX',tag:'EQX',conference:'south'},{slot:'S-T3-06',name:'VALENCE',tag:'VLC',conference:'south'},
] as const satisfies readonly {slot:string;name:string;tag:string;conference:Conference}[];
export const replacedSlot=(c:Conference)=>c==='north'?'N-T3-02':'S-T3-01';

export const NAME_MIN=3,NAME_MAX=40,TAG_MIN=2,TAG_MAX=5;
export const FRAMES=[{id:'shield',label:'Escudo'},{id:'hexagon',label:'Hexágono'},{id:'circle',label:'Circular'}] as const;
export const SYMBOLS=[{id:'falcon',label:'Falcão'},{id:'crown',label:'Coroa'},{id:'wolf',label:'Lobo'},{id:'crystal',label:'Cristal'},{id:'serpent',label:'Serpente'},{id:'flame',label:'Chama'},{id:'bolt',label:'Raio'},{id:'star',label:'Estrela'},{id:'claw',label:'Garra'},{id:'target',label:'Alvo'}] as const;
export type FrameId=typeof FRAMES[number]['id'];
export type SymbolId=typeof SYMBOLS[number]['id'];
export const PALETTE=['#7856cf','#e4c67b','#b9344b','#367abf','#239d83','#d8dee9','#444954','#dc7838'] as const;
export interface Emblem {frame:FrameId;symbol:SymbolId;primary:string;secondary:string;}
export const defaultEmblem=():Emblem=>({frame:'shield',symbol:'falcon',primary:'#d8dee9',secondary:'#7856cf'});

export type Step='conference'|'identity'|'emblem'|'review';
export const STEPS:readonly Step[]=['conference','identity','emblem','review'];
export interface Draft {step:Step;conference:Conference|null;country:string|null;name:string;tag:string;emblem:Emblem;}
export const emptyDraft=():Draft=>({step:'conference',conference:null,country:null,name:'',tag:'',emblem:defaultEmblem()});
export interface Organization {name:string;tag:string;conference:Conference;country:string;emblem:Emblem;tier:3;replaces:string;}

/** Case, accent and spacing insensitive key used for duplicate detection. */
export const key=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').replace(/\s+/g,' ').trim().toUpperCase();
export const cleanName=(text:string)=>text.replace(/\s+/g,' ').trim();
export const cleanTag=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,TAG_MAX);

export function nameProblem(raw:string):string|null {
 const name=cleanName(raw);
 if(!name)return 'Informe o nome da organização.';
 if(/\p{C}/u.test(raw))return 'O nome contém caracteres inválidos.';
 if([...name].length<NAME_MIN)return `O nome precisa ter pelo menos ${NAME_MIN} caracteres.`;
 if([...name].length>NAME_MAX)return `O nome pode ter no máximo ${NAME_MAX} caracteres.`;
 if(!/[\p{L}\p{N}]/u.test(name))return 'O nome precisa conter letras ou números.';
 const clash=FOUNDERS.find(f=>key(f.name)===key(name));
 if(clash)return `O nome ${clash.name} já pertence a uma organização do campeonato. Escolha outro.`;
 return null;
}
export function tagProblem(raw:string):string|null {
 if(!raw.trim())return 'Informe a TAG da organização.';
 if(!/^[A-Z0-9]*$/.test(raw.trim().toUpperCase()))return 'A TAG aceita somente letras A–Z e números, sem espaços ou símbolos.';
 const tag=raw.trim().toUpperCase();
 if(tag.length<TAG_MIN)return `A TAG precisa ter pelo menos ${TAG_MIN} caracteres.`;
 if(tag.length>TAG_MAX)return `A TAG pode ter no máximo ${TAG_MAX} caracteres.`;
 const clash=FOUNDERS.find(f=>f.tag===tag);
 if(clash)return `A TAG ${tag} já pertence à organização ${clash.name}. Escolha outra.`;
 return null;
}
export const validColor=(c:unknown):c is string=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
export function validEmblem(e:any):e is Emblem{
 return !!e&&FRAMES.some(f=>f.id===e.frame)&&SYMBOLS.some(s=>s.id===e.symbol)&&validColor(e.primary)&&validColor(e.secondary);
}
export function conferenceProblem(d:Pick<Draft,'conference'|'country'>):string|null {
 if(!d.conference)return 'Escolha uma conferência.';
 if(!d.country)return 'Escolha o país da organização.';
 const c=countryById(d.country);
 if(!c)return 'País inválido.';
 if(c.conference!==d.conference)return 'O país escolhido não pertence a esta conferência.';
 return null;
}
export function stepProblem(d:Draft,step:Step):string|null {
 if(step==='conference')return conferenceProblem(d);
 if(step==='identity')return nameProblem(d.name)??tagProblem(d.tag);
 if(step==='emblem')return validEmblem(d.emblem)?null:'Emblema inválido.';
 return null;
}
/** Builds the organization only from a fully valid draft; throws a player-readable message otherwise. */
export function confirmOrganization(d:Draft):Organization {
 for(const s of ['conference','identity','emblem'] as const){const p=stepProblem(d,s);if(p)throw new Error(p);}
 return {name:cleanName(d.name),tag:d.tag.trim().toUpperCase(),conference:d.conference!,country:d.country!,
  emblem:{...d.emblem,primary:d.emblem.primary.toLowerCase(),secondary:d.emblem.secondary.toLowerCase()},tier:3,replaces:replacedSlot(d.conference!)};
}
export function validOrganization(o:any):o is Organization{
 if(!o||typeof o!=='object'||o.tier!==3||!validEmblem(o.emblem))return false;
 const draft:Draft={step:'review',conference:o.conference,country:o.country,name:o.name,tag:o.tag,emblem:o.emblem};
 try{const c=confirmOrganization(draft);return c.name===o.name&&c.tag===o.tag&&c.replaces===o.replaces;}catch{return false;}
}
export function validDraft(d:any):d is Draft{
 if(!d||typeof d!=='object'||!STEPS.includes(d.step)||typeof d.name!=='string'||typeof d.tag!=='string'||d.name.length>200||d.tag.length>20||!validEmblem(d.emblem))return false;
 if(d.conference!==null&&d.conference!=='north'&&d.conference!=='south')return false;
 if(d.country!==null){const c=countryById(d.country);if(!c||c.conference!==d.conference)return false;}
 return true;
}
