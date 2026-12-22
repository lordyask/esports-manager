import {MIN_CAREER_SCHEMA,decodeSave,emptyData,encodeSave} from './save.ts';
import type {Data} from './save.ts';

const STORE='save';
export type Loaded={status:'empty';revision:number;data:Data}|{status:'ok';revision:number;data:Data}|{status:'reset';revision:number;data:Data;reason:string};
interface Row {revision:number;text:string;}

export function openDb(name:string,idb:IDBFactory=globalThis.indexedDB):Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  if(!idb){reject(new Error('Este navegador não permite salvar o progresso.'));return;}
  const r=idb.open(name,1);
  r.onupgradeneeded=()=>{r.result.createObjectStore(STORE);};
  r.onsuccess=()=>resolve(r.result);
  r.onerror=()=>reject(new Error('Não foi possível abrir o armazenamento local.'));
  r.onblocked=()=>reject(new Error('Feche outras abas do jogo e tente novamente.'));
 });
}
const done=(t:IDBTransaction)=>new Promise<void>((resolve,reject)=>{t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error??new Error('Operação cancelada.'));});
const get=(s:IDBObjectStore,key:string)=>new Promise<Row|undefined>((resolve,reject)=>{const r=s.get(key);r.onsuccess=()=>resolve(r.result as Row|undefined);r.onerror=()=>reject(r.error);});

/** Loads the active save. An unreadable or old-schema save is parked under "rejected" and replaced by an empty career (informed reset). */
export async function load(db:IDBDatabase):Promise<Loaded>{
 const t=db.transaction(STORE,'readwrite'),s=t.objectStore(STORE),row=await get(s,'active');
 if(!row){await done(t);return {status:'empty',revision:0,data:emptyData()};}
 try{const {data}=decodeSave(row.text);
  if(JSON.parse(row.text).schema<MIN_CAREER_SCHEMA)throw new Error('carreira anterior ao sistema de patrocínios');await done(t);return {status:'ok',revision:row.revision,data};}
 catch(e){
  s.put(row,'rejected');s.delete('active');await done(t);
  return {status:'reset',revision:0,data:emptyData(),reason:e instanceof Error?e.message:String(e)};
 }
}
/** One transaction, compare-and-set on the revision: either the whole save is replaced or nothing is. */
export async function commit(db:IDBDatabase,data:Data,expected:number,build:string):Promise<number>{
 const text=encodeSave(data,build),t=db.transaction(STORE,'readwrite'),s=t.objectStore(STORE);
 const prior=await get(s,'active');
 if((prior?.revision??0)!==expected){t.abort();await done(t).catch(()=>{});throw new Error('Outra aba atualizou o progresso. Recarregue antes de continuar.');}
 s.put({revision:expected+1,text},'active');await done(t);return expected+1;
}
export async function reset(db:IDBDatabase):Promise<void>{
 const t=db.transaction(STORE,'readwrite');t.objectStore(STORE).clear();await done(t);
}
