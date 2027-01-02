import {ATTRIBUTES} from './athletes.ts';

/** What each attribute does in the current engine (src/combat.ts, src/simulation.ts). Read-only reference text for the athlete detail sheet.
 *  The duel weights are locked to the engine by test/b3-scout.test.ts; the other uses were read from the engine source (motors r2 and r3, src/motor-r2.ts and src/motor-r3.ts) on 01/01/2027 and must be reviewed if the engine changes. */
export const DUEL_WEIGHTS=[45,15,25,15,0,0,0,0] as const;                 // professionalScore default weights
export const ENTRY_WEIGHTS=[0,0,25,20,30,25,0,0] as const;                // tactical "entry" score
export const RETAKE_WEIGHTS=[0,0,0,30,25,25,20,0] as const;               // tactical "retake" score
export const LEADERSHIP_WEIGHTS=[0,0,0,35,0,30,20,15] as const;           // who leads the team (IGL ranking)

export type Importance='Alta'|'Média'|'Baixa'|'Situacional';
export interface AttributeInfo {index:number;name:string;short:string;meaning:string;duel:number;importance:Importance;uses:string[];}

const importance=(w:number):Importance=>w>=25?'Alta':w>=15?'Média':w>0?'Baixa':'Situacional';
const SHORT=['Mira','Mov','Pos','Leit','Util','Com','Disc','Emo'];
const MEANING=[
 'Precisão dos disparos. É o atributo que mais pesa quando dois jogadores se enfrentam.',
 'Agilidade para se deslocar, trocar de posição e sair da linha de tiro.',
 'Escolha de posição, uso de ângulos e de cobertura.',
 'Interpretar informações, antecipar o adversário e decidir para onde atacar.',
 'Uso das habilidades e dos equipamentos do agente.',
 'Troca de informações com o time e agilidade para repassar o que viu.',
 'Seguir o plano e manter a execução sob pressão.',
 'Controle emocional sob pressão e depois de derrotas.',
];
const USES:string[][]=[
 [],
 [],
 ['Pesa nas entradas em equipe (25%).'],
 ['Pesa nas entradas (20%) e nas retomadas de ponto (30%).','No capitão, é o que mais pesa na liderança (35%): ela define as chamadas de ponto, a velocidade das decisões, a rotação da defesa e a hora de guardar as armas.'],
 ['É o atributo mais importante nas entradas em equipe (30%) e pesa nas retomadas (25%).','Faz as habilidades durarem mais e melhora o duelo enquanto uma habilidade do próprio atleta está ativa.'],
 ['Pesa nas entradas (25%) e nas retomadas (25%).','Quanto maior, mais rápido o jogador toma decisões.','Melhora o duelo ao lado de um colega.','Entra no índice de liderança (30%).'],
 ['Pesa nas retomadas de ponto (20%).','Quanto maior, mais rápido o jogador toma decisões (um pouco mais que a Comunicação).','Melhora o duelo de quem está parado, segurando a posição.','Faz o atleta obedecer à ordem de recuar e guardar a arma.','Entra no índice de liderança (20%).'],
 ['É o que mais ajuda quem ficou sozinho contra dois ou mais.','Melhora o duelo em desvantagem numérica ou com pouca vida.','Entra no índice de liderança (15%).'],
];
export const ATTRIBUTE_INFO:AttributeInfo[]=ATTRIBUTES.map((name,index)=>({index,name,short:SHORT[index],meaning:MEANING[index],duel:DUEL_WEIGHTS[index],importance:importance(DUEL_WEIGHTS[index]),uses:USES[index]}));
