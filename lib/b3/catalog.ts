import raw from '../../data/b3/catalog.json' with {type:'json'};
import {validateCatalog} from './athletes.ts';
import type {Athlete,Catalog} from './athletes.ts';

/** Active catalog. data/b3/catalog.json is PROVISIONAL (not homologated) until the official catalog replaces it. */
export const CATALOG=raw as unknown as Catalog;
validateCatalog(CATALOG);
export const ATHLETES:ReadonlyMap<string,Athlete>=new Map(CATALOG.athletes.map(a=>[a.id,a]));
export const athleteById=(id:string)=>ATHLETES.get(id);
