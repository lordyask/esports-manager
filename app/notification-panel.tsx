import {useRef,useState} from 'react';
import {notifications,type NoticeId} from '../lib/notifications';
import type {Career} from '../lib/career-state';
import {UiIcon} from './ui-icons';
const filters=['Todas','Não lidas','Ações pendentes'] as const;
export function NotificationPanel({career,disabled,sync,read,visit}:{career?:Career;disabled:boolean;sync:()=>Promise<void>;read:(id:NoticeId)=>Promise<void>;visit:(id:NoticeId)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [filter,setFilter]=useState<(typeof filters)[number]>('Todas'),[error,setError]=useState('');
 const messages=notifications(career),unread=messages.filter(m=>!m.read).length;
 const shown=messages.filter(m=>filter==='Todas'||(filter==='Não lidas'?!m.read:m.pending));
 async function select(id:NoticeId,open:boolean){
  try{setError('');await read(id);if(open){dialog.current?.close();visit(id);}}
  catch(e){setError(e instanceof Error?e.message:String(e));}
 }
 return <><button className="icon-button inbox-bell" aria-label={'Notificações · '+unread+' não lidas'} aria-haspopup="dialog" onClick={()=>{setFilter('Todas');setError('');dialog.current?.showModal();void sync().catch(e=>setError(String(e.message??e)));}}>
 <UiIcon name="bell"/><span>{unread}</span></button>
 <dialog ref={dialog} className="inbox-panel" aria-labelledby="inbox-title"><div className="panel-title"><h2 id="inbox-title">Notificações</h2><button className="icon-button" aria-label="Fechar notificações" onClick={()=>dialog.current?.close()}><UiIcon name="close"/></button></div>
 <div className="inbox-filters" role="group" aria-label="Filtrar mensagens">{filters.map(f=><button key={f} className="secondary" aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
 {error&&<p role="alert">{error}</p>}
 {shown.length===0?<p>Nenhuma mensagem {filter==='Todas'?'nesta carreira':'neste filtro'}.</p>:<section><h3>Dia {shown[0].day} do circuito</h3>
 {shown.map(m=><article key={m.id} className="inbox-message" data-unread={!m.read}><header><strong>{m.sender}</strong><small>{m.read?'Lida':'Não lida'}</small></header><p>{m.text}</p><small>{m.status}</small>
 <div className="button-row">{m.pending&&<button disabled={disabled} className="primary" onClick={()=>select(m.id,true)}>{m.action}</button>}
 {!m.read&&<button disabled={disabled} className="text-button" onClick={()=>select(m.id,false)}>Marcar como lida</button>}</div></article>)}</section>}
 </dialog></>;
}
