import {ATTRIBUTES,PROFILE_GROUPS,ovr,profileOf} from './athletes.ts';
import type {Athlete} from './athletes.ts';
import {DUEL_WEIGHTS,LEADERSHIP_WEIGHTS} from './attribute-info.ts';

const weighted=(attrs:readonly number[],w:readonly number[])=>attrs.reduce((s,v,i)=>s+v*w[i]/100,0);
/** Weighted attribute average with the engine's duel weights (same base as professionalScore, neutral conditions). Information only; not a prediction of matches. */
export const duelIndex=(attrs:readonly number[])=>weighted(attrs,DUEL_WEIGHTS);
export const leadershipIndex=(attrs:readonly number[])=>weighted(attrs,LEADERSHIP_WEIGHTS);
export type Growth='long'|'balanced'|'ready';
export const growthOf=(a:Pick<Athlete,'attrs'|'potential'>):Growth=>{const m=a.potential-ovr(a);return m>=25?'long':m>=10?'balanced':'ready';};

export interface Scout {headline:string;text:string;strengths:{index:number;value:number}[];weaknesses:{index:number;value:number}[];ovr:number;duel:number;leadership:number;margin:number;growth:Growth;profile:{label:string;near:string[]};}
const by=(a:Athlete,dir:1|-1)=>a.attrs.map((value,index)=>({index,value})).sort((x,y)=>dir*(y.value-x.value)||x.index-y.index).slice(0,2);
const names=(l:{index:number;value:number}[])=>l.map(x=>`${ATTRIBUTES[x.index]} (${x.value})`).join(' e ');
const list=(l:string[])=>l.length<=1?l.join(''):`${l.slice(0,-1).join(', ')} e ${l[l.length-1]}`;

/** Automatic preview of an athlete, generated only from catalog data. An editorial text from Nox can replace it later. */
export function scout(a:Athlete):Scout {
 const o=ovr(a),duel=duelIndex(a.attrs),margin=a.potential-o,growth=growthOf(a),profile=profileOf(a.attrs);
 const strengths=by(a,1),weaknesses=by(a,-1);
 const group=PROFILE_GROUPS.find(g=>g.label===profile.label);
 const about=profile.label==='Versátil'?'sem grande diferença entre os atributos':profile.label==='Híbrido'?`especialidades próximas (${list(profile.near)})`:group?`destaque em ${list(group.idx.map(i=>ATTRIBUTES[i]))}`:'';
 const growthText=growth==='long'?`Aposta de longo prazo: começa com OVR ${Math.round(o)} e potencial ${a.potential} (margem de ${Math.round(margin)}).`:growth==='ready'?`Pronto para competir agora: OVR ${Math.round(o)} e pouca margem de crescimento (potencial ${a.potential}).`:`Equilibrado: OVR ${Math.round(o)} com margem de ${Math.round(margin)} até o potencial ${a.potential}.`;
 const d=duel-o,duelText=d>=4?`Rende acima do OVR em duelos (índice de duelo ${Math.round(duel)}).`:d<=-4?`Rende abaixo do OVR em duelos (índice de duelo ${Math.round(duel)}).`:`Rende em duelos conforme o OVR (índice de duelo ${Math.round(duel)}).`;
 const leadText=a.igl?` Tem responsabilidade de IGL (índice de liderança ${Math.round(leadershipIndex(a.attrs))}).`:'';
 const headline=`${a.role}${a.igl?' · IGL':''} · ${a.age} anos · perfil ${profile.label}`;
 const text=`${growthText} Mais forte em ${names(strengths)}; mais fraco em ${names(weaknesses)}. ${duelText}${leadText}${about?` Perfil ${profile.label}: ${about}.`:''}`;
 return {headline,text,strengths,weaknesses,ovr:o,duel,leadership:leadershipIndex(a.attrs),margin,growth,profile};
}
