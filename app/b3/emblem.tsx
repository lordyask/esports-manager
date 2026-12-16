import type {Emblem as E} from '../../lib/b3/organization';
// Frames and symbols are provisional vector drawings (Falcão, Coroa, Lobo, Cristal, Serpente, Chama); final art replaces them later.
const FRAME:Record<string,string>={
 shield:'M50 4 92 20v36c0 26-22 42-42 50C30 98 8 82 8 56V20Z',
 hexagon:'M50 4 92 28v52l-42 26L8 80V28Z',
 circle:'M50 5a50 50 0 1 1 0 100A50 50 0 0 1 50 5Z',
};
const SYMBOL:Record<string,{d:string;stroke?:boolean}>={
 falcon:{d:'M50 28 76 64 58 57 50 82 42 57 24 64Z'},
 crown:{d:'M28 44 40 58 50 36 60 58 72 44 68 74H32Z'},
 wolf:{d:'M30 34 42 46H58L70 34 72 62 50 80 28 62Z'},
 crystal:{d:'M50 28 70 52 50 82 30 52Z'},
 serpent:{d:'M62 34C36 34 38 54 50 56 64 58 62 76 38 76',stroke:true},
 flame:{d:'M50 28C54 44 70 50 67 66 65 76 58 82 50 82 42 82 33 76 33 64 33 54 44 50 50 28Z'},
};
export default function Emblem({emblem,size=96,label}:{emblem:E;size?:number;label?:string}){
 const s=SYMBOL[emblem.symbol];
 return <svg className="b3-emblem" viewBox="0 0 100 110" width={size} height={size*1.1} role={label?'img':undefined} aria-label={label} aria-hidden={label?undefined:true}>
  <path d={FRAME[emblem.frame]} fill={emblem.primary} stroke={emblem.secondary} strokeWidth="3.5" strokeLinejoin="round"/>
  {s.stroke?<path d={s.d} fill="none" stroke={emblem.secondary} strokeWidth="7" strokeLinecap="round"/>:<path d={s.d} fill={emblem.secondary} stroke={emblem.secondary} strokeWidth="2" strokeLinejoin="round"/>}
 </svg>;
}
