// Builds the PROVISIONAL Beta 3 athlete catalog (TTT-INC-02, passo 1). Deterministic; not homologated.
// Reuses compatible athletes from the Beta 2 data (b80d12e: 24 free + 35 of seven opponents) and generates the rest.
// The official catalog (P01.D02, CAT-01..04) replaces data/b3/catalog.json; lib/b3/athletes.ts validates whichever file is present.
import fs from 'node:fs';
import {COUNTRIES} from '../lib/b3/countries.ts';
import {FOUNDERS} from '../lib/b3/organization.ts';

const ROLES=['Entry','Second Entry','Support','Anchor','Lurker','Main OP'];
let seed=20270101;
const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const int=(a,b)=>a+Math.floor(rnd()*(b-a+1));
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=int(0,i);[a[i],a[j]]=[a[j],a[i]];}return a;};
const pick=a=>a[int(0,a.length-1)];
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;

// ---- legacy ----
const cat=JSON.parse(fs.readFileSync('data/catalog.json','utf8')),opp=JSON.parse(fs.readFileSync('data/opponents.json','utf8'));
const SIX=['Entry','Second','Support','Anchor','Lurker','Main OP'],map=r=>r==='Second'?'Second Entry':r;
const legacy=[];
for(const p of cat.players){
 const igl=p.style==='IGL',role=igl?SIX.reduce((b,k)=>p.apt[k]>p.apt[b]?k:b,SIX[0]):p.style;
 legacy.push({legacy:p.id,nick:p.name,country:p.country,attrs:p.attrs,potential:p.potential,role:map(role),igl});
}
for(const t of opp.teams)for(const p of t.players)legacy.push({legacy:p.id,nick:p.name,country:p.country,attrs:p.attrs,potential:p.potential,role:map(p.role),igl:!!p.igl});
const compatible=legacy.filter(a=>mean(a.attrs)<80);   // D02.4: no 80+ in this cut
const dropped=legacy.length-compatible.length;

// ---- slots ----
const slots=[];
// clubs: NIGHTFALL (both) = five roles without Main OP; the 10 others rotate the missing role.
let rot=0;
for(const f of FOUNDERS){
 let roles;
 if(f.name==='NIGHTFALL')roles=ROLES.filter(r=>r!=='Main OP');
 else{const miss=ROLES[rot%6];rot++;roles=ROLES.filter(r=>r!==miss);}
 roles.forEach(r=>slots.push({group:f.slot,role:r}));
}
for(const r of ROLES)for(let k=0;k<(r==='Main OP'?5:4);k++)slots.push({group:'free',role:r});
if(slots.length!==85)throw new Error('slots '+slots.length);
const demand=Object.fromEntries(ROLES.map(r=>[r,slots.filter(s=>s.role===r).length]));

// ---- legacy per role, re-roling surplus (CAT-00 audit) ----
const byRole=Object.fromEntries(ROLES.map(r=>[r,[]]));
for(const a of compatible)byRole[a.role].push(a);
const rerole=[];
for(const r of ROLES)while(byRole[r].length>demand[r]){const a=byRole[r].pop();rerole.push({legacy:a.legacy,from:r});a.rerole=r;
 const target=ROLES.reduce((b,k)=>demand[k]-byRole[k].length>demand[b]-byRole[b].length?k:b,ROLES[0]);a.role=target;byRole[target].push(a);}

// ---- generated athletes ----
const W={Entry:[12,10,-2,-4,-8,-4,-2,-2],'Second Entry':[8,4,4,0,-4,2,-6,-8],Support:[-8,-4,0,4,12,6,2,-12],Anchor:[-4,-8,12,4,2,-2,8,-12],Lurker:[2,8,4,10,-6,-12,0,-6],'Main OP':[14,0,4,0,-6,-6,-4,-2]};
const need=ROLES.flatMap(r=>Array(demand[r]-byRole[r].length).fill(r));
const total=need.length;           // generated count
const targets=shuffle([...Array(total)].map((_,i)=>i<Math.round(total*0.7)?60+(i%10):70+(i%8)));
const NICKS=shuffle(['Kryo','Zeno','Tarsis','Ombra','Quark','Brisa','Hexa','Rumo','Cinder','Tundra','Valk','Moxie','Ripa','Sable','Kilo','Fenda','Prisma','Arco','Torvo','Nexo','Lince','Mirra','Zulu','Brasa','Cobalto','Ecos','Faro','Gelo','Ibis','Juba','Korvo','Lasso','Magno','Nodo','Ocre'].filter(n=>!compatible.some(a=>a.nick.toLowerCase()===n.toLowerCase())));
const NAMES={
 es:{f:['Mateo','Santiago','Diego','Joaquín','Emilio','Andrés','Rodrigo','Camilo','Sebastián','Facundo','Tomás','Gonzalo'],l:['Fernández','Rojas','Torres','Vargas','Molina','Herrera','Castro','Ríos','Navarro','Peña','Salazar','Ibarra']},
 pt:{f:['Lucas','Gabriel','Rafael','Mateus','Henrique','Thiago','Bruno','Caio','Vinícius','Davi','Leandro','Otávio'],l:['Almeida','Souza','Ribeiro','Carvalho','Monteiro','Teixeira','Barros','Lacerda','Pacheco','Moura','Cardoso','Freitas']},
 en:{f:['Jordan','Marcus','Tyler','Evan','Caleb','Dylan','Wesley','Nolan','Owen','Elijah','Colin','Reed'],l:['Walker','Brooks','Hayes','Mitchell','Foster','Sullivan','Bennett','Hughes','Coleman','Dawson','Ellis','Parker']},
 fr:{f:['Jean','Wilson','Stanley','Mickaël','Dorian','Kervens','Fabrice','Yves','Rodney','Samuel','Jovany','Marc'],l:['Pierre','Joseph','Baptiste','Charles','Jérôme','Étienne','Laurent','Désir','Paul','Saint-Fleur','Moïse','Augustin']}};
