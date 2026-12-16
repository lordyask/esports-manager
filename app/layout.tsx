import type {Metadata,Viewport} from 'next';
import {experimental,labBuild,labTitle} from '../lib/local-environment';
import './lab-banner.css';
import './globals.css';
import localFont from 'next/font/local';
const exo=localFont({src:[{path:'./fonts/exo-2-400.ttf',weight:'400'},{path:'./fonts/exo-2-500.ttf',weight:'500'},{path:'./fonts/exo-2-600.ttf',weight:'600'},{path:'./fonts/exo-2-700.ttf',weight:'700'}],variable:'--font-exo',display:'swap'});
const orbitron=localFont({src:[{path:'./fonts/orbitron-500.ttf',weight:'500'},{path:'./fonts/orbitron-600.ttf',weight:'600'},{path:'./fonts/orbitron-700.ttf',weight:'700'}],variable:'--font-orbitron',display:'swap'});
const base=process.env.PAGES_BASE_PATH??'';
export const metadata:Metadata={
 title:labTitle('Towards The Top — Beta 3.0 First Journey'),
 ...(experimental?{robots:{index:false,follow:false}}:{}),
 description:'Towards The Top: crie sua organização e conduza uma equipe de FPS tático rumo ao topo. Beta com salvamento local.',
 applicationName:experimental?'TTT LAB':'TTT',
 manifest:`${base}/manifest.webmanifest`,
 icons:{icon:[{url:`${base}/favicon.svg`,type:'image/svg+xml'},{url:`${base}/favicon.ico`,sizes:'32x32',type:'image/x-icon'}],apple:[{url:`${base}/apple-touch-icon.png`,sizes:'180x180',type:'image/png'}]},
 appleWebApp:{capable:true,title:experimental?'TTT LAB':'TTT',statusBarStyle:'black-translucent'},
};
export const viewport:Viewport={themeColor:'#0B0B0D'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="pt-BR" className={`${exo.variable} ${orbitron.variable}`}><body>{experimental&&<div className="lab-banner" role="status"><strong>TTT LAB</strong> · ambiente experimental · build {labBuild} · dados separados da Beta pública e sujeitos a reset</div>}{children}</body></html>;}
