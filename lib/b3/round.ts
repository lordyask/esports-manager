/**
 * Plays the official series of one day. A club plays at most one series a day, so the series are independent: each one starts
 * from the same squads and only its ten athletes come back changed. The result does not depend on the order or on the number
 * of workers.
 */
import {playOfficial,squad} from './series.ts';
import {REPERTORY} from './repertory.ts';
import type {AnyFixture} from './circuit.ts';
import type {Condition} from './condition.ts';
import type {Organization} from './organization.ts';

export type Outcome=ReturnType<typeof playOfficial<AnyFixture>>;
export type Runner=(fixture:AnyFixture,condition:Condition)=>Promise<Outcome>;
export const inPage=(org:Organization,roster:readonly string[]):Runner=>async(f,condition)=>playOfficial(f,org,roster,REPERTORY,condition);

export async function playRound(fixtures:readonly AnyFixture[],start:Condition,org:Organization,roster:readonly string[],lanes:readonly Runner[],onDone:(done:number)=>void=()=>{}):Promise<{results:Outcome['result'][];condition:Condition}>{
 const clubs=fixtures.flatMap(f=>[f.a,f.b]);if(new Set(clubs).size!==clubs.length)throw new Error('Um clube não pode jogar duas séries no mesmo dia.');
 const out:Outcome[]=Array(fixtures.length);let next=0,done=0;
 await Promise.all(lanes.map(async run=>{while(next<fixtures.length){const i=next++;out[i]=await run(fixtures[i],start);onDone(++done);}}));
 const athletes={...start.athletes};
 fixtures.forEach((f,i)=>{for(const a of [...squad(f.a,org,roster),...squad(f.b,org,roster)])athletes[a.id]=out[i].condition.athletes[a.id];});
 return {results:out.map(o=>o.result),condition:{...start,athletes}};
}
