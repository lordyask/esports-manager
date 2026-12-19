/** Master calendar of the First Journey (Regulamento competitivo v1.0, 19/12/2026). Data only: no game state lives here. */
export const START='2027-01-01',DAYS=71;
export type EventKind='career'|'prep'|'challenger'|'confirmation'|'pause'|'masters'|'community'|'cash'|'payment'|'review';
export type Category='Competição'|'Treinamento'|'Finanças'|'Carreira';
/** official: 'all' = every organization plays (blocks the day until resolved); 'qualified' = only organizations still alive. */
export interface CalEvent {id:string;day:number;to:number;kind:EventKind;cat:Category;title:string;detail:string;official?:'all'|'qualified';optional?:boolean;experimental?:boolean;notify?:boolean;}
export const dateOf=(day:number)=>new Date(Date.UTC(2027,0,day)).toISOString().slice(0,10);
export const dayOf=(iso:string)=>Math.round((Date.parse(iso)-Date.parse(START))/864e5)+1;
export const dm=(day:number)=>{const s=dateOf(day);return `${s.slice(8,10)}/${s.slice(5,7)}`;};
const D=(d:number,m:number)=>dayOf(`2027-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`);
const ev=(id:string,from:number,to:number,kind:EventKind,cat:Category,title:string,detail:string,o:Partial<CalEvent>={}):CalEvent=>({id,day:from,to,kind,cat,title,detail,...o});

const ROUNDS=[15,18,21,24,27].map(d=>D(d,1));
const MR=[D(7,2),D(14,2),D(21,2)];
export const CALENDAR:readonly CalEvent[]=[
 ev('fundacao',D(1,1),D(1,1),'career','Carreira','Fundação','A organização é fundada e a First Journey começa.',{notify:true}),
 ev('contratacao',D(2,1),D(2,1),'career','Carreira','Contratação','Início dos contratos do elenco fundador.'),
 ev('orientacao',D(3,1),D(3,1),'career','Carreira','Orientação','Conheça a Central de Comando.'),
 ev('prep-inicial',D(4,1),D(14,1),'prep','Treinamento','Preparação','Placement e atividades elegíveis (em desenvolvimento).'),
 ...ROUNDS.map((d,i)=>ev(`challenger-${i+1}`,d,d,'challenger','Competição',`Challenger League · Rodada ${i+1}`,'Turno único da sua conferência. Série oficial.',{official:'all',notify:true})),
 ev('confirmacao',D(28,1),D(28,1),'confirmation','Competição','Confirmação das classificações','Top 3 de cada conferência vai à Masters. 4º a 6º vão à Rivals.',{notify:true}),
 ev('pausa',D(28,1),D(6,2),'pause','Treinamento','Preparação interconferência','Dez dias sem partidas oficiais.'),
 ev('pag-1',D(31,1),D(31,1),'payment','Finanças','Pagamento de salários','Folha de janeiro (30/31).'),
 ...MR.map((d,i)=>ev(`mr-${i+1}`,d,d,'masters','Competição',`Masters e Rivals · Rodada ${i+1}`,'Fase inicial interconferência. Cada organização disputa um dos dois eventos.',{official:'all',notify:true})),
 ev('community-ins',D(2,2),D(7,2),'community','Competição','Inscrição da Community Cup','Janela candidata, opcional (em desenvolvimento).',{optional:true,experimental:true}),
 ev('community-1',D(9,2),D(9,2),'community','Competição','Community Cup · fase inicial','Torneio opcional, eliminação simples (em desenvolvimento).',{optional:true,experimental:true}),
 ev('community-sf',D(11,2),D(11,2),'community','Competição','Community Cup · semifinais','Torneio opcional (em desenvolvimento).',{optional:true,experimental:true}),
 ev('community-f',D(12,2),D(12,2),'community','Competição','Community Cup · final','Torneio opcional (em desenvolvimento).',{optional:true,experimental:true}),
 ev('prep-mr',D(15,2),D(20,2),'prep','Treinamento','Preparação','Atividades elegíveis (em desenvolvimento).'),
 ev('cash-ins',D(16,2),D(21,2),'cash','Competição','Inscrição da Cash Cup','Janela candidata, opcional (em desenvolvimento).',{optional:true,experimental:true}),
 ...[23,24,26].map((d,i)=>ev(`cash-g${i+1}`,D(d,2),D(d,2),'cash','Competição',`Cash Cup · grupos, rodada ${i+1}`,'Torneio opcional (em desenvolvimento).',{optional:true,experimental:true})),
 ev('pag-2',D(28,2),D(28,2),'payment','Finanças','Pagamento de salários','Folha de fevereiro, mês cheio.'),
 ev('cash-sf',D(28,2),D(28,2),'cash','Competição','Cash Cup · semifinais','Torneio opcional (em desenvolvimento).',{optional:true,experimental:true}),
 ev('cash-f',D(2,3),D(2,3),'cash','Competição','Cash Cup · final','Torneio opcional (em desenvolvimento).',{optional:true,experimental:true}),
 ev('mr-sf',D(4,3),D(4,3),'masters','Competição','Masters e Rivals · semifinais','Top 4 de cada evento. 1º×4º e 2º×3º.',{official:'qualified',notify:true}),
 ev('mr-f',D(7,3),D(7,3),'masters','Competição','Masters e Rivals · finais','Vencedores das semifinais.',{official:'qualified',notify:true}),
 ev('balanco',D(8,3),D(11,3),'career','Carreira','Balanço','Preparação do encerramento.'),
 ev('review',D(12,3),D(12,3),'review','Carreira','Journey Review','Encerramento da First Journey e liquidação salarial proporcional (12/31).',{notify:true}),
 ev('pag-3',D(12,3),D(12,3),'payment','Finanças','Pagamento final de salários','Parcela proporcional de março (12/31).'),
];
export const eventsOn=(day:number)=>CALENDAR.filter(e=>e.day<=day&&day<=e.to);
export const startsOn=(day:number)=>CALENDAR.filter(e=>e.day===day);
/** Official series that every organization must play on this day, if any. */
export const officialOn=(day:number)=>CALENDAR.find(e=>e.official==='all'&&e.day===day)??null;
export const officialDays=()=>CALENDAR.filter(e=>e.official).map(e=>e.day);
export const nextOfficial=(from:number)=>CALENDAR.filter(e=>e.official&&e.day>=from).sort((a,b)=>a.day-b.day)[0]??null;
