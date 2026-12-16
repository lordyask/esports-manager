// 35 sovereign states of the Americas, split by the approved conference geography (D01.3, UNI-002 v0.2).
// The country determines the conference; there is no nationality bonus.
export type Conference='north'|'south';
export interface Country {id:string;name:string;iso:string;conference:Conference;}
export const CONFERENCES:Record<Conference,{name:string;region:string}>={
 north:{name:'North',region:'América do Norte, Central e Caribe'},
 south:{name:'South',region:'América do Sul'},
};
const n=(id:string,name:string,iso:string):Country=>({id,name,iso,conference:'north'});
const s=(id:string,name:string,iso:string):Country=>({id,name,iso,conference:'south'});
export const COUNTRIES:readonly Country[]=[
 n('us','Estados Unidos','US'),n('ca','Canadá','CA'),n('mx','México','MX'),n('cr','Costa Rica','CR'),n('pa','Panamá','PA'),
 n('gt','Guatemala','GT'),n('bz','Belize','BZ'),n('hn','Honduras','HN'),n('sv','El Salvador','SV'),n('ni','Nicarágua','NI'),
 n('cu','Cuba','CU'),n('jm','Jamaica','JM'),n('ht','Haiti','HT'),n('do','República Dominicana','DO'),n('bs','Bahamas','BS'),
 n('bb','Barbados','BB'),n('tt','Trinidad e Tobago','TT'),n('dm','Dominica','DM'),n('gd','Granada','GD'),n('lc','Santa Lúcia','LC'),
 n('ag','Antígua e Barbuda','AG'),n('kn','São Cristóvão e Névis','KN'),n('vc','São Vicente e Granadinas','VC'),
 s('br','Brasil','BR'),s('ar','Argentina','AR'),s('cl','Chile','CL'),s('co','Colômbia','CO'),s('pe','Peru','PE'),
 s('uy','Uruguai','UY'),s('ec','Equador','EC'),s('py','Paraguai','PY'),s('bo','Bolívia','BO'),s('ve','Venezuela','VE'),
 s('gy','Guiana','GY'),s('sr','Suriname','SR'),
];
export const countryById=(id:string)=>COUNTRIES.find(c=>c.id===id);
export const countriesOf=(conference:Conference)=>COUNTRIES.filter(c=>c.conference===conference);
