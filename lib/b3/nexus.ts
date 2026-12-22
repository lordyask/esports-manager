/**
 * Ascensão Nexus (INC-09A, experimental): ranks, NP and rating formulas of the "model D". Pure numbers, no career state.
 * The ranked resolver is its own declared simulation; it does not use the official match engine.
 */
export const NEXUS_RULES='nexus-d-v1';
export const RANKS:readonly (readonly [string,number])[]=[
 ['Rookie I',0],['Rookie II',350],['Rookie III',700],['Contender I',1000],['Contender II',1700],['Contender III',2400],
 ['Ascendant I',3000],['Ascendant II',3700],['Ascendant III',4400],['Vanguard I',5000],['Vanguard II',5800],['Vanguard III',6600],
 ['Elite I',7500],['Elite II',8000],['Elite III',9000],['Summit I',10000],['Summit II',11000],['Summit III',12500],
 ['Apex',14000],['Apex Ace',17000],['Apex Legend',20000],
];
/** Experimental tuning under evaluation by the Direction: K halved (75 + 0.01×NP, cap 225) and 150 NP of demotion protection. */
export const TUNING={kScale:.5,protection:150};
export type Tuning=typeof TUNING;
export const PLACEMENT_OPPONENTS=[45,50,55,60,65] as const;
export const PLACEMENT_CAP=4300,PLACEMENT_CAP_NO_SERIES=995;

const REFERENCE:readonly (readonly [number,number])[]=[[0,45],[1000,51],[3000,57],[5000,63],[7500,70],[10000,77],[14000,84],[17000,89],[20000,92],[24000,96],[31000,103]];
const interpolate=(x:number,points:readonly (readonly [number,number])[])=>{
 let i=1;while(i<points.length-1&&x>points[i][0])i++;
 const [x0,y0]=points[i-1],[x1,y1]=points[i];
 return y0+(y1-y0)*(x-x0)/(x1-x0);
};
/** Opponent strength expected at a given NP, and its inverse. */
export const reference=(np:number)=>interpolate(Math.max(0,np),REFERENCE);
export const npFor=(strength:number)=>interpolate(strength,REFERENCE.map(([a,b])=>[b,a] as const));
export const winChance=(strength:number,opponent:number)=>1/(1+Math.exp((opponent-strength)/5.2));
export const rankOf=(np:number)=>{let i=0;while(i+1<RANKS.length&&np>=RANKS[i+1][1])i++;return i;};
export const kFactor=(np:number,t:Tuning=TUNING)=>Math.min(450,150+.02*np)*t.kScale;
/** Beating much weaker opposition is worth less (and losing to it costs less): credibility floor of 0.2. */
export const credibility=(np:number,opponent:number)=>Math.max(.2,1-.06*Math.max(0,reference(np)-opponent-3));
export const npDelta=(np:number,opponent:number,won:boolean,t:Tuning=TUNING)=>Math.round(kFactor(np,t)*((won?1:0)-winChance(reference(np),opponent))*credibility(np,opponent));
/** The classification goes up at the entry mark and only goes down below the mark minus the protection. */
export function nextRank(rank:number,np:number,t:Tuning=TUNING):number{
 if(rank+1<RANKS.length&&np>=RANKS[rank+1][1])return rankOf(np);
 if(np<RANKS[rank][1]-t.protection)return rankOf(np);
 return rank;
}
export interface PlacementSeries {day:number;opponent:number;won:number;lost:number;}
/** Estimated strength from the placement maps (with four prior maps at 55), converted to NP. */
export function placementNp(series:readonly PlacementSeries[]):number{
 let lo=0,hi=130;
 for(let i=0;i<60;i++){
  const s=(lo+hi)/2,f=series.reduce((n,x)=>n+x.won-(x.won+x.lost)*winChance(s,x.opponent),2-4*winChance(s,55));
  if(f>0)lo=s;else hi=s;
 }
 const cap=series.some(x=>x.won>x.lost)?PLACEMENT_CAP:PLACEMENT_CAP_NO_SERIES;
 return Math.min(cap,Math.max(0,Math.round(npFor(lo)/5)*5));
}
/** Half-year reset (January and July). Not reached inside the First Journey. */
export const seasonReset=(np:number)=>Math.max(0,Math.round(1000+(np-1000)*.5));
/** Hidden queue rating: only helps to pick opponents. */
export const START_MMR=55;
export const nextMmr=(mmr:number,opponent:number,won:boolean)=>Math.max(35,Math.min(103,mmr+.8*((won?1:0)-winChance(mmr,opponent))));
/** Virtual opponent of the regular queue. `roll` is in [0,1). */
export const queueOpponent=(np:number,strength:number,mmr:number,roll:number)=>Math.round(Math.max(38,Math.min(103,Math.max(reference(np),strength,mmr)-3+(roll*4-2))));

export interface RankedMatch {day:number;opponent:number;won:boolean;delta:number;np:number;rank:number;}
export interface Nexus {rules:typeof NEXUS_RULES;placement:PlacementSeries[];np:number|null;rank:number|null;peakRank:number|null;mmr:number;matches:RankedMatch[];}
export const emptyNexus=():Nexus=>({rules:NEXUS_RULES,placement:[],np:null,rank:null,peakRank:null,mmr:START_MMR,matches:[]});

/** Save-integrity check: NP, rank and results must agree with each other. */
export function nexusProblem(n:any,day:number):string|null{
 const bad='Ascensão Nexus inválida.';
 if(!n||n.rules!==NEXUS_RULES||!Array.isArray(n.placement)||!Array.isArray(n.matches)||n.placement.length>5)return bad;
 const dayOk=(d:unknown)=>Number.isInteger(d)&&(d as number)>=1&&(d as number)<=day;
 if(n.placement.some((s:any,i:number)=>!s||!dayOk(s.day)||s.opponent!==PLACEMENT_OPPONENTS[i]||!Number.isInteger(s.won)||!Number.isInteger(s.lost)||Math.max(s.won,s.lost)!==3||Math.min(s.won,s.lost)<0||Math.min(s.won,s.lost)>2))return bad;
 if(typeof n.mmr!=='number'||!(n.mmr>=35&&n.mmr<=103))return bad;
 if(n.placement.length<5)return n.np===null&&n.rank===null&&n.peakRank===null&&n.matches.length===0?null:bad;
 let np=placementNp(n.placement),rank=rankOf(np),peak=rank;
 for(const m of n.matches){
  if(!m||!dayOk(m.day)||typeof m.won!=='boolean'||!Number.isInteger(m.delta)||m.np!==Math.max(0,np+m.delta))return bad;
  np=m.np;rank=nextRank(rank,np);peak=Math.max(peak,rank);
  if(m.rank!==rank)return bad;
 }
 return n.np===np&&n.rank===rank&&n.peakRank===peak?null:bad;
}