const lang=iso=>iso==='BR'?'pt':['US','CA','JM'].includes(iso)?'en':iso==='HT'?'fr':'es';
const used=new Set();
const fullName=iso=>{const p=NAMES[lang(iso)];for(let i=0;i<200;i++){const n=`${pick(p.f)} ${pick(p.l)}`;if(!used.has(n)){used.add(n);return n;}}throw new Error('names');};
function makeAttrs(role,T,igl){
 const w=[...W[role]];if(igl){w[5]+=6;w[3]+=4;w[0]-=5;w[1]-=5;}
 const a=w.map(x=>Math.round(T+x+int(-3,3)));
 let diff=8*T-a.reduce((x,y)=>x+y,0);
 while(diff!==0){const i=int(0,7),s=diff>0?1:-1;if(a[i]+s>=1&&a[i]+s<=100){a[i]+=s;diff-=s;}}
 return a;
}
const gen=[];
need.forEach((role,i)=>{
 const T=targets[i],c=pick(COUNTRIES),igl=false;
 gen.push({legacy:null,nick:NICKS[i],country:c.name,iso:c.iso,attrs:makeAttrs(role,T,igl),potential:Math.min(95,T+int(6,26)),role,igl});
});
for(const a of compatible){const c=COUNTRIES.find(x=>x.name===a.country);if(!c)throw new Error('country '+a.country);a.iso=c.iso;}

// ---- assemble per role, random but deterministic placement ----
const pool=Object.fromEntries(ROLES.map(r=>[r,shuffle([...byRole[r],...gen.filter(g=>g.role===r)])]));
const placed=[];
for(const r of ROLES){const sl=shuffle(slots.filter(s=>s.role===r));sl.forEach((s,i)=>placed.push({slot:s,a:pool[r][i]}));}
// IGL responsibility: one per club that has none, and a few in the free pool (reference only, no rigid composition)
const clubsMap=Object.fromEntries(FOUNDERS.map(f=>[f.slot,[]]));const free=[];
for(const p of placed)(p.slot.group==='free'?free:clubsMap[p.slot.group]).push(p.a);
for(const [slot,list] of Object.entries(clubsMap))if(!list.some(a=>a.igl)){const a=list.filter(x=>!x.legacy).sort(()=>rnd()-.5)[0]??list[0];a.igl=true;a.attrs=a.attrs.map((v,i)=>v);}
let iglFree=free.filter(a=>a.igl).length;
for(const a of shuffle(free)){if(iglFree>=6)break;if(!a.igl&&!a.legacy){a.igl=true;iglFree++;}}

// ---- ids, age, name ----
const athletes=[];let n=0;
const out=(a,group)=>{n++;const id='ATH-'+String(n).padStart(3,'0');
 athletes.push({id,nick:a.nick,name:fullName(a.iso),country:a.country,iso:a.iso,age:int(18,32),attrs:a.attrs,potential:Math.max(a.potential,Math.ceil(mean(a.attrs))),role:a.role,igl:a.igl,...(a.legacy?{legacy:a.legacy}:{})});return id;};
const clubs={};for(const f of FOUNDERS)clubs[f.slot]=clubsMap[f.slot].map(a=>out(a));
const freeIds=free.map(a=>out(a));
const doc={id:'prov-1',provisional:true,label:'Catálogo provisório - não homologado',note:'Gerado por scripts/b3-catalog.mjs a partir do catálogo legado (b80d12e) e de registros gerados. Será substituído pelo catálogo oficial (P01.D02).',athletes,clubs,free:freeIds};
fs.writeFileSync('data/b3/catalog.json',JSON.stringify(doc,null,1)+'\n');
const ovr=a=>mean(a.attrs),band=x=>x<50?'40-49':x<60?'50-59':x<70?'60-69':x<80?'70-79':'80+';
console.log('athletes',athletes.length,'legacy reused',compatible.length,'dropped(80+)',dropped,'rerole',rerole.length,'generated',gen.length);
const cnt={};for(const a of athletes){const b=band(ovr(a));cnt[b]=(cnt[b]||0)+1;}console.log(cnt);
const rc={};for(const a of athletes)rc[a.role]=(rc[a.role]||0)+1;console.log(rc,'igl',athletes.filter(a=>a.igl).length);
