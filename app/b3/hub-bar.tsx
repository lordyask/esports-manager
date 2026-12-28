'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {RefObject} from 'react';
import {HUB,PROFILE_KEY,SNAPSHOT_KEY,parseProfile,publish} from '../../lib/hub';

interface Input{ready:boolean;db:RefObject<IDBDatabase|null>;queue:RefObject<Promise<void>>;unsaved:RefObject<boolean>;wasReset:RefObject<boolean>;version:string;environment:string;key:(name:string)=>string;changes:readonly unknown[];}
/** Publishes the career summary after each persisted change and handles the way back. Does nothing without HUB. */
export function useHub({ready,db,queue,unsaved,wasReset,version,environment,key,changes}:Input){
 const [nickname,setNickname]=useState<string|null>(null),[error,setError]=useState(''),chain=useRef<Promise<unknown>>(Promise.resolve());
 const send=useCallback(()=>{
  const job=chain.current.catch(()=>{}).then(async()=>{
   await queue.current;
   await publish(db.current!,{storage:localStorage,gameVersion:version,environment,key:key(SNAPSHOT_KEY),now:()=>new Date().toISOString(),newId:()=>crypto.randomUUID()},wasReset.current);
  });
  chain.current=job;return job;
 },[db,queue,wasReset,version,environment,key]);
 useEffect(()=>{
  if(!HUB||!ready)return;
  try{setNickname(parseProfile(localStorage.getItem(PROFILE_KEY))?.nickname??null);}catch{/* storage blocked */}
  // A failed summary never blocks the game; the next change or exit publishes it again.
  send().catch(()=>{});
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[ready,send,...changes]);
 const leave=useCallback(async()=>{
  setError('');
  await queue.current;
  if(unsaved.current){setError('A última alteração não foi salva. Tente a ação novamente antes de sair.');return;}
  // The save is already on disk; a summary that cannot be written is rebuilt the next time the game opens.
  await send().catch(()=>{});
  window.location.assign(HUB!);
 },[queue,unsaved,send]);
 return {nickname,error,leave};
}

export default function HubBar({nickname,error,leave,busy}:{nickname:string|null;error:string;leave:()=>Promise<void>;busy:boolean}){
 const [asking,setAsking]=useState(false),[leaving,setLeaving]=useState(false);
 const go=async()=>{setLeaving(true);await leave();setLeaving(false);};
 return <nav className="b3-hub" aria-label="Central NEXUS">
  {!asking?<button className="b3-link" disabled={busy} onClick={()=>setAsking(true)}>← Central NEXUS</button>:
   <span role="group" aria-label="Sair para a Central"><button className="b3-secondary" disabled={leaving} onClick={()=>setAsking(false)}>Continuar no jogo</button> <button className="b3-primary" disabled={busy||leaving} onClick={()=>void go()}>{leaving?'Salvando…':'Salvar e sair'}</button></span>}
  {nickname&&<span className="b3-muted">Gestor: {nickname}</span>}
  {error&&<span className="b3-err" role="alert">{error}</span>}
 </nav>;
}
