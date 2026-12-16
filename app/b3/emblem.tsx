import {useId} from 'react';
import type {Emblem as E} from '../../lib/b3/organization';
// Frames and symbols are provisional vector drawings; final art replaces them later.
const FRAME:Record<string,string>={
 shield:'M50 4 92 20v36c0 26-22 42-42 50C30 98 8 82 8 56V20Z',
 hexagon:'M50 4 92 28v52l-42 26L8 80V28Z',
 circle:'M50 5a50 50 0 1 1 0 100A50 50 0 0 1 50 5Z',
};
// Symbols are simple, bold and readable at 38 px. `d` is filled (with a lighter right-hand facet), `line` is stroked,
// `cut` is a dark cut-out drawn on top. Provisional art: final illustrations replace these later.
const pts=(n:number,ro:number,ri:number)=>Array.from({length:n*2},(_,i)=>{const a=-Math.PI/2+i*Math.PI/n,r=i%2?ri:ro;return `${(50+r*Math.cos(a)).toFixed(1)} ${(56+r*Math.sin(a)).toFixed(1)}`;}).join(' ');
const starPath='M'+pts(5,30,13).split(' ').reduce((o:string[],v,i,arr)=>i%2?o:[...o,v+' '+arr[i+1]],[]).join('L')+'Z';
const claw=[26,46,66].map(x=>`M${x+10} 30 ${x+14} 56 ${x-6} 86 ${x-3} 58Z`).join('');
const SYMBOL:Record<string,{d?:string;line?:string;cut?:string}>={
 falcon:{d:'M22 32 50 52 78 32 70 64 50 86 30 64Z',cut:'M35 52 47 57 38 62ZM65 52 53 57 62 62Z'},
 crown:{d:'M25 74 22 40 38 54 50 30 62 54 78 40 75 74Z',cut:'M32 64H68V69H32Z'},
 wolf:{d:'M30 34 42 46H58L70 34 72 62 50 80 28 62Z',cut:'M36 54 47 58 38 62ZM64 54 53 58 62 62ZM45 70H55L50 75Z'},
 crystal:{d:'M36 30H64L77 48 50 84 23 48Z',cut:'M25 47H75L73 51H27ZM38 51 50 78 62 51 58 51 50 70 42 51Z'},
 serpent:{line:'M62 42C38 38 34 54 50 58 66 62 62 78 38 76',d:'M54 32 72 38 60 48Z',cut:'M61 38 66 40 62 43Z'},
 flame:{d:'M50 26C54 44 70 50 67 66 65 77 58 84 50 84 42 84 33 77 33 64 33 54 44 50 50 26Z',cut:'M50 58C53 65 58 67 57 73 56 78 53 80 50 80 47 80 43 78 43 73 43 67 48 65 50 58Z'},
 bolt:{d:'M57 26 33 58H48L41 86 69 50H54Z'},
 star:{d:starPath},
 claw:{d:claw},
 target:{line:'M50 32a24 24 0 1 0 .01 0ZM50 22V36M50 76V90M20 56H34M66 56H80',d:'M50 49a7 7 0 1 0 .01 0Z'},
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
  {s.line&&<path d={s.line} fill="none" stroke={emblem.secondary} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>}
  {s.d&&<><path d={s.d} fill={emblem.secondary} stroke={emblem.secondary} strokeWidth="2" strokeLinejoin="round"/>
   <path d={s.d} clipPath={`url(#${id}c)`} fill="#fff" fillOpacity=".24"/></>}
  {s.cut&&<path d={s.cut} fill="#0d111a" fillRule="evenodd"/>}
 </svg>;
}
