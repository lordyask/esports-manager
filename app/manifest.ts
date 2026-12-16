import type {MetadataRoute} from 'next';
import {experimental} from '../lib/local-environment';
export const dynamic='force-static';
export default function manifest():MetadataRoute.Manifest{
 const base=process.env.PAGES_BASE_PATH??'';
 return {
  id:`${base}/`,name:experimental?'TTT LAB — Beta 3.0 First Journey':'Towards The Top — Beta 3.0',short_name:experimental?'TTT LAB':'TTT',lang:'pt-BR',
  description:'Towards The Top: crie sua organização e conduza sua equipe de FPS tático.',
  start_url:`${base}/`,scope:`${base}/`,display:'standalone',
  background_color:'#0B0B10',theme_color:'#0B0B10',
  icons:[{src:`${base}/brand/icon-192.png`,sizes:'192x192',type:'image/png',purpose:'any'},
   {src:`${base}/brand/icon-512.png`,sizes:'512x512',type:'image/png',purpose:'any'},
   {src:`${base}/brand/icon-maskable-512.png`,sizes:'512x512',type:'image/png',purpose:'maskable'}],
 };
}
