import {ATTRIBUTES} from './athletes.ts';
/** INC-03: Treinamento, apenas estrutura. Nenhum modo altera atributos, OVR, estamina ou finanças nesta versão. */
export type ModeId='ranked'|'agentes'|'scrim'|'amistoso'|'atributos'|'descanso';
export interface Mode {id:ModeId;label:string;lead:string;needs:'opponent'|'agent'|'attribute'|'rest'|'none';}
export const MODES:readonly Mode[]=[
 {id:'ranked',label:'Ranked',lead:'Partidas ranqueadas para a equipe ganhar ritmo.',needs:'none'},
 {id:'agentes',label:'Treinamento de agentes',lead:'Escolha um atleta e o agente que ele vai praticar.',needs:'agent'},
 {id:'scrim',label:'Scrim',lead:'Treino fechado contra outra organização da conferência.',needs:'opponent'},
 {id:'amistoso',label:'Amistoso',lead:'Partida amistosa contra outra organização da conferência.',needs:'opponent'},
 {id:'atributos',label:'Treinamento de atributos',lead:'Defina o foco da equipe em um atributo e os atletas envolvidos.',needs:'attribute'},
 {id:'descanso',label:'Descanso da equipe',lead:'Planeje a recuperação do elenco.',needs:'rest'},
];
export const REST_LEVELS=['Leve','Completo'] as const;
export interface Plan {mode:ModeId;athletes:string[];target?:string;}
/** Which modes can register a plan today. Ranked, Scrim and Amistoso need the match simulation, which does not exist yet. */
export const REGISTERABLE:readonly ModeId[]=['agentes','atributos','descanso'];
export function planProblem(p:Plan):string|null{
 const m=MODES.find(x=>x.id===p.mode);
 if(!m)return 'Modo desconhecido.';
 if(!REGISTERABLE.includes(p.mode))return 'Este modo depende das partidas, que ainda estão em desenvolvimento.';
 if(!p.athletes.length)return 'Selecione ao menos um atleta.';
 if(new Set(p.athletes).size!==p.athletes.length)return 'Atleta repetido.';
 if(m.needs==='attribute'&&!(ATTRIBUTES as readonly string[]).includes(p.target??''))return 'Escolha o atributo de foco.';
 if(m.needs==='agent'&&(p.athletes.length!==1||!p.target))return 'Escolha um atleta e um agente.';
 if(m.needs==='rest'&&!(REST_LEVELS as readonly string[]).includes(p.target??''))return 'Escolha o nível de descanso.';
 return null;
}
