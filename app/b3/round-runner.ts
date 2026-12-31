import type {AnyFixture} from '../../lib/b3/circuit';
import type {Condition} from '../../lib/b3/condition';
import type {Organization} from '../../lib/b3/organization';
import type {Outcome,Runner} from '../../lib/b3/round';

/** Plays the series of the day in up to four background workers, keeping the screen free. Without workers, plays in the page. */
export async function playOfficialRound(fixtures:readonly AnyFixture[],start:Condition,org:Organization,roster:readonly string[],onDone:(done:number,total:number)=>void){
 const {playRound,inPage}=await import('../../lib/b3/round'),workers:Worker[]=[],page=inPage(org,roster);
 const inWorker=(w:Worker):Runner=>(fixture,condition)=>new Promise<Outcome>((resolve,reject)=>{
  w.onmessage=(e:MessageEvent<{ok?:Outcome;error?:string}>)=>e.data.ok?resolve(e.data.ok):reject(new Error(e.data.error));
  // The file of the worker could not run (old browser, blocked download): the same series is played in the page.
  w.onerror=e=>{e.preventDefault();page(fixture,condition).then(resolve,reject);};
  w.postMessage({fixture,org,roster:[...roster],condition});
 });
 const slow:Runner=async(f,c)=>{await new Promise(r=>setTimeout(r,30));return page(f,c);};
 try{
  const lanes=Math.min(4,fixtures.length,Math.max(1,(navigator.hardwareConcurrency||2)-1));
  try{for(let i=0;i<lanes;i++)workers.push(new Worker(new URL('../../lib/b3/round-worker.ts',import.meta.url)));}catch{/* the page plays them */}
  onDone(0,fixtures.length);
  return await playRound(fixtures,start,org,roster,workers.length?workers.map(inWorker):[slow],n=>onDone(n,fixtures.length));
 }finally{for(const w of workers)w.terminate();}
}
