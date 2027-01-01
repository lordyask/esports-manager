import {AGENTS, type Agent} from '../src/abilities.ts';
import {defenseOrder} from '../src/motor-r2.ts';
import type {DocaArea} from '../src/doca-v2.ts';
import type {TacticalRole,TeamPlan} from '../src/tactical-types.ts';

export interface PlannerPlayer {id:string; name:string; agent:Agent;/** given for the motor r2, where the role decides the place */role?:TacticalRole}
export type PlannerSide = 'attack' | 'defense';
export const areas = {A:'Armazém A', B:'Atracadouro B', mid:'Inspeção', gallery:'Galeria de Serviço'} as const;
export type Placement = keyof typeof areas;
const defaults:Record<TeamPlan['defense'],Placement[]> = {
 balanced:['A','B','A','B','mid'], reading:['A','B','A','B','mid'],
 aggressive:['A','B','mid','mid','mid'], retake:['A','B','gallery','gallery','gallery']
};

export function bySlot(players:readonly PlannerPlayer[]) {
 if(players.every(p=>p.role))return defenseOrder(players.map(p=>({...p,slot:AGENTS.indexOf(p.agent)})));
 return [...players].sort((a,b)=>AGENTS.indexOf(a.agent)-AGENTS.indexOf(b.agent));
}
export function defensePlacements(plan:TeamPlan, players:readonly PlannerPlayer[]) {
 const assigned:Record<string,Placement>={};
 bySlot(players).forEach((player,index)=>{
  assigned[player.id]=plan.defenseAssignments?.[player.id]??defaults[plan.defense][index];
 });
 return assigned;
}

export interface PlanGroup {area:DocaArea; players:readonly PlannerPlayer[]}
interface Phase {name:string; detail:string; groups:PlanGroup[]}

// Describe orders only. There is no session, opponent state, clock or RNG in these inputs.
export function planPreview(plan:TeamPlan, side:PlannerSide, players:readonly PlannerPlayer[]):Phase[] {
 if(side==='defense'){
  const assigned=defensePlacements(plan,players);
  const groups=(Object.keys(areas) as Placement[]).map(area=>({
   area,players:players.filter(p=>assigned[p.id]===area)
  }));
  const patient=plan.defense==='reading'||plan.defenseInstruction==='cautious';
  const phases:Phase[]=[{name:'Distribuição inicial',detail:'Todos começam na base defensora. Os setores indicam os destinos atribuídos após a preparação.',groups},
   {name:'Rotação possível',detail:patient?'Com mais presença conhecida em uma rota, a defesa pode girar quando tiver dois contatos conhecidos ou após 30 s de ação.':'A defesa pode girar para a rota com mais contatos conhecidos. O lado depende da informação obtida.',groups:[]}];
  if(plan.defense==='retake')phases.push({name:'Após o plantio',detail:'Se houver plantio, os defensores vivos passam a buscar o ponto confirmado.',groups:[]});
  return phases;
 }
 const site=plan.site;
 const focus={area:site,players};
 switch(plan.attack){
  case 'fast':return [{name:'Entrada no ponto '+site,detail:'O time busca o ponto escolhido após sair da base. Contatos e passagens bloqueadas podem mudar o avanço.',groups:[focus]}];
  case 'feint':{
   const opposite=site==='A'?'B':'A';
   return [{name:'Pressão inicial em '+opposite,detail:'Os cinco procuram pressionar o lado oposto ao ponto escolhido.',groups:[{area:opposite,players}]},
    {name:'Rotação possível para '+site,detail:'A partir de 18 s de ação, depois que um atacante vivo alcançar o Corredor '+opposite+' ou o ponto '+opposite+'. Cada atleta apto retoma o avanço em sua próxima decisão.',groups:[focus]}];
  }
  case 'split':{
   const roster=bySlot(players);
   return [{name:'Divisão dos acessos',detail:'Um grupo busca a Ligação e o outro, o Corredor do ponto escolhido.',groups:[
    {area:site==='A'?'link_a':'link_b',players:roster.filter((_,i)=>i%2===0)},
    {area:site==='A'?'corridor_a':'corridor_b',players:roster.filter((_,i)=>i%2===1)}
   ]},{name:'Entrada no ponto '+site,detail:'Antes de 35 s de ação, quem chega ao seu acesso pode aguardar alguém vivo do outro grupo em um dos acessos ou no ponto.',groups:[focus]}];
  }
  case 'control':return [{name:'Controle do meio',detail:'Nos primeiros 15 s de ação, os atacantes que estão no eixo central buscam a Inspeção.',groups:[{area:'mid',players}]},
   {name:'Foco inicial em '+site,detail:'O ponto escolhido é a intenção inicial. A partir de 10 s de ação, o IGL pode chamar o ponto com menor presença conhecida se houver informação desigual e sua leitura orientar a mudança.',groups:[focus]}];
 }
}
