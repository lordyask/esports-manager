/** Approved founding emblems (FJ-VIS-001 to 011), 256 px copies of the archived 1024 px files. Commercial name check still open. */
const TAGS=['NTF','DSG','WRG','JGR','SVF','CWK','RKN','ALT','BKW','EQX','VLC'];
const BASE=process.env.NEXT_PUBLIC_BASE_PATH??'';
export const hasLogo=(tag:string)=>TAGS.includes(tag);
export default function TeamLogo({tag,size,label}:{tag:string;size:number;label?:string}){
 return <img className="u-mono" src={`${BASE}/brand/teams/${tag}.webp`} width={size} height={size} alt={label??''} style={{objectFit:'contain',flex:'none'}}/>;
}
