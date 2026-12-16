import {useId} from 'react';
import type {Emblem as E} from '../../lib/b3/organization';
// Frames and symbols are provisional vector drawings; final art replaces them later.
const FRAME:Record<string,string>={
 shield:'M50 4 92 20v36c0 26-22 42-42 50C30 98 8 82 8 56V20Z',
 hexagon:'M50 4 92 28v52l-42 26L8 80V28Z',
 circle:'M50 5a50 50 0 1 1 0 100A50 50 0 0 1 50 5Z',
};
// `eyes` are dark cut-outs drawn on top; solid symbols get a lighter right-hand facet.
const SYMBOL:Record<string,{d:string;stroke?:boolean;eyes?:string}>={
 falcon:{d:'M24 34 50 56 76 34 70 62 50 84 30 62Z',eyes:'M36 52 47 57 38 61ZM64 52 53 57 62 61Z'},
 crown:{d:'M28 44 40 58 50 36 60 58 72 44 68 74H32Z'},
 wolf:{d:'M30 34 42 46H58L70 34 72 62 50 80 28 62Z',eyes:'M36 54 47 58 38 62ZM64 54 53 58 62 62ZM45 70H55L50 75Z'},
 crystal:{d:'M50 28 70 52 50 82 30 52Z'},
 serpent:{d:'M62 34C36 34 38 54 50 56 64 58 62 76 38 76',stroke:true},
 flame:{d:'M50 28C54 44 70 50 67 66 65 76 58 82 50 82 42 82 33 76 33 64 33 54 44 50 50 28Z'},
};
const mix=(hex:string,to:number,t:number)=>{const n=parseInt(hex.slice(1),16),c=[n>>16&255,n>>8&255,n&255].map(v=>Math.round(v+(to-v)*t));return '#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');};
export const metal=(hex:string)=>`linear-gradient(145deg,${mix(hex,255,.35)},${hex} 45%,${mix(hex,0,.45)})`;
export default function Emblem({emblem,size=96,label}:{emblem:E;size?:number;label?:string}){
 const s=SYMBOL[emblem.symbol],id=useId().replace(/:/g,''),frame=FRAME[emblem.frame];
 return <svg className="b3-emblem" data-primary={emblem.primary} viewBox="0 0 100 110" width={size} height={size*1.1} role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}>
  <defs>
   <linearGradient id={id+'g'} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={mix(emblem.primary,255,.4)}/><stop offset=".5" stopColor={emblem.primary}/><stop offset="1" stopColor={mix(emblem.primary,0,.5)}/></linearGradient>
   <clipPath id={id+'c'}><rect x="50" y="0" width="60" height="110"/></clipPath>
  </defs>
  <path d={frame} fill={`url(#${id}g)`} stroke={emblem.secondary} strokeWidth="4" strokeLinejoin="round"/>
  <path d={frame} transform="translate(50 55) scale(.8) translate(-50 -55)" fill="none" stroke={emblem.secondary} strokeOpacity=".45" strokeWidth="1.2" strokeLinejoin="round"/>
  {s.stroke?<path d={s.d} fill="none" stroke={emblem.secondary} strokeWidth="7" strokeLinecap="round"/>:<>
   <path d={s.d} fill={emblem.secondary} stroke={emblem.secondary} strokeWidth="2" strokeLinejoin="round"/>
   <path d={s.d} clipPath={`url(#${id}c)`} fill="#fff" fillOpacity=".24"/>
   {s.eyes&&<path d={s.eyes} fill="#0d111a"/>}</>}
 </svg>;
}
