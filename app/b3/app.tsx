'use client';
import {bookedOn,cancel,request,respond} from '../../lib/b3/agenda';
import type {Change,Ctx} from '../../lib/b3/agenda';
import type {AgendaActions} from './agenda';
import {useCallback,useEffect,useRef,useState} from 'react';
import {CONFERENCES,countryById,countriesOf,flag} from '../../lib/b3/countries';
import type {Conference} from '../../lib/b3/countries';
import {FRAMES,NAME_MAX,PALETTE,STEPS,SYMBOLS,TAG_MAX,cleanTag,confirmOrganization,defaultEmblem,emptyDraft,nameProblem,replacedSlot,stepProblem,tagProblem,FOUNDERS} from '../../lib/b3/organization';
import type {Draft,Organization,Step} from '../../lib/b3/organization';
import {emptyData,newMarket,newProgress} from '../../lib/b3/save';
import type {Data,Market} from '../../lib/b3/save';
import {rosterProblem} from '../../lib/b3/market';
import {CATALOG,athleteById} from '../../lib/b3/catalog';
import {marketFor} from '../../lib/b3/market';
import {Market as MarketScreen,Roster,FinancePanel} from './market';
import {openFinance} from '../../lib/b3/finance';
import {SPONSORSHIP_ENABLED,brandOf,signPrincipal} from '../../lib/b3/commercial';
import type {SponsorId} from '../../lib/b3/commercial';
import SponsorFounding from './sponsor-founding';
import {advanceToDecision,fastSummary,nextDay,settleOfficial,unreadNotes,withNew} from '../../lib/b3/advance';
import type {Career,Own,Play,Who} from '../../lib/b3/advance';
import {playOfficialRound} from './round-runner';
import type {Live} from '../../lib/b3/live';
import type {Trial} from '../../lib/b3/trial';
import type {Me} from '../../lib/b3/clock';
import {played,scheduleOn} from '../../lib/b3/circuit';
import type {Condition} from '../../lib/b3/condition';
import {chooseRest,restProblem,train} from '../../lib/b3/day';
import type {Choice} from '../../lib/b3/day';
import {playRanked} from '../../lib/b3/ascension';
import type {Competition} from '../../lib/b3/standings';
import type {Clock,Message} from '../../lib/b3/clock';
import type {Finance} from '../../lib/b3/finance';
import {salaryOf} from '../../lib/b3/economy';
import {commit,load,openDb,reset} from '../../lib/b3/store';
import {experimental,labBuild,localName} from '../../lib/local-environment';
import {HUB} from '../../lib/hub';
import HubBar,{useHub} from './hub-bar';
import Emblem,{metal} from './emblem';
import Central from './central';
import './b3.css';

const TITLES:Record<Step,string>={conference:'Conferência e país',identity:'Nome e TAG',emblem:'Emblem Studio',review:'Revisão'};
type Phase={kind:'loading'}|{kind:'error';message:string}|{kind:'ready'};

