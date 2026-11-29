import type {Career} from './career-state.ts';
import {offersAvailable} from './circuit-state.ts';
import {accepted,analysts,type Analyst} from './staff.ts';

export const notices={
 commercial:{sender:'Comercial',text:'Wynx Fibra e Skx Periféricos enviaram propostas para sua organização.',action:'Ver propostas'},
 board:{sender:'Diretoria',text:'A vaga de Analista de Desempenho está aberta. Você já pode comparar os quatro profissionais.',action:'Comparar analistas'},
};
export type NoticeId=keyof typeof notices;
export function notifications(c?:Career){
 const x=c?.circuit,first=c?.fixtures[0];
 if(!x||!first?.result)return [];
 return (Object.keys(notices) as NoticeId[]).map(id=>{
  const done=id==='commercial'?!!x.sponsor:!!x.staff?.hire;
  const pending=id==='commercial'?offersAvailable(c):!x.closed&&!done&&Object.keys(analysts).some(key=>{
   const who=key as Analyst,offers=x.staff?.offers[who]??[];
   return offers.length<2||accepted(who,offers.at(-1));
  });
  return {id,...notices[id],day:first.day,read:x.readNotices?.includes(id)??false,pending,status:pending?'Ação pendente':done?'Ação concluída':'Ação encerrada'};
 });
}
