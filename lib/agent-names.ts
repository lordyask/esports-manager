/**
 * Official display names of the NEXUS agents (identity update approved by the Direction on 28/12/2026).
 * Presentation only: the internal ids ('Ímpeto', 'Farol'...) stay in the engine, catalogs and saves.
 * Every screen that shows an agent must go through `agentName`.
 */
const NAMES:Readonly<Record<string,string>>={'Ímpeto':'Zaya',Farol:'Naeli',Pulso:'Ryker',Trava:'Dagan','Bastião':'Rovan'};
export const agentName=(id:string)=>NAMES[id]??id;