export default function App(){
 const [phase,setPhase]=useState<Phase>({kind:'loading'});
 const [draft,setDraft]=useState<Draft>(emptyDraft());
 const [org,setOrg]=useState<Organization|null>(null);
 const [market,setMarket]=useState<Market|null>(null);
 const [finance,setFinance]=useState<Finance|null>(null);
 const [clock,setClock]=useState<Clock|null>(null);
 const [inbox,setInbox]=useState<Message[]|null>(null);
 const [competition,setCompetition]=useState<Competition|null>(null);
 const [condition,setCondition]=useState<Condition|null>(null);
 const live=useRef<Live|null>(null),[liveNow,setLiveNow]=useState<Live|null>(null),keepLive=(l:Live|null)=>{live.current=l;setLiveNow(l);};
 const trial=useRef<Trial|null>(null),[trialNow,setTrialNow]=useState<Trial|null>(null),keepTrial=(t:Trial|null)=>{trial.current=t;setTrialNow(t);};
 const [progress,setProgress]=useState('');
 const [notice,setNotice]=useState('');
 const [failure,setFailure]=useState('');
 const [busy,setBusy]=useState(false);
 const db=useRef<IDBDatabase|null>(null),rev=useRef(0),queue=useRef(Promise.resolve()),ticket=useRef(0),started=useRef(false),unsaved=useRef(false),wasReset=useRef(false);

 useEffect(()=>{
  if(started.current)return;started.current=true;
  (async()=>{
   try{
    const d=await openDb(localName('ttt-beta3'));db.current=d;
    const l=await load(d);rev.current=l.revision;
    if(l.status==='reset')wasReset.current=true;
    if(l.status==='reset')setNotice(`As carreiras experimentais foram reiniciadas para o novo sistema de patrocínios (${l.reason}). Uma cópia da anterior foi preservada no navegador. Recrie sua organização e monte o elenco.`);
    setOrg(l.data.organization);setMarket(l.data.market);setFinance(l.data.finance);setClock(l.data.clock);setInbox(l.data.inbox);setCompetition(l.data.competition);setCondition(l.data.condition);keepLive(l.data.live??null);keepTrial(l.data.trial??null);setDraft(l.data.draft??emptyDraft());setPhase({kind:'ready'});
   }catch(e){setPhase({kind:'error',message:e instanceof Error?e.message:String(e)});}
  })();
 },[]);

 // Every edit is saved; writes are serialized so a late write never overwrites a newer one.
 const edit=useCallback((next:Draft)=>{
  setDraft(next);setFailure('');const mine=++ticket.current;
  queue.current=queue.current.then(async()=>{rev.current=await commit(db.current!,{...emptyData(),draft:next},rev.current,labBuild);unsaved.current=false;})
   .catch(e=>{unsaved.current=true;if(mine===ticket.current)setFailure(e instanceof Error?e.message:String(e));});
 },[]);

 async function confirm(){
  if(busy)return;setBusy(true);setFailure('');
  try{
   await queue.current;const o=confirmOrganization(draft),m=newMarket(),p=newProgress(o);
   rev.current=await commit(db.current!,{...emptyData(),organization:o,market:m,...p},rev.current,labBuild);setOrg(o);setMarket(m);setClock(p.clock);setInbox(p.inbox);setCompetition(p.competition);setCondition(p.condition);
  }catch(e){setFailure(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 async function saveMarket(next:Market,rethrow=false,fin:Finance|null=null){
  if(!org)return;const mine=++ticket.current;setMarket(next);setFailure('');
  const job=queue.current.then(async()=>{rev.current=await commit(db.current!,{...emptyData(),live:live.current,trial:trial.current,organization:org,market:next,finance:fin,clock,inbox,competition,condition},rev.current,labBuild);unsaved.current=false;if(fin)setFinance(fin);});
  queue.current=job.catch(e=>{unsaved.current=true;if(mine===ticket.current)setFailure(e instanceof Error?e.message:String(e));});
  if(rethrow)await job;
 }
 function select(selection:string[]){if(market)void saveMarket({...market,selection});}
 async function hire(){
  if(!org||!market||busy)return;const free=marketFor(CATALOG,org.conference).free,picks=market.selection;
  const problem=rosterProblem(picks,free);if(problem){setFailure(problem);return;}
  setBusy(true);setFailure('');
  try{await queue.current;const opened=openFinance(picks.map(id=>({athlete:id,salary:salaryOf(athleteById(id)!)}))),pending={...opened,commercial:{principal:'pending' as const,ai:{}}};const fin=SPONSORSHIP_ENABLED?pending:signPrincipal(pending,'none',org.conference);await saveMarket({catalog:market.catalog,selection:[],roster:[...picks]},true,fin);}
  catch(e){setFailure(e instanceof Error?e.message:String(e));setMarket(market);}finally{setBusy(false);}
 }
 /** Answers the founding offers: contract, AI choices and the notice are written together, once. */
 async function sponsor(choice:SponsorId|'none'){
  if(!org||!market?.roster||!finance||!clock||!inbox||busy)return;setBusy(true);setFailure('');
  try{
   await queue.current;const fin=signPrincipal(finance,choice,org.conference),brand=brandOf(choice);
   const note:Message={id:'sponsor:founding',day:clock.day,kind:'event',title:brand?`Contrato assinado · ${brand.name}`:'Sem patrocinador principal',body:brand?`${brand.name} é o patrocinador principal até 12/03. A receita fixa é creditada junto com os pagamentos de 31/01, 28/02 e 12/03.${brand.winBonus?' Cada série oficial vencida paga o bônus no mesmo dia.':''}`:'A organização segue a First Journey sem patrocinador principal.',read:false},mail=[...inbox,note];
   rev.current=await commit(db.current!,{...emptyData(),live:live.current,trial:trial.current,organization:org,market,finance:fin,clock,inbox:mail,competition,condition},rev.current,labBuild);setFinance(fin);setInbox(mail);window.scrollTo(0,0);
  }catch(e){setFailure(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 const who=():Who=>({me:me(),roster:market!.roster!,salt:`${org!.name}|${org!.tag}`});
 const play:Play=(fx,start)=>playOfficialRound(fx,start,org!,market!.roster!,(done,total)=>setProgress(done<total?`Simulando séries: ${done} de ${total}…`:'Gravando a rodada…'));
 /** One atomic write of the career after a day or a round; the screen only changes after it. */
 async function store(c:Career){
  rev.current=await commit(db.current!,{...emptyData(),live:live.current,trial:trial.current,organization:org,market,...c},rev.current,labBuild);
  setFinance(c.finance);setClock(c.clock);setInbox(c.inbox);setCompetition(c.competition);setCondition(c.condition);
 }
 /** Advances one day. Days with official series that do not involve the manager are settled in the same atomic write. */
 async function advance(){
  if(!org||!market?.roster||!finance||!clock||!inbox||!competition||!condition||busy)return;setBusy(true);setFailure('');setProgress('');
  try{
   await queue.current;const r=await nextDay({clock,finance,inbox,competition,condition},who(),play);await store(r.career);
   if(r.count)setProgress(`${r.count} série(s) de outras organizações disputada(s) hoje. Resultados em Competições.`);
  }catch(e){setFailure(e instanceof Error?e.message:String(e));setProgress('');}finally{setBusy(false);}
 }
 /** Same daily step, repeated until something needs the manager. Every day is written before the next one starts. */
 async function advanceFast(decline=false){
  if(!org||!market?.roster||!finance||!clock||!inbox||!competition||!condition||busy)return;setBusy(true);setFailure('');setProgress('Avançando…');
  try{
   await queue.current;const r=await advanceToDecision({clock,finance,inbox,competition,condition},who(),play,async c=>{await store(c);setProgress(`Avançando… dia ${c.clock.day}`);await new Promise(n=>setTimeout(n,30));},decline);
   setProgress(fastSummary(r));
  }catch(e){setFailure(e instanceof Error?e.message:String(e));setProgress('');}finally{setBusy(false);}
 }
 const me=():Me=>({id:replacedSlot(org!.conference),conf:org!.conference,name:id=>id===replacedSlot(org!.conference)?org!.name:FOUNDERS.find(f=>f.slot===id)?.name??id});
 /** Plays every official series of today with the provisional repertory (the manager's own series included, when the manager prefers not to play it). One atomic write at the end. */
 async function simulateRound(){
  if(!org||!market?.roster||!finance||!clock||!inbox||!competition||!condition||busy)return;setBusy(true);setFailure('');setProgress('');
  try{
   await queue.current;
   const settled=played(competition);
   if(live.current){setFailure('Você já começou a sua série. Continue a partida: lá dentro também dá para simular o restante.');return;}
   if(clock.resolved.includes(clock.day)||!scheduleOn(clock.day,competition).some(f=>!settled.has(f.id))){setFailure('Não há série oficial pendente hoje.');return;}
   const t0=performance.now(),done=await settleOfficial({clock,finance,inbox,competition,condition},who(),play);await store(done.career);
   setProgress(`Rodada concluída: ${done.count} séries em ${((performance.now()-t0)/1000).toFixed(1).replace('.',',')} s.`);
  }catch(e){setFailure(e instanceof Error?e.message:String(e));setProgress('');}finally{setBusy(false);}
 }
 /** Official series being commanded: every order is written before its round is shown. */
 async function saveLive(next:Live){
  const job=queue.current.then(async()=>{rev.current=await commit(db.current!,{...emptyData(),organization:org,market,finance,clock,inbox,competition,condition,live:next,trial:trial.current},rev.current,labBuild);keepLive(next);});
  queue.current=job.catch(()=>{});await job;
 }
 /** Prova de Fogo finished: only the first result stays in the career. Nothing else changes. */
 async function saveTrial(next:Trial){
  if(trial.current)return;
  const job=queue.current.then(async()=>{rev.current=await commit(db.current!,{...emptyData(),organization:org,market,finance,clock,inbox,competition,condition,live:live.current,trial:next},rev.current,labBuild);keepTrial(next);});
  queue.current=job.catch(()=>{});await job;
 }
 /** Plays the other series of the day and records everything in one write, which also ends the match in progress. */
 async function finishOfficial(own:Own){
  if(!org||!market?.roster||!finance||!clock||!inbox||!competition||!condition||busy)return;setBusy(true);setFailure('');setProgress('');
  const before=live.current;
  try{await queue.current;const done=await settleOfficial({clock,finance,inbox,competition,condition},who(),play,own);live.current=null;await store(done.career);keepLive(null);setProgress('Série registrada.');}
  catch(e){live.current=before;setProgress('');throw e;}finally{setBusy(false);}
 }
 async function readAll(){
  if(!org||!market?.roster||!clock||!inbox||inbox.every(m=>m.read))return;
  const next=inbox.map(m=>({...m,read:true}));
  try{await queue.current;rev.current=await commit(db.current!,{...emptyData(),live:live.current,trial:trial.current,organization:org,market,finance,clock,inbox:next,competition,condition},rev.current,labBuild);setInbox(next);}
  catch(e){setFailure(e instanceof Error?e.message:String(e));}
 }
 /** Starting another activity (already confirmed by the manager on screen) cancels today's reservation in the same write. */
 function release():{condition:Condition;mail:Message[]}{
  let now=condition!,mail=inbox!;
  for(const i of bookedOn(now,clock!.day)){const r=cancel({...ctx(),condition:now},i.id,'Outra atividade foi iniciada no mesmo dia.');now=r.condition;mail=withNew(mail,unreadNotes(r));}
  return {condition:now,mail};
 }
 async function rest(){
  if(!org||!market?.roster||!clock||!inbox||!competition||!condition||busy)return;
  const problem=restProblem(condition,clock.day,competition,me().id);if(problem){setFailure(problem);return;}
  const freed=release(),next=chooseRest(freed.condition,clock.day,competition,me().id);setBusy(true);setFailure('');
  try{await queue.current;rev.current=await commit(db.current!,{...emptyData(),live:live.current,trial:trial.current,organization:org,market,finance,clock,inbox:freed.mail,competition,condition:next},rev.current,labBuild);setCondition(next);setInbox(freed.mail);}
  catch(e){setFailure(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 async function session(choice:Choice){
  if(!org||!market?.roster||!clock||!inbox||!competition||!condition||busy)return;setBusy(true);setFailure('');
  try{const freed=release(),next=train(freed.condition,clock.day,competition,me().id,market.roster,choice);await queue.current;rev.current=await commit(db.current!,{...emptyData(),live:live.current,trial:trial.current,organization:org,market,finance,clock,inbox:freed.mail,competition,condition:next},rev.current,labBuild);setCondition(next);setInbox(freed.mail);}
  catch(e){setFailure(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 async function ranked(){
  if(!org||!market?.roster||!clock||!inbox||!competition||!condition||busy)return;setBusy(true);setFailure('');
  try{const freed=release(),next=playRanked(freed.condition,clock.day,competition,me().id,market.roster,`${org.name}|${org.tag}`);await queue.current;rev.current=await commit(db.current!,{...emptyData(),live:live.current,trial:trial.current,organization:org,market,finance,clock,inbox:freed.mail,competition,condition:next},rev.current,labBuild);setCondition(next);setInbox(freed.mail);}
  catch(e){setFailure(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 const ctx=():Ctx=>({condition:condition!,day:clock!.day,competition:competition!,mine:me().id,roster:market!.roster!,salt:`${org!.name}|${org!.tag}`});
 /** One atomic write for an agenda action and its notices. */
 async function agendaAction(run:(x:Ctx)=>Change){
  if(!org||!market?.roster||!clock||!inbox||!competition||!condition||busy)return;setBusy(true);setFailure('');
  try{await new Promise(done=>setTimeout(done,30));const r=run(ctx()),mail=withNew(inbox,unreadNotes(r));await queue.current;rev.current=await commit(db.current!,{...emptyData(),live:live.current,trial:trial.current,organization:org,market,finance,clock,inbox:mail,competition,condition:r.condition},rev.current,labBuild);setCondition(r.condition);setInbox(mail);}
  catch(e){setFailure(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
 }
 const simulateVoluntary=async(run:(v:typeof import('../../lib/b3/voluntary'))=>(x:Ctx)=>Change)=>agendaAction(run(await import('../../lib/b3/voluntary')));
 const agendaActions:AgendaActions={onRequest:(kind,slot,date)=>void agendaAction(x=>request(x,kind,slot,date)),onRespond:(id,accept)=>void agendaAction(x=>respond(x,id,accept)),onCancel:id=>void agendaAction(x=>cancel(x,id)),onPlay:(id,d)=>void simulateVoluntary(v=>x=>v.playMap(x,id,d)),onFinish:id=>void simulateVoluntary(v=>x=>v.finishSession(x,id))};
 async function wipe(){
  if(!confirmReset)return;
  try{await queue.current;await reset(db.current!);rev.current=0;keepLive(null);keepTrial(null);setOrg(null);setMarket(null);setFinance(null);setClock(null);setInbox(null);setCompetition(null);setCondition(null);setProgress('');setDraft(emptyDraft());setNotice('Carreira apagada. Você pode criar uma nova organização.');setConfirmReset(false);}
  catch(e){setFailure(e instanceof Error?e.message:String(e));}
 }
 const [confirmReset,setConfirmReset]=useState(false);
 const hub=useHub({ready:phase.kind==='ready',db,queue,unsaved,wasReset,version:labBuild,environment:experimental?'lab':'beta',key:localName,changes:[org,market,finance,clock,competition,condition]});

 if(phase.kind==='loading')return <main className="b3"><p className="b3-muted" role="status">Carregando…</p></main>;
 if(phase.kind==='error')return <main className="b3"><div className="b3-card b3-error" role="alert"><h1>Não foi possível abrir o jogo</h1><p>{phase.message}</p></div></main>;

 const inGame=!!(org&&market?.roster);
 return <main className={inGame?'b3 b3-wide':'b3'}>
  {HUB&&<HubBar {...hub} busy={busy}/>}
  {!inGame&&<header className="b3-top"><span className="b3-brand">TTT <small>Towards The Top · Beta 3.0 First Journey</small></span></header>}
  {notice&&<div className="b3-note" role="status">{notice} <button className="b3-link" onClick={()=>setNotice('')}>Dispensar</button></div>}
  {org&&market&&!market.roster?<><MarketScreen org={org} selection={market.selection} onChange={select} onConfirm={hire} busy={busy} failure={failure}/><div className="b3-row b3-reset"><ResetBox wipe={wipe} confirmReset={confirmReset} setConfirmReset={setConfirmReset}/></div></>:org&&market?.roster&&finance?.commercial.principal==='pending'?<SponsorFounding finance={finance} orgName={org.name} busy={busy} failure={failure} onChoose={sponsor} reset={<ResetBox wipe={wipe} confirmReset={confirmReset} setConfirmReset={setConfirmReset}/>}/>:org&&market?.roster?<Command org={org} roster={market.roster} finance={finance} clock={clock} inbox={inbox} competition={competition} condition={condition} rest={rest} session={session} ranked={ranked} agenda={agendaActions} advance={advance} advanceFast={advanceFast} simulate={simulateRound} live={liveNow} trial={trialNow} saveTrial={saveTrial} saveLive={saveLive} finishOfficial={finishOfficial} progress={progress} readAll={readAll} busy={busy} wipe={wipe} confirmReset={confirmReset} setConfirmReset={setConfirmReset} failure={failure}/>:
   <Wizard draft={draft} edit={edit} confirm={confirm} busy={busy} failure={failure}/>}
  <footer className="b3-sign"><b>MYXEN STUDIOS</b> · Beyond Worlds. Beyond Imagination.</footer>
 </main>;
}

function ResetBox({wipe,confirmReset,setConfirmReset}:{wipe:()=>void;confirmReset:boolean;setConfirmReset:(v:boolean)=>void}){
 return <>
   {!confirmReset?<button className="b3-secondary" onClick={()=>setConfirmReset(true)}>Apagar carreira e recomeçar</button>:
    <div className="b3-row" role="group" aria-label="Confirmar apagar carreira"><span>Apagar esta organização definitivamente?</span><button className="b3-danger" onClick={wipe}>Sim, apagar</button><button className="b3-secondary" onClick={()=>setConfirmReset(false)}>Cancelar</button></div>}
 </>;
}

function Command({org,roster,finance,clock,inbox,competition,condition,rest,session,ranked,agenda,advance,advanceFast,simulate,live,trial,saveTrial,saveLive,finishOfficial,progress,readAll,busy,wipe,confirmReset,setConfirmReset,failure}:{org:Organization;roster:string[];finance:Finance|null;clock:Clock|null;inbox:Message[]|null;competition:Competition|null;condition:Condition|null;rest:()=>void;session:(c:Choice)=>void;ranked:()=>void;agenda:AgendaActions;advance:()=>void;advanceFast:(decline:boolean)=>void;simulate:()=>void;live:Live|null;trial:Trial|null;saveTrial:(t:Trial)=>Promise<void>;saveLive:(l:Live)=>Promise<void>;finishOfficial:(o:Own)=>Promise<void>;progress:string;readAll:()=>void;busy:boolean;wipe:()=>void;confirmReset:boolean;setConfirmReset:(v:boolean)=>void;failure:string}){
 return <Central org={org} roster={roster} finance={finance} clock={clock!} inbox={inbox!} competition={competition!} condition={condition!} onRest={rest} onTrain={session} onRanked={ranked} agenda={agenda} onSimulate={simulate} live={live} trial={trial} onTrial={saveTrial} onLive={saveLive} onFinishOfficial={finishOfficial} progress={progress} onAdvance={advance} onAdvanceFast={advanceFast} onReadAll={readAll} busy={busy} failure={failure} reset={<ResetBox wipe={wipe} confirmReset={confirmReset} setConfirmReset={setConfirmReset}/>}/>;
}

function Wizard({draft,edit,confirm,busy,failure}:{draft:Draft;edit:(d:Draft)=>void;confirm:()=>void;busy:boolean;failure:string}){
 const index=STEPS.indexOf(draft.step),h1=useRef<HTMLHeadingElement>(null),[touched,setTouched]=useState({name:false,tag:false});
 useEffect(()=>{h1.current?.focus({preventScroll:true});window.scrollTo(0,0);},[draft.step]);
 const problem=stepProblem(draft,draft.step);
 const go=(step:Step)=>edit({...draft,step});
 const next=()=>{if(!problem&&index<3)go(STEPS[index+1]);};
 return <section className="b3-wizard" aria-labelledby="wiz-title">
  <ol className="b3-steps" aria-label="Etapas">{STEPS.map((s,i)=><li key={s} aria-current={s===draft.step?'step':undefined} className={i<index?'done':''}><span>{i+1}</span>{TITLES[s]}</li>)}</ol>
  <h1 id="wiz-title" ref={h1} tabIndex={-1}>{TITLES[draft.step]}</h1>
  {failure&&<p className="b3-err" role="alert">{failure}</p>}
  {draft.step==='conference'&&<ConferenceStep draft={draft} edit={edit}/>}
  {draft.step==='identity'&&<IdentityStep draft={draft} edit={edit} touched={touched} setTouched={setTouched}/>}
  {draft.step==='emblem'&&<EmblemStep draft={draft} edit={edit}/>}
  {draft.step==='review'&&<ReviewStep draft={draft}/>}
  <div className="b3-footer">
   {index>0&&<button className="b3-secondary" disabled={busy} onClick={()=>go(STEPS[index-1])}>Voltar</button>}
   <span className="b3-muted" aria-live="polite">{problem&&draft.step!=='identity'?problem:''}</span>
   {draft.step==='review'?<button className="b3-primary" disabled={busy} onClick={confirm}>{busy?'Confirmando…':'Confirmar organização'}</button>:
    <button className="b3-primary" disabled={!!problem} onClick={next}>Continuar</button>}
  </div>
 </section>;
}

function ConferenceStep({draft,edit}:{draft:Draft;edit:(d:Draft)=>void}){
 const pick=(c:Conference)=>edit({...draft,conference:c,country:draft.conference===c?draft.country:null});
 const slot=draft.conference?FOUNDERS.find(f=>f.slot===replacedSlot(draft.conference!)):null;
 return <>
  <div className="b3-conf" role="radiogroup" aria-label="Conferência">{(['north','south'] as const).map(c=>
   <button key={c} role="radio" aria-checked={draft.conference===c} className={draft.conference===c?'chosen':''} onClick={()=>pick(c)}>
    <strong>{CONFERENCES[c].name}</strong><span>{CONFERENCES[c].region}</span><small>{countriesOf(c).length} países</small></button>)}</div>
  {draft.conference&&<fieldset className="b3-countries"><legend>País da organização</legend>
   <div role="radiogroup" aria-label="País">{countriesOf(draft.conference).map(c=>
    <button key={c.id} role="radio" aria-checked={draft.country===c.id} className={draft.country===c.id?'chosen':''} onClick={()=>edit({...draft,country:c.id})}><b aria-hidden="true">{flag(c.iso)}</b>{c.name}</button>)}</div></fieldset>}
  {slot&&<p className="b3-muted">Sua organização entra no lugar da {slot.name} da conferência {CONFERENCES[draft.conference!].name}. O país não concede bônus.</p>}
 </>;
}

function IdentityStep({draft,edit,touched,setTouched}:{draft:Draft;edit:(d:Draft)=>void;touched:{name:boolean;tag:boolean};setTouched:(t:{name:boolean;tag:boolean})=>void}){
 const np=nameProblem(draft.name),tp=tagProblem(draft.tag),showN=(touched.name||draft.name)&&np,showT=(touched.tag||draft.tag)&&tp;
 return <div className="b3-identity">
  <div>
   <label className="b3-field">Nome da organização
    <input value={draft.name} maxLength={NAME_MAX+10} autoComplete="off" aria-invalid={!!showN} aria-describedby="name-msg"
     onChange={e=>edit({...draft,name:e.target.value})} onBlur={()=>setTouched({...touched,name:true})}/></label>
   <p id="name-msg" className={showN?'b3-err':'b3-muted'} role={showN?'alert':undefined}>{showN?np:`De 3 a ${NAME_MAX} caracteres.`}</p>
   <label className="b3-field">TAG
    <input value={draft.tag} maxLength={TAG_MAX} autoComplete="off" autoCapitalize="characters" aria-invalid={!!showT} aria-describedby="tag-msg"
     onChange={e=>edit({...draft,tag:cleanTag(e.target.value)})} onBlur={()=>setTouched({...touched,tag:true})}/></label>
   <p id="tag-msg" className={showT?'b3-err':'b3-muted'} role={showT?'alert':undefined}>{showT?tp:`De 2 a ${TAG_MAX} letras ou números (A–Z, 0–9).`}</p>
  </div>
  <div className="b3-card b3-preview-small"><Emblem emblem={draft.emblem} size={72}/><strong>{draft.name.trim()||'Nome da organização'}</strong><b className="b3-tag">{draft.tag||'TAG'}</b></div>
 </div>;
}

function Swatches({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}){
 return <fieldset className="b3-colors"><legend>{label}</legend>
  <div>{PALETTE.map(c=><button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value.toLowerCase()===c} className={value.toLowerCase()===c?'chosen':''} style={{background:metal(c)}} onClick={()=>onChange(c)}/>)}
   <label className="b3-custom">Outra<input type="color" value={value} onChange={e=>onChange(e.target.value.toLowerCase())}/></label></div></fieldset>;
}
function EmblemStep({draft,edit}:{draft:Draft;edit:(d:Draft)=>void}){
 const e=draft.emblem,set=(p:Partial<typeof e>)=>edit({...draft,emblem:{...e,...p}});
 return <div className="b3-studio">
  <div className="b3-stage" aria-live="polite"><Emblem emblem={e} size={190} label="Prévia do emblema"/>
   <b className="b3-stage-tag" style={{color:e.secondary}}>{draft.tag||'TAG'}</b><span className="b3-stage-name">{draft.name.trim()||'Nome da organização'}</span><small>Emblema da organização</small></div>
  <div className="b3-controls">
   <fieldset><legend>Moldura</legend><div className="b3-pills" role="radiogroup" aria-label="Moldura">{FRAMES.map(f=>
    <button key={f.id} role="radio" aria-checked={e.frame===f.id} className={e.frame===f.id?'chosen':''} onClick={()=>set({frame:f.id})}>{f.label}</button>)}</div></fieldset>
   <fieldset><legend>Símbolo</legend><div className="b3-pills" role="radiogroup" aria-label="Símbolo">{SYMBOLS.map(s=>
    <button key={s.id} role="radio" aria-checked={e.symbol===s.id} className={e.symbol===s.id?'chosen':''} onClick={()=>set({symbol:s.id})}>{s.label}</button>)}</div></fieldset>
   <Swatches label="Cor primária" value={e.primary} onChange={v=>set({primary:v})}/>
   <Swatches label="Cor secundária" value={e.secondary} onChange={v=>set({secondary:v})}/>
   <button className="b3-secondary" onClick={()=>edit({...draft,emblem:defaultEmblem()})}>Restaurar padrão</button>
  </div>
 </div>;
}

function ReviewStep({draft}:{draft:Draft}){
 const c=countryById(draft.country??'');
 return <div className="b3-card b3-review">
  <Emblem emblem={draft.emblem} size={110} label="Emblema"/>
  <div><h2>{draft.name.trim()} <span className="b3-tag">{draft.tag}</span></h2>
   <dl className="b3-facts"><div><dt>Conferência</dt><dd>{draft.conference?CONFERENCES[draft.conference].name:'—'}</dd></div><div><dt>País</dt><dd>{c?`${flag(c.iso)} ${c.name}`:'—'}</dd></div>
    <div><dt>Divisão inicial</dt><dd>Tier 3 · Challenger</dd></div></dl>
   <p className="b3-muted">Ao confirmar, a organização é criada com o estado inicial padrão. Elenco, caixa e calendário serão definidos nos próximos incrementos.</p></div>
 </div>;
}
