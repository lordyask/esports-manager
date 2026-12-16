import {sha256} from '../../src/hash.ts';
import {validDraft,validOrganization} from './organization.ts';
import type {Draft,Organization} from './organization.ts';

export const SAVE_FORMAT='ttt-save',SAVE_SCHEMA=7;
/** Everything the player owns in Beta 3. Later increments add fields and bump the schema. */
export interface Data {draft:Draft|null;organization:Organization|null;}
export const emptyData=():Data=>({draft:null,organization:null});

export function encodeSave(data:Data,build:string):string {
 return JSON.stringify({format:SAVE_FORMAT,schema:SAVE_SCHEMA,build,digest:sha256(JSON.stringify(data)),data});
}
/** Throws a player-readable reason when the text is not a valid current-schema save. */
export function decodeSave(text:string):{data:Data;build:string} {
 let e:any;try{e=JSON.parse(text);}catch{throw new Error('Salvamento ilegível.');}
 if(e?.format!==SAVE_FORMAT)throw new Error('Formato de salvamento desconhecido.');
 if(e.schema!==SAVE_SCHEMA)throw new Error(`Salvamento de versão anterior (schema ${String(e.schema)}).`);
 if(e.digest!==sha256(JSON.stringify(e.data)))throw new Error('Salvamento incompleto ou modificado.');
 const d=e.data;
 if(!d||typeof d!=='object'||(d.draft!==null&&!validDraft(d.draft))||(d.organization!==null&&!validOrganization(d.organization)))throw new Error('Dados do salvamento inválidos.');
 if(d.organization&&d.draft)throw new Error('Dados do salvamento inconsistentes.');
 return {data:{draft:d.draft,organization:d.organization},build:String(e.build??'')};
}
