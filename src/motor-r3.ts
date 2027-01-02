import {R2} from './motor-r2.ts';
/**
 * Motor r3 (Doca V2): the motor r2 plus saving weapons in a lost round, composure of the last one alive, tiredness that is felt and
 * a stronger feint. Applied only to sessions that carry BALANCE_R3; every earlier rule keeps its own replay.
 */
export const R3={...R2,
 base:.58,
 /** The attributes beyond the duel weigh more than in the motor r2, so training the role is worth as much as training Mira. */
 composure:.18,communication:.16,discipline:.14,utility:.2,
 /** A round is lost for a team with this many fewer alive, or for one athlete against three. The leader calls the save; a better one sees it more often (percent). */
 behind:3,callBase:45,callPerPoint:1,
 /** Percent of chance, per discipline point below 100, of an athlete ignoring the call and staying in the fight. */
 disobey:.35,
 /** Time a retake still needs besides the walk, before the explosion. */
 retakeMarginMs:1500,
 /** Last one alive: base score and weight of composure above 40, doubled against three or more. */
 lone:12,loneComposure:.4,
 /** Score lost per fatigue point above this level (energy below 70), besides the earlier penalty of the base score. */
 tiredFrom:30,tired:.2,
 /** Score of the settled defenders of a Contenção before the plant. */
 hold:4,
 /** The feint turns to the real site at this moment. */
 feintMs:20000,
 /** The attackers of a fast execution cross closer together. */
 fastSpacingMs:650,
};
/** Over TUNED, only in the motor r3. */
export const TUNED_R3:Record<string,{cast?:number;duration?:number;value?:number}>={'Clarão':{cast:400,duration:2000},'Carga de ruptura':{value:3200},'Zona incandescente':{value:1350}};
