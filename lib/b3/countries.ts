// 22 countries of the Americas (12 North, 10 South), split by the approved conference geography (D01.3, UNI-002 v0.2).
// Reduced from 35 on 16/12/2026 by the Game Director; the rest can be added later by appending entries.
// The country determines the conference; there is no nationality bonus.
export type Conference='north'|'south';
export interface Country {id:string;name:string;iso:string;conference:Conference;}
/** Flag emoji from the ISO code (regional indicators). Some systems, e.g. Windows, show the two letters instead. */
export const flag=(iso:string)=>String.fromCodePoint(...[...iso.toUpperCase()].map(c=>127397+c.charCodeAt(0)));
export const CONFERENCES:Record<Conference,{name:string;region:string}>={
 north:{name:'North',region:'América do Norte, Central e Caribe'},
 south:{name:'South',region:'América do Sul'},
};
const n=(id:string,name:string,iso:string):Country=>({id,name,iso,conference:'north'});
const s=(id:string,name:string,iso:string):Country=>({id,name,iso,conference:'south'});
export const COUNTRIES:readonly Country[]=[
 n('us','Estados Unidos','US'),n('ca','Canadá','CA'),n('mx','México','MX'),n('cr','Costa Rica','CR'),n('pa','Panamá','PA'),
 n('gt','Guatemala','GT'),n('hn','Honduras','HN'),n('sv','El Salvador','SV'),
 n('cu','Cuba','CU'),n('jm','Jamaica','JM'),n('ht','Haiti','HT'),n('do','República Dominicana','DO'),
 s('br','Brasil','BR'),s('ar','Argentina','AR'),s('cl','Chile','CL'),s('co','Colômbia','CO'),s('pe','Peru','PE'),
 s('uy','Uruguai','UY'),s('ec','Equador','EC'),s('py','Paraguai','PY'),s('bo','Bolívia','BO'),s('ve','Venezuela','VE'),
];
export const countryById=(id:string)=>COUNTRIES.find(c=>c.id===id);
export const countriesOf=(conference:Conference)=>COUNTRIES.filter(c=>c.conference===conference);
