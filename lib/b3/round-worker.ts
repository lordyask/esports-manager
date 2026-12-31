import {REPERTORY} from './repertory.ts';
import {playOfficial} from './series.ts';
import type {AnyFixture} from './circuit.ts';
import type {Condition} from './condition.ts';
import type {Organization} from './organization.ts';
/** Plays one official series outside the screen thread. Same function and inputs as in the page, so the same result. */
globalThis.onmessage=(e:MessageEvent<{fixture:AnyFixture;org:Organization;roster:string[];condition:Condition}>)=>{
 const {fixture,org,roster,condition}=e.data;
 try{globalThis.postMessage({ok:playOfficial(fixture,org,roster,REPERTORY,condition)});}
 catch(error){globalThis.postMessage({error:error instanceof Error?error.message:String(error)});}
};
