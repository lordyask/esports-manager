'use client';
import {localName,experimental,exportTransfer,importTransfer,transferOverhead} from '../lib/local-environment';
import {BETA_LABEL,BETA_VERSION,BUILD_LABEL} from '../lib/release';
import {NotificationPanel} from './notification-panel';
import {notifications,type NoticeId} from '../lib/notifications';
import {readNotice} from '../lib/storage';
import {reviewRound} from '../lib/insights';
import {TrainingDesk} from './training-desk';
import {FirstAccess} from './first-access';
import {RoleHelp} from './role-help';
import {registerCircuit} from '../lib/first-access';
import type {Onboarding} from '../lib/game';
import {PreparationPlans} from './preparation-plans';
import {AssignmentCards} from './assignment-cards';
import {ArchivePanel} from './archive-panel';
import {RestartDialog} from './restart-dialog';
import {restartCareer,addArchive,removeArchive,rescueArchive,archiveFromText} from '../lib/archive';
import {CalendarPanel} from './calendar-panel';
import {startCircuitCareer,advanceCareer,advancePreview,trainCareer,skipCareerTraining,startCareerMatch,acceptCareerResult,releaseCareerMatch} from '../lib/career';
import {currentFixture,nextFixture,dayClosed} from '../lib/career-state';
import {opponentFor} from '../lib/opponents';
import {countryLabel} from '../lib/countries';
import {StaffPanel} from './staff-panel';
import {negotiate,type Analyst} from '../lib/staff';
import {SponsorFinance} from './sponsorship';
import type {Sponsorship} from '../lib/club-finance';
import {offersAvailable,signSponsor,pendingNpc} from '../lib/circuit-state';
import {clubPlan} from '../lib/club-policy';
import {createNpcSession,npcCommand,acceptNpcResult} from '../lib/circuit';
import {CircuitPanel,CircuitMatchRecord,OpponentPreview} from './circuit-panel';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {CSSProperties,ChangeEvent} from 'react';
import {PLAYERS,AGENTS,ROLES,newId,ROLE_NAMES,ATTRS,MAP_NAMES,CLASS,PLAN_NAMES,defaultDraft,salary,familiarity,suggestAssignments,validateDraft,createSession,automaticBuys,previewRound,spendable,encodeSave,decodeSave,stats,nextSide,ENGINE_VERSION} from '../lib/game';
import type {Draft,Workspace,Session,RoundCommand,Role,Player} from '../lib/game';
import type {Plan,BuyPlan} from '../src/economy';
import type {Agent} from '../src/abilities';
import type {SimEvent} from '../src/tactical-types';
import {loadWorkspace,commitWorkspace} from '../lib/storage';
import {TacticalMap} from './tactical-map';
import Mark from './club-mark';
import {PlayerCard} from './recruit-card';
import ProductLogo from './product-logo';
import {HomeDashboard} from './home-dashboard';
import {UiIcon} from './ui-icons';
import {CategoryMenu,CategoryTabs,MENU_GROUPS,MENU_LABELS as tabs,groupForTab} from './category-menu';
import {CommandHome} from './arena-home';
import {StrategyEditor,TrainingPanel,AgentsPanel,RoundReview,EconomyPanel,PastReport} from './beta-panels';
import {freshWorkspace,beginMatch,nextMatch,prepareImport} from '../lib/game';
import {growthFor,newDevelopment,previewTraining} from '../lib/development';
import type {TrainingChoice} from '../lib/development';
import {trainingPreparation} from '../lib/training-preparation';
import type {TrainingPreparation} from '../lib/training-preparation';
import {HistoryPanel,MatchDetails,AnalysisPanel,saveDownload} from './history-panel';
import {initializeHistory,archiveResult,deleteHistory,readHistory,mergeHistory,historyJSON,SAVE_LIMIT} from '../lib/history';
const fmt=(n:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0}).format(n);
function download(name:string,text:string){const u=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=localName(name);a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function RoundOutcome({session}:{session:Session}){
 const record=session.records[session.records.length-1],review=reviewRound(session,record);
 return <><h2 id="round-result-title">{record.result.winner==='A'?'Vitória':'Derrota'} no round {record.command.revision+1}</h2>
  <p><b>Placar acumulado · {session.state.score.A} × {session.state.score.B}</b></p>
  <p>Plano: {review.plan}</p><p>{review.facts[0]}</p></>;
}
function Field({label,children}:{label:string;children:React.ReactNode}){return <label className="field"><span>{label}</span>{children}</label>;}
function Section({eyebrow,title,description}:{eyebrow:string;title:string;description:string}){return <div className="section-heading"><span className="eyebrow">{eyebrow}</span><h1 tabIndex={-1}>{title}</h1><p>{description}</p></div>;}
const reasonText=(r:string)=>({defenders_eliminated:'defesa eliminada',attackers_eliminated:'ataque eliminado',mutual_elimination:'eliminação simultânea',defused:'dispositivo desarmado',detonation:'dispositivo detonado',time_expired:'tempo esgotado'}[r]??r);
export default function Beta(){
 const [reduceMotion,setReduceMotion]=useState(false);
 const [menuLevel,setMenuLevel]=useState<'main'|'category'|'page'>('main'),[menuGroup,setMenuGroup]=useState(0);
 const [accessKey,setAccessKey]=useState(0);
 const [legacyHome,setLegacyHome]=useState(false),[onboardingWriting,setOnboardingWriting]=useState(false);
 const [guideOffer,setGuideOffer]=useState(false);
 const [roundResult,setRoundResult]=useState<Session|null>(null);
 const resultDialog=useRef<HTMLDialogElement>(null),playButton=useRef<HTMLButtonElement>(null);
 const focusAnalysis=useRef(false);
 useEffect(()=>{if(roundResult)resultDialog.current?.showModal();},[roundResult]);
 const roleHelp=useRef<HTMLDialogElement>(null);
 const mainContent=useRef<HTMLElement>(null);
 const preferences=useRef<HTMLDialogElement>(null),restartDialog=useRef<HTMLDialogElement>(null);
 const [restartOrganization,setRestartOrganization]=useState(false);
 useEffect(()=>{try{setReduceMotion(localStorage.getItem(localName('nexus.ui.motion'))==='reduce');}catch{/* Preferences are optional when storage is blocked. */}},[]);
 function motionPreference(value:boolean){setReduceMotion(value);try{localStorage.setItem(localName('nexus.ui.motion'),value?'reduce':'system');}catch{}}
 const [data,setData]=useState<Workspace>(freshWorkspace),[tab,setActiveTab]=useState(0),[loaded,setLoaded]=useState(false),[saved,setSaved]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[filter,setFilter]=useState('Todos'),[country,setCountry]=useState('Todos'),[sort,setSort]=useState('salary'),[autoBuy,setAutoBuy]=useState(false),[plans,setPlans]=useState<Record<string,Plan>>({}),[speed,setSpeed]=useState('normal'),[lastMs,setLastMs]=useState(0),[recovery,setRecovery]=useState<string|null>(null);
 const [showOffers,setShowOffers]=useState(false);
 async function staffOffer(id:Analyst,amount:number|'confirm'){
  if(working.current)return;working.current=true;setBusy(true);
  try{const w=current.current;await persist({...w,career:negotiate(w.career!,id,amount)});setError('');setNote(amount==='confirm'?'Contratação confirmada.':'Oferta avaliada.');}
  catch(e){fail(e);}finally{working.current=false;setBusy(false);}
 }
 async function sign(brand:Sponsorship['brand']){
  if(working.current)return;working.current=true;setBusy(true);
  try{const w=current.current;await persist({...w,career:signSponsor(w.career!,brand)});setError('');setNote('Contrato confirmado. Assinatura creditada no caixa.');}
  catch(e){fail(e);}finally{working.current=false;setBusy(false);}
 }
 const [resultId,setResultId]=useState<string|null>(null);
 const officialMatch=resultId?data.career?.circuit?.matches.find(m=>m.id===resultId&&m.a==='user'&&m.result):undefined;
 const detailedMatch=officialMatch?[data.session,data.previous,...(data.history??[])].find(match=>match?.id===officialMatch.id&&match.seed===officialMatch.seed&&match.state.phase==='finished'):undefined;
 const [noticeVisit,setNoticeVisit]=useState(0);
 async function syncInbox(){
  if(!current.current.career||!saved||working.current||onboardingWriting)return;
  const expected=revision.current,w=current.current;
  const latest=await loadWorkspace();
  if(working.current||current.current!==w||revision.current!==expected||latest?.revision===expected)return;
  if(!latest||!('data' in latest)||latest.data.career?.id!==w.career?.id)throw Error('A carreira mudou em outra aba. Recarregue para continuar.');
  revision.current=latest.revision;current.current=latest.data;setData(latest.data);
  setPlans(latest.data.buyPreparation??{});setAutoBuy(latest.data.autoBuy??false);
 }
 async function markRead(id:NoticeId){
  await syncInbox();
  if(working.current)throw Error('Aguarde a gravação em andamento.');
  const c=current.current.career,x=c?.circuit;if(!c||!x)throw Error('Mensagem indisponível.');
  working.current=true;setBusy(true);
  try{
   revision.current=await readNotice(c.id,id,revision.current);
   if(!x.readNotices?.includes(id)){
    const next={...current.current,career:{...c,circuit:{...x,readNotices:[...(x.readNotices??[]),id]}}};
    current.current=next;setData(next);
   }
  }finally{working.current=false;setBusy(false);}
 }
 function visitNotice(id:NoticeId){
  if(!notifications(current.current.career).some(m=>m.id===id&&m.pending))return;
  setNoticeVisit(n=>n+1);setTab(id==='commercial'?10:12);if(id==='commercial')setShowOffers(true);
 }
 function setTab(next:number){if(next!==12||!MENU_GROUPS[menuGroup].tabs.includes(next))setMenuGroup(MENU_GROUPS.indexOf(groupForTab(next)));setResultId(null);setShowOffers(false);setActiveTab(next);setMenuLevel('page');}
 function openMainMenu(){if(!loaded||busy||onboardingWriting)return;setLegacyHome(false);setMenuLevel('main');}
 function chooseCategory(index:number){if(!loaded||busy)return;setMenuGroup(index);setMenuLevel('category');}
 const category=menuLevel==='page'&&!MENU_GROUPS[menuGroup].tabs.includes(tab)?groupForTab(tab):MENU_GROUPS[menuGroup];
 useEffect(()=>{if(loaded){mainContent.current?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'auto'});}},[loaded,menuLevel,menuGroup,tab]);
 const current=useRef(data),revision=useRef(0),worker=useRef<Worker|null>(null),pending=useRef(new Map<string,{resolve:(s:Session)=>void;reject:(e:Error)=>void;timer:ReturnType<typeof setTimeout>}>()),working=useRef(false),stop=useRef(false),file=useRef<HTMLInputElement>(null);
 current.current=data;
 const d=data.draft,s=data.session,dev=data.development??newDevelopment();
 const playerView=(p:Player):Player=>{const g=growthFor(dev,p.id);return {...p,attrs:g.attrs,overall:g.attrs.reduce((a,b)=>a+b,0)/8};};
 const selected=d.selected.map(id=>playerView(PLAYERS.find(p=>p.id===id)!)),totalSalary=salary(d),rosterLocked=!!data.career||!!s||dev.used||dev.completed>0;
 const scheduled=data.career?nextFixture(data.career):undefined,enemyName=s?.metadata?.opponentId?opponentFor(s.metadata.opponentId).name:scheduled?opponentFor(scheduled.opponentId).name:'Equipe de teste';
 const fam=(p:Player,a:string)=>growthFor(dev,p.id).familiarities[a];
 useEffect(()=>{let active=true;loadWorkspace().then(x=>{if(active){if(x){revision.current=x.revision;if('data' in x){setData(initializeHistory(x.data));setPlans(x.data.buyPreparation??{});setAutoBuy(x.data.autoBuy??false);setSaved(true);}else{setRecovery(x.raw);setError(x.error);}}setLoaded(true);}}).catch(e=>{if(active){setLoaded(true);setError(String(e instanceof Error?e.message:e));}});return()=>{active=false;};},[]);
 useEffect(()=>{const w=new Worker(new URL('../lib/worker.ts',import.meta.url));worker.current=w;
 w.onmessage=e=>{const p=pending.current.get(e.data.id);if(!p)return;clearTimeout(p.timer);pending.current.delete(e.data.id);if(e.data.error)p.reject(new Error(e.data.error));else p.resolve(e.data.session);};
 w.onerror=()=>{for(const p of pending.current.values()){clearTimeout(p.timer);p.reject(new Error('O motor não iniciou. Recarregue para tentar novamente com o progresso salvo.'));}pending.current.clear();};
 return()=>{w.terminate();for(const p of pending.current.values()){clearTimeout(p.timer);p.reject(new Error('Operação encerrada.'));}pending.current.clear();};},[]);
 const filtered=useMemo(()=>PLAYERS.filter(p=>!rosterLocked||d.selected.includes(p.id)).map(playerView).filter(p=>(filter==='Todos'||CLASS[p.main]===filter)&&(country==='Todos'||p.country===country)&&`${p.name} ${p.main} ${p.style}`.toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='potential'?b.potential-a.potential:sort==='overall'?b.overall-a.overall:a.salary-b.salary),[query,filter,country,sort,dev,rosterLocked,d.selected]);
 const metrics=useMemo(()=>s?stats(s):[],[s]);
 const report=tab===4;
 async function persist(next:Workspace){if(recovery){let original;try{original=archiveFromText(recovery);}catch{original=rescueArchive(recovery);}next=addArchive(next,original);}const rev=await commitWorkspace(next,revision.current);revision.current=rev;current.current=next;setData(next);setRecovery(null);setSaved(true);}
 function edit(p:Partial<Draft>){setData(x=>{const draft={...x.draft,...p};return {...x,draft,...(p.selected&&x.trainingPreparation?{trainingPreparation:trainingPreparation(draft,x.trainingPreparation)}:{})};});setSaved(false);}
 function fail(e:unknown){setError(e instanceof Error?e.message:String(e));}
 async function save(){if(working.current)return;working.current=true;setBusy(true);try{await persist(current.current);setNote('Progresso salvo neste navegador.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 function toggle(id:string){if(rosterLocked)return;const sel=d.selected.includes(id)?d.selected.filter(x=>x!==id):[...d.selected,id];if(sel.length<=5)edit({selected:sel});}
 async function configure(){if(working.current)return;working.current=true;setBusy(true);try{if(d.selected.length!==5||totalSalary>12000)throw new Error('Selecione cinco jogadores dentro do teto de 12.000.');const next=d.selected.every(id=>d.assignments[id])&&d.selected.includes(d.igl)?d:suggestAssignments(d,dev);await persist({...current.current,draft:next,session:null});setTab(2);setError('');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function startMatch(){if(working.current)return;if(!confirm(data.career?`Iniciar confronto contra ${enemyName}? A oportunidade de treino de hoje será encerrada.`:`Iniciar partida contra ${d.opponent==='experienced'?'Experiente · atributos 75':d.opponent==='balanced'?'Referência · atributos 60':'Desenvolvimento · atributos 45'}? Um código aleatório será gerado. Cancelar permite revisar a preparação.`))return;working.current=true;setBusy(true);try{validateDraft(d);const next=current.current.career?startCareerMatch(current.current):beginMatch(current.current,newId());next.buyPreparation=Object.fromEntries(next.session!.state.teams.A.map(a=>[a.id,'eco' as const]));await persist(next);setPlans(next.buyPreparation);setTab(3);setError('');setNote('Partida criada. Revise as compras antes de iniciar.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 function requestRestart(organization=false){if(working.current||!loaded)return;setRestartOrganization(organization);setError('');preferences.current?.close();restartDialog.current?.showModal();}
 function reset(){requestRestart(true);}
 async function confirmRestart(){if(working.current)return;working.current=true;setBusy(true);try{let archived;if(recovery){try{archived=archiveFromText(recovery);}catch{archived=rescueArchive(recovery);}}const input=archived?addArchive(current.current,archived):current.current;await persist(restartCareer(input,restartOrganization));setAutoBuy(false);setPlans({});setQuery('');setFilter('Todos');setCountry('Todos');setSort('salary');setLastMs(0);setAccessKey(k=>k+1);setLegacyHome(false);setMenuLevel('main');setError('');setNote(restartOrganization?'Organização reiniciada. Registros preservados no acervo.':'Carreira reiniciada. Identidade mantida e registros preservados no acervo.');restartDialog.current?.close();}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function deleteArchive(id:string){if(working.current||!confirm('Remover este arquivo do acervo? Exporte uma cópia antes. A carreira atual não será alterada.'))return;working.current=true;setBusy(true);try{await persist(removeArchive(current.current,id));setNote('Arquivo removido do acervo.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}

 async function importFile(e:ChangeEvent<HTMLInputElement>){const f=e.target.files?.[0];e.target.value='';if(!f||working.current)return;working.current=true;setBusy(true);try{if(f.size>SAVE_LIMIT+transferOverhead)throw new Error('Arquivo maior que 64 MB.');const text=importTransfer(await f.text());if(JSON.parse(text)?.format==='esports-manager-history'&&JSON.parse(text)?.engine===ENGINE_VERSION){const next=mergeHistory(current.current,readHistory(text));await persist(next);setTab(7);setError('');setNote('Histórico importado sem substituir a partida ou o treinamento atuais.');return;}const {data:next,notice,archiveOnly}=prepareImport(text);if(archiveOnly){if(!confirm(notice+' Adicionar ao acervo?'))return;let merged=current.current;for(const a of next.archives??[])merged=addArchive(merged,a);await persist(merged);setTab(11);setError('');setNote('Arquivo adicionado ao acervo para consulta.');return;}if(!confirm(notice+' O progresso atual será substituído. Continuar?'))return;await persist(next);setAccessKey(k=>k+1);setPlans(next.buyPreparation??{});setAutoBuy(next.autoBuy??false);if(next.onboarding&&!next.career&&!next.session){setLegacyHome(false);setMenuLevel('main');}else setTab(next.session?(next.session.state.phase==='finished'?4:3):1);setError('');setNote('Salvamento importado.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 function compute(session:Session,command:RoundCommand){return new Promise<Session>((resolve,reject)=>{if(!worker.current){reject(new Error('Motor indisponível. Recarregue a página.'));return;}const id=newId(),timer=setTimeout(()=>{pending.current.delete(id);worker.current?.terminate();worker.current=null;reject(new Error('O cálculo demorou mais que o esperado. A rodada anterior está salva; recarregue para retomar.'));},30000);pending.current.set(id,{resolve,reject,timer});worker.current.postMessage({id,session,command});});}
 async function processNpcPending(){
  let m=current.current.career?pendingNpc(current.current.career):undefined;
  while(m){let match=createNpcSession(m);while(match.state.phase!=='finished'){setNote(`Calculando ${opponentFor(m.a).tag} × ${opponentFor(m.b).tag} · rodada ${match.state.rounds+1}…`);match=await compute(match,npcCommand(m,match));}
   await persist(acceptNpcResult(current.current,m.id,match));m=pendingNpc(current.current.career!);
  }
 }
 async function closeRoundResult(){
  const decisive=roundResult?.state.phase==='finished';
  setRoundResult(null);
  if(!decisive){playButton.current?.focus({preventScroll:true});return;}
  focusAnalysis.current=true;
  setTab(4);
  working.current=true;
  setBusy(true);
  try{await processNpcPending();}catch(e){fail(e);}finally{working.current=false;setBusy(false);}
 }
 useEffect(()=>{
  if(tab===4&&focusAnalysis.current){
   focusAnalysis.current=false;
   mainContent.current?.querySelector<HTMLElement>('.section-heading h1')?.focus();
  }
 },[tab]);
 async function processRound(){if(working.current)return;working.current=true;setBusy(true);setError('');try{await processNpcPending();setTab(9);setNote('Resultados da rodada salvos.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function run(all:boolean){if(working.current||!s||s.state.phase==='finished')return;working.current=true;stop.current=false;setBusy(true);setError('');setNote('Preparação de 5 s simulados e cálculo da próxima rodada…');
 try{let session=s,count=0;while(session.state.phase!=='finished'&&!stop.current){
  const buys:BuyPlan=all&&autoBuy?automaticBuys(session):Object.fromEntries(session.state.teams.A.map(a=>[a.id,plans[a.id]??'eco']));
  const command:RoundCommand={id:newId(),revision:session.state.rounds,buys,plans:{A:current.current.draft.plan,B:session.metadata?.opponentId?clubPlan(session.metadata.opponentId,session.seed,session.state.rounds):{attack:'fast',defense:'balanced',site:'A'}}};
  const start=performance.now(),next=await compute(session,command);setLastMs(Math.round(performance.now()-start));
  // Confirm the round atomically before showing its outcome or continuing.
  if(next.state.phase==='finished'&&next.metadata)next.metadata={...next.metadata,finishedAt:new Date().toISOString()};
  await persist(current.current.career?acceptCareerResult(current.current,next):archiveResult({...current.current,session:next}));session=next;count++;setNote(`Rodada ${session.state.rounds} salva.`);
  if(!all){setRoundResult(session);return;}
  if(count>=30||isRegulationSideSwitch(session.state.rounds)||session.state.rounds===24)break;
  await new Promise(r=>setTimeout(r,speed==='normal'?650:40));
 }
 if(session.state.phase==='finished'){setTab(4);await processNpcPending();setNote(current.current.career?.circuit?.closed?'Circuito concluído. Classificação e premiação salvas.':current.current.career?.circuit?'Partida e resultados da rodada salvos.':'Partida concluída e salva.');}else if(isRegulationSideSwitch(session.state.rounds)||session.state.rounds===24)setNote('Sequência pausada na mudança de fase. Revise estratégia e compras para continuar.');else if(count>=30)setNote('Sequência pausada após 30 rodadas. Você pode continuar; a prorrogação não tem vencedor forçado.');
 }catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 function exportProgress(){download(`nexus-beta-${BETA_VERSION}-${d.tag.toLowerCase()}.json`,recovery??exportTransfer(encodeSave(current.current)));}
 function diagnostic(){download('nexus-diagnostico.json',JSON.stringify({kind:'diagnostic',...(experimental?{environment:'ttt-p00'}:{}),beta:BETA_VERSION,engine:ENGINE_VERSION,error,browser:navigator.userAgent,lastRoundMs:lastMs,save:JSON.parse(encodeSave(current.current))}));}
 function updatePlans(p:Record<string,Plan>){setPlans(p);setData(x=>({...x,buyPreparation:p}));setSaved(false);}
 async function removeHistory(id:string){if(working.current)return;working.current=true;setBusy(true);try{await persist(deleteHistory(current.current,id));setError('');setNote('Partida removida do histórico.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function chooseAutoBuy(value:boolean){if(working.current)return;working.current=true;setBusy(true);try{await persist({...current.current,autoBuy:value});setAutoBuy(value);setError('');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function changeTraining(choice:TrainingPreparation){if(working.current)return;working.current=true;setBusy(true);try{const x=current.current;if(x.session||x.development?.used)throw new Error('A sessão desta partida está encerrada.');await persist({...x,trainingPreparation:trainingPreparation(x.draft,choice)});setError('');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function train(choice:TrainingChoice){if(working.current)return;working.current=true;setBusy(true);try{const x=current.current;const draft=x.draft.selected.every(id=>x.draft.assignments[id])?x.draft:suggestAssignments(x.draft,dev);validateDraft(draft);if(x.career){await persist(trainCareer({...x,draft},choice));}else{const next=previewTraining(x.development??newDevelopment(),x.draft.selected,choice);await persist({...x,draft,development:next.development,trainingPreparation:undefined});}setTab(x.career?8:2);setError('');setNote(x.career?'Treino confirmado e salvo. Escolha o próximo passo no calendário.':'Treino confirmado e salvo.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function skipTraining(){if(working.current)return;working.current=true;setBusy(true);try{const x=current.current,development=structuredClone(x.development??newDevelopment());if(development.used||development.matchId)throw new Error('Preparação já confirmada.');if(x.draft.selected.length!==5)throw new Error('Selecione os cinco titulares.');const draft=x.draft.selected.every(id=>x.draft.assignments[id])?x.draft:suggestAssignments(x.draft,dev);validateDraft(draft);if(x.career){await persist(skipCareerTraining({...x,draft}));}else{development.used=true;await persist({...x,draft,development,trainingPreparation:undefined});}setTab(x.career?8:2);setError('');setNote(x.career?'Treino de hoje pulado. Escolha o próximo passo no calendário.':'Treino pulado nesta preparação.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function prepareNext(){if(working.current)return;working.current=true;setBusy(true);try{await persist(current.current.career?releaseCareerMatch(current.current):nextMatch(current.current));setPlans({});setTab(current.current.career?8:5);setError('');setNote(current.current.career?'Confronto preservado. Avance o calendário para liberar o próximo dia.':'Nova partida: evolução preservada e uma sessão disponível.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function openCareer(){if(working.current)return;if(!confirm('Confirmar cinco contratos de 365 dias e inscrição de 1.000? Caixa inicial de 30.000; saldo após inscrição 29.000. A evolução começa do catálogo. O histórico concluído será preservado.'))return;working.current=true;setBusy(true);try{const x=current.current,draft=x.draft.selected.every(id=>x.draft.assignments[id])&&x.draft.selected.includes(x.draft.igl)?x.draft:suggestAssignments(x.draft);validateDraft(draft);await persist(startCircuitCareer({...x,draft},newId()));setGuideOffer(true);setMenuLevel('main');setError('');setNote('Ciclo iniciado no dia 1. Adversários com atributos fixos.');}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 async function calendarAdvance(mode:'day'|'event'){if(working.current)return;try{const preview=advancePreview(current.current,mode);if(preview.lost>0&&!confirm(`Avançar ao dia ${preview.target}? ${preview.lost} oportunidade(s) de treino serão perdidas. Nenhum treino será realizado automaticamente.`))return;working.current=true;setBusy(true);await persist(advanceCareer(current.current,mode));setPlans({});setTab(8);setError('');setNote(`Calendário salvo: dia ${preview.target}.`);}catch(e){fail(e);}finally{working.current=false;setBusy(false);}}
 function nav(i:number){if(busy||!loaded)return;if(i===2&&!s){if(d.selected.length!==5){setTab(1);return;}void configure();return;}if(i===3&&!s){setTab(2);return;}if(i===4&&!s?.records.length&&!data.previous&&!data.legacyReport)return;setTab(i);setError('');}
 const coverage=[...new Set(selected.map(p=>CLASS[d.assignments[p.id]?.agent??p.main]))];
 function unavailableTab(index:number){if(index===3&&!s)return 'Inicie uma partida pela Preparação.';if(index===4&&!s?.records.length&&!data.previous&&!data.legacyReport)return 'Disponível após a primeira rodada concluída.';return undefined;}
 const firstAccess=menuLevel==='main'&&!legacyHome&&!data.career&&!s&&!dev.used&&!dev.completed;
 async function saveOnboarding(draft:Draft,onboarding:Onboarding){
  const x=current.current;
  try{await persist({...x,draft,onboarding,trainingPreparation:x.trainingPreparation&&draft.selected.length?trainingPreparation(draft,x.trainingPreparation):undefined});}
  catch(e){setSaved(false);throw e;}
 }
 async function finishOnboarding(draft:Draft,onboarding:Onboarding){
  if(working.current)throw new Error('Aguarde a gravação em andamento.');
  working.current=true;setBusy(true);
  try{await persist(registerCircuit({...current.current,draft,onboarding},newId()));setError('');setNote('Inscrição confirmada. Sua equipe está no circuito.');setGuideOffer(true);setMenuLevel('main');}
  finally{working.current=false;setBusy(false);}
 }
 return <div className="shell category-shell" data-first-access={firstAccess||undefined} data-reduce-motion={reduceMotion} style={{'--team-accent':d.color} as CSSProperties}>
 <a className="skip-link" href="#main-content">Pular para o conteúdo</a>
 <div className="main"><header className="topbar category-topbar">
 <button type="button" className="category-brand" aria-label="NEXUS — menu principal" disabled={!loaded||busy} onClick={openMainMenu}><ProductLogo/></button>
 <div className="top-context"><nav className="category-breadcrumbs" aria-label="Caminho de navegação"><button type="button" onClick={openMainMenu} disabled={!loaded||busy} aria-current={menuLevel==='main'?'page':undefined}>Menu principal</button>{menuLevel!=='main'&&<><span aria-hidden="true">/</span><button type="button" disabled={busy} onClick={()=>chooseCategory(MENU_GROUPS.indexOf(category))} aria-current={menuLevel==='category'?'page':undefined}>{category.name}</button></>}{menuLevel==='page'&&<><span aria-hidden="true">/</span><span aria-current="page">{tabs[tab]}</span></>}</nav><span className="top-calendar">{data.career?`Ciclo de 28 dias · Dia ${data.career.day}`:'Preparação da organização'}</span></div>
 <div className="category-top-actions"><NotificationPanel career={data.career} disabled={!loaded||busy||onboardingWriting||!!recovery} sync={syncInbox} read={markRead} visit={visitNotice}/>{menuLevel!=='main'&&<button type="button" className="secondary category-back" onClick={openMainMenu} disabled={!loaded||busy}><UiIcon name="collapse"/>Voltar ao menu principal</button>}<span className={`save-indicator ${saved&&!onboardingWriting?'ok':''}`}>{onboardingWriting?'Gravando…':saved?'● Salvo no dispositivo':'○ Alterações locais'}</span><span className="org-badge"><Mark kind={d.crest}/>{d.tag}</span><button className="icon-button" disabled={busy||!loaded||onboardingWriting} title="Opções" aria-label="Abrir preferências" onClick={()=>preferences.current?.showModal()}><UiIcon name="settings"/><span className="fa-options-label">Opções</span></button></div>
 </header>
 {roundResult&&<dialog ref={resultDialog} className="preferences-dialog" aria-labelledby="round-result-title" onClose={()=>void closeRoundResult()}>
  <RoundOutcome session={roundResult}/>
  <button className="primary" autoFocus onClick={()=>resultDialog.current?.close()}>Continuar</button>
 </dialog>}
 <dialog ref={preferences} className="preferences-dialog" aria-labelledby="preferences-title"><div className="panel-title"><h2 id="preferences-title">Preferências e dados</h2><button className="icon-button" aria-label="Fechar preferências" onClick={()=>preferences.current?.close()}><UiIcon name="close"/></button></div><p>Preferências salvas somente neste navegador.</p><label className="check-label"><input type="checkbox" checked={reduceMotion} onChange={e=>motionPreference(e.target.checked)}/>Sempre reduzir movimentos</label><p className="small muted">A preferência do sistema também é respeitada. Esta opção não altera o ritmo da simulação.</p><details><summary>Ajuda</summary><button className="secondary" onClick={()=>roleHelp.current?.showModal()}>Funções táticas</button></details><h3>Seu progresso</h3><p className="small">Exporte uma cópia para guardar ou levar a outro dispositivo.</p><p className="small">Saves de motores anteriores que não possam continuar podem ser preservados no Acervo para consulta e exportação. Importar um save compatível substitui o progresso atual após confirmação.</p><div className="button-row"><button className="secondary" onClick={exportProgress} disabled={!loaded}>Exportar progresso</button><button className="secondary" onClick={()=>{preferences.current?.close();file.current?.click();}} disabled={busy}>Importar progresso</button></div><button className="critical-button" disabled={busy} onClick={()=>requestRestart(false)}>Reiniciar carreira</button><button className="critical-button" disabled={busy} onClick={()=>{preferences.current?.close();void reset();}}>Reiniciar organização</button><p className="small muted">Carreira mantém a identidade da organização. Organização também redefine nome, sigla, cor e escudo. Ambas preservam os registros no acervo.</p></dialog>
 <RoleHelp dialog={roleHelp}/>
 <RestartDialog dialogRef={restartDialog} organization={restartOrganization} busy={busy} error={error} onExport={exportProgress} onCancel={()=>restartDialog.current?.close()} onConfirm={confirmRestart}/>
 <input ref={file} type="file" accept=".json,application/json" hidden onChange={importFile}/>
 <main ref={mainContent} className={`content ${menuLevel!=='page'?'category-menu-content':''}`} id="main-content" tabIndex={-1} aria-busy={busy}>
 {menuLevel==='page'&&data.career&&<div className="calendar-banner"><button className="text-button" onClick={()=>setTab(8)}>Calendário · Dia {data.career.day} de 28</button><span>Treino {dayClosed(data.career)?'encerrado':'disponível'} · Adversários fixos</span></div>}
 {error&&<div className="notice error" role="alert"><div><b>Precisamos da sua atenção</b><p>{error}</p></div><button onClick={diagnostic}>Baixar diagnóstico</button></div>}
 {note&&<div className="notice" role="status"><span>{note}</span><button aria-label="Fechar aviso" onClick={()=>setNote('')}>×</button></div>}
 {menuLevel==='page'&&!!data.archives?.length&&!data.career&&<div className="notice">Há registros preservados no acervo. Eles não concedem XP ou caixa à nova carreira. <button className="text-button" onClick={()=>setTab(11)}>Abrir acervo</button></div>}
 {recovery&&<section className="panel"><h1>Seu arquivo foi preservado.</h1><p>Este progresso não pode continuar nesta versão. Exporte o original; ao confirmar a importação ou o reinício, uma cópia também será guardada no acervo, sujeita ao limite de 64 MB. A partida antiga permanece apenas para consulta.</p><div className="button-row"><button className="primary" onClick={exportProgress}>Exportar arquivo preservado</button><button className="secondary" disabled={busy} onClick={()=>file.current?.click()}>Importar outro arquivo</button><button className="secondary" disabled={busy} onClick={reset}>Reiniciar com esta versão</button></div></section>}
 {!loaded?<div className="panel loading">Abrindo seu centro de comando…</div>:recovery?null:firstAccess?<FirstAccess key={accessKey} workspace={data} save={saveOnboarding} enroll={finishOnboarding} onWriting={setOnboardingWriting} help={()=>roleHelp.current?.showModal()} openRecords={()=>{setLegacyHome(true);setTab(data.archives?.length?11:7);}}/>:menuLevel==='main'?<>{data.career&&<TrainingDesk key={data.career.id} offer={guideOffer&&!s&&!data.career.fixtures.some(f=>f.result)} dismissOffer={()=>setGuideOffer(false)} disabled={busy} returnHint={s&&s.state.phase!=='finished'?'Sua partida oficial aguarda na Central.':data.career.agendaCompleted?'Consulte os resultados do circuito na Central.':data.career.fixtures.some(f=>f.result)?'Retome seu circuito pelo próximo passo da Central.':'Siga o próximo passo da Central para preparar sua estreia.'}/>}
 {offersAvailable(data.career)&&<section className="panel"><h2>Sua organização recebeu duas propostas de patrocínio</h2><button className="primary" disabled={busy} onClick={()=>{setTab(10);setShowOffers(true);}}>Ver propostas</button></section>}<CommandHome workspace={data} busy={busy} onCategory={chooseCategory} onOpen={nav} onReport={id=>{setTab(7);setResultId(id);}}/></>:menuLevel==='category'?<CategoryMenu group={category} workspace={data} onOpenTab={nav} disabled={busy} unavailable={unavailableTab}/>:<>
 <CategoryTabs group={category} tab={tab} onOpenTab={nav} disabled={busy} unavailable={unavailableTab}/>
 {tab===11&&<ArchivePanel workspace={data} busy={busy} onExport={text=>download('nexus-arquivo-original.json',text)} onRemove={deleteArchive}/>}
 {tab===9&&<CircuitPanel workspace={data} busy={busy} onProcess={processRound}/>}
 {tab===12&&<StaffPanel key={noticeVisit} w={data} busy={busy} submit={staffOffer}/>}
 {tab===10&&<SponsorFinance key={noticeVisit} workspace={data} startOffers={showOffers} busy={busy} sign={sign}/>}
 {tab===8&&<CalendarPanel workspace={data} busy={busy} onStart={openCareer} onAdvance={calendarAdvance} onTrain={()=>setTab(5)} onPrepare={()=>setTab(2)} onProcessNpc={processRound}/>}
 {tab===0&&<>
 <HomeDashboard workspace={data} busy={busy} onRoster={()=>setTab(1)} onPlan={()=>void configure()} onPrepare={()=>setTab(2)} onCalendar={()=>setTab(8)} onTrain={()=>setTab(5)} onMatch={()=>setTab(3)} onReport={()=>setTab(4)}/>
 <div className="overview-grid"><div className="stat-card"><span>JOGADORES DISPONÍVEIS</span><strong>24<small>perfis únicos</small></strong><p>Experiência ou potencial? A escolha é sua.</p></div><div className="stat-card"><span>TETO SALARIAL MENSAL</span><strong>12.000<small>créditos de gestão</small></strong><p>Dinheiro da organização separado dos rounds.</p></div><div className="stat-card"><span>AGENTES E HABILIDADES</span><strong>8 <small>agentes · 32 habilidades</small></strong><p>Quatro classes. Diferentes composições.</p></div></div>
 <div className="two-columns"><section className="panel"><div className="panel-title"><h2>Sua organização</h2><span className="pill">PERSONALIZAR</span></div><div className="form-grid"><Field label="Nome da organização"><input value={d.org} maxLength={40} onChange={e=>edit({org:e.target.value})} disabled={!!s}/></Field><Field label="Sigla"><input value={d.tag} maxLength={5} onChange={e=>edit({tag:e.target.value.toUpperCase()})} disabled={!!s}/></Field></div><div className="identity-row"><Field label="Cor principal"><input aria-label="Cor principal" type="color" value={d.color} onInput={e=>edit({color:e.currentTarget.value})} onChange={e=>edit({color:e.target.value})} disabled={!!s}/></Field><div><span className="label">Escudo</span><div className="crest-options">{[0,1,2].map(i=><button aria-label={`Escudo ${i+1}`} aria-pressed={d.crest===i} key={i} onClick={()=>edit({crest:i})} disabled={!!s} className={d.crest===i?'chosen':''}><Mark kind={i}/></button>)}</div></div></div><div className="button-row"><button className="secondary" onClick={save} disabled={busy}>Salvar organização</button><button className="text-button" onClick={exportProgress}>Exportar</button><button className="text-button" disabled={busy} onClick={()=>file.current?.click()}>Importar</button></div></section><section className="panel"><div className="panel-title"><h2>Partida e desenvolvimento</h2><span className="pill">BASE DO {BETA_LABEL.toUpperCase()}</span></div><ol className="steps"><li><b>Contratação com escolhas reais</b><p>Compare atributos, mental e potencial dentro do orçamento.</p></li><li><b>Composição e economia</b><p>Agentes, responsabilidades e recursos para os cinco.</p></li><li><b>Treino e agentes</b><p>Uma sessão por dia no calendário; experiência e familiaridade persistentes.</p></li></ol><p className="small muted">Jogo fictício independente. O equilíbrio está em avaliação. O circuito atual tem 28 dias; novas etapas de carreira e contas online virão depois.</p></section></div>
 </>}
 {tab===1&&<>
 <Section eyebrow={rosterLocked?'01 / SEU ELENCO':'01 / RECRUTAMENTO'} title={rosterLocked?'Os jogadores da sua equipe.':'Cinco escolhas. Uma equipe.'} description={rosterLocked?'Consulte os titulares vinculados à sua organização, seus atributos atuais e salários.':'Monte um elenco que caiba no orçamento e combine com sua forma de jogar. Potencial é uma possibilidade de crescimento, não força imediata.'}/>
 <div className="budget-strip"><div><small>TITULARES</small><strong>{d.selected.length}<span>/ 5</span></strong></div><div><small>SALÁRIO MENSAL</small><strong className={totalSalary>12000?'danger':''}>{fmt(totalSalary)}<span>/ 12.000</span></strong></div><div><small>DISPONÍVEL NO TETO</small><strong>{fmt(12000-totalSalary)}</strong></div><button className="primary" onClick={configure} disabled={rosterLocked||d.selected.length!==5||totalSalary>12000||busy}>Preparar meu time</button></div>
 {rosterLocked&&<div className="notice">Titulares vinculados à organização. Nova partida preserva o elenco e os treinos; reiniciar organização permite outra contratação.</div>}
 <div className="filters"><input aria-label="Buscar jogador" placeholder="Buscar jogador, agente ou função…" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="Filtrar classe" value={filter} onChange={e=>setFilter(e.target.value)}>{['Todos','Duelista','Iniciador','Controlador','Sentinela'].map(x=><option key={x}>{x}</option>)}</select><select aria-label="Filtrar país" value={country} onChange={e=>setCountry(e.target.value)}><option value="Todos">Todos os países</option>{[...new Set(PLAYERS.map(p=>p.country))].sort().map(x=><option key={x} value={x}>{countryLabel(x)}</option>)}</select><select aria-label="Ordenar jogadores" value={sort} onChange={e=>setSort(e.target.value)}><option value="salary">Menor salário</option><option value="overall">Maior nota geral</option><option value="potential">Maior potencial</option></select></div>
 <div className="roster-grid">{filtered.map(p=><PlayerCard key={p.id} p={p} selected={d.selected.includes(p.id)} disabled={d.selected.length===5} locked={rosterLocked} toggle={()=>toggle(p.id)}/>)}</div>
 {!filtered.length&&<p role="status">Nenhum jogador corresponde aos filtros. Limpe a busca ou altere os filtros para ver {rosterLocked?'seu elenco':'os jogadores disponíveis'}.</p>}
 <div className="selection-footer"><span>{selected.length?selected.map(p=>p.name).join(' · '):'Escolha seus primeiros jogadores para começar.'}</span>{!rosterLocked&&<small>Saldo inicial da organização: 30.000 cr. · Salário não é descontado nesta partida de teste.</small>}</div>
 </>}
 {tab===7&&officialMatch&&<section aria-label="Relatório do confronto oficial">
  <button className="secondary" onClick={openMainMenu}>Voltar à Central</button>
  <h2>{opponentFor(officialMatch.b).name} · Dia {officialMatch.day}</h2>
  {detailedMatch?<MatchDetails session={detailedMatch}/>:<div className="panel">
   <h3>Registro do circuito · {officialMatch.result!.score.A} × {officialMatch.result!.score.B}</h3>
   <p>O histórico detalhado desta partida está indisponível. O circuito preservou as estatísticas e os planos por round.</p>
   <CircuitMatchRecord match={officialMatch} workspace={data}/>
  </div>}
 </section>}
 {tab===7&&!officialMatch&&<HistoryPanel history={data.history??[]} onDelete={removeHistory} disabled={busy} onImport={()=>file.current?.click()}/>}
 {tab===5&&<TrainingPanel draft={d} development={dev} day={data.career?.day} preparation={data.trainingPreparation} onChange={changeTraining} saved={saved} onConfirm={train} onSkip={skipTraining} onBack={()=>setTab(data.career?8:2)} disabled={busy}/>}{tab===6&&<AgentsPanel draft={d} development={dev}/>}
 {tab===4&&!s&&(data.previous||data.legacyReport)&&<PastReport session={(data.previous??data.legacyReport!.session)} legacy={!data.previous}/>}
 {tab===2&&<>
 <Section eyebrow="02 / PREPARAÇÃO" title="Central de Planejamento Tático" description={d.org}/>
 {selected.length!==5?<div className="panel"><p>Selecione cinco jogadores para preparar a equipe.</p><button className="primary" onClick={()=>setTab(1)}>Ir ao elenco</button></div>:<>
 <section className="panel"><h2>Confronto</h2>{data.career?<><p><b>{enemyName}</b> · Dia {scheduled?.day??data.career.day} · {scheduled?MAP_NAMES[scheduled.map]:MAP_NAMES[d.map]}</p><p className="small">Atributos e familiaridades adversários fixos. O treino de hoje é opcional e deve ocorrer antes da partida.</p></>:<div className="form-grid"><Field label="Cenário"><select value={d.map} disabled={!!s} onChange={e=>edit({map:e.target.value as Draft['map']})}><option value="doca-v2">Doca V2</option></select></Field><Field label="Adversário sintético"><select value={d.opponent} disabled={!!s} onChange={e=>edit({opponent:e.target.value as Draft['opponent']})}><option value="development">Desenvolvimento · atributos 45</option><option value="balanced">Referência · atributos 60</option><option value="experienced">Experiente · atributos 75</option></select></Field></div>}
 {data.career?.circuit&&<details className="prep-fold"><summary>Consultar prévia adversária</summary><OpponentPreview workspace={data}/></details>}</section>
 <section className="panel"><h2>Composição da equipe</h2><ul className="prep-lineup">{selected.map(p=>{const assignment=d.assignments[p.id];return <li key={p.id}><strong>{p.name}{d.igl===p.id?' · IGL':''}</strong><small>{assignment?.agent??p.main} · {ROLE_NAMES[assignment?.role??p.style]}</small></li>;})}</ul>
 <details className="prep-fold"><summary>Editar composição e IGL</summary>
 <div className="panel-title"><span className="muted">{d.org} · {fmt(totalSalary)} cr./mês</span><button className="secondary small-button" onClick={()=>{setData({...data,draft:suggestAssignments(d,dev)});setSaved(false);}} disabled={!!s}>Sugerir agentes e IGL</button></div>
 <AssignmentCards players={selected} draft={d} development={dev} disabled={!!s} onChange={edit}/>
 {!selected.some(p=>d.assignments[p.id]?.role==='Entry')&&<div className="notice">Sem Entry designado: o avanço segue o plano e os contatos observados. O Second não assume automaticamente a abertura. Essa composição continua permitida.</div>}
 <div className="coverage"><span>Classes presentes:</span>{coverage.map(x=><span className="pill" key={x}>{x}</span>)}{coverage.length<4&&<span className="warning">Composição com {4-coverage.length} classe(s) ausente(s). Escolha permitida.</span>}</div>
 </details></section>
 <PreparationPlans players={selected.map(p=>({id:`A:${p.id}`,name:p.name,agent:d.assignments[p.id]?.agent??p.main as Agent}))} plan={d.plan} disabled={!!s||busy} onChange={plan=>edit({plan})}/>
 <details className="panel prep-fold"><summary>Consultar mapa · {MAP_NAMES[d.map]}</summary><TacticalMap key={d.map} map={d.map}/></details>
 <div className="button-row end"><button className="secondary" onClick={()=>setTab(1)}>Revisar elenco</button><button className="primary" onClick={!data.career&&!dev.used?()=>setTab(5):startMatch} disabled={!!s||busy||!!data.career&&!currentFixture(data.career)}>{!data.career&&!dev.used?'Ir para o treinamento':'Confirmar e ir à partida'}</button></div>
 </>}
 </>}
 {(tab===3||tab===4)&&s&&<>
 <Section eyebrow={report?'04 / ANÁLISE':'03 / CENTRO DE PARTIDA'} title={report?'Cada rodada conta uma história.':'Leia o jogo. Escolha a próxima jogada.'} description={`${MAP_NAMES[s.map]} · ${s.state.phase==='finished'?'Partida encerrada':`Próxima rodada: ${s.state.rounds+1} · ${nextSide(s)}`} · Código ${s.seed}`}/>
 {!report&&s.state.phase==='buy'&&<section className="notice" aria-label="Preparação do round"><b>Preparação · 5 segundos simulados</b><p>Revise compras, estratégias e distribuição antes de confirmar. Na preparação, os jogadores ficam nas bases; disparos, habilidades e objetivos só são liberados para os dois times ao iniciar a ação. O tempo de ação começa depois.</p></section>}
 <div className="scoreboard"><div className="score-team"><span className="score-crest"><Mark kind={d.crest}/></span><div><small>SUA EQUIPE</small><h2>{d.org}</h2><span>{d.tag}</span></div></div><div className="score"><strong>{s.state.score.A}</strong><span>:</span><strong>{s.state.score.B}</strong><small>{s.state.phase==='finished'?(s.state.winner===null?'EMPATE':s.state.winner==='A'?'VITÓRIA':'DERROTA'):'EM ANDAMENTO'}</small></div><div className="score-team opponent"><div><small>{s.metadata?.opponentId?'ADVERSÁRIO DO CICLO':'EQUIPE SINTÉTICA'}</small><h2>{enemyName}</h2><span>{s.metadata?.opponentId?'Atributos fixos':d.opponent==='development'?'Atributos 45':d.opponent==='balanced'?'Atributos 60':'Atributos 75'}</span></div><span className="opponent-icon">T</span></div></div>
 <div className="round-track" aria-label="Histórico de rodadas">{s.records.length?s.records.map((r,i)=><span title={`Rodada ${i+1}: ${r.result.winner==='A'?'vitória':'derrota'} — ${reasonText(r.result.reason)}`} className={r.result.winner==='A'?'win':'loss'} key={i}>{i+1}</span>):<p className="small muted">O histórico aparecerá após a primeira rodada.</p>}</div>
 {!report&&s.state.phase!=='finished'&&<>
 {s.state.phase==='buy'&&isRegulationSideSwitch(s.state.rounds)&&<div className="notice">Troca de lados: sua equipe começa a rodada {s.state.rounds+1} em {nextSide(s).toLowerCase()}. {s.state.rounds===12?'Saldos e equipamentos serão reiniciados.':'Saldos e equipamentos são mantidos.'} Revise estratégia e compras.</div>}{s.state.phase==='buy'&&s.state.rounds===24&&<div className="notice">Prorrogação: kit fornecido; vitória por dois após um par de lados. Se o placar continuar igual, outro par será disputado.</div>}
 <div className="two-columns match-columns"><EconomyPanel session={s} plans={plans} setPlans={updatePlans} disabled={busy}/>
 <section className="panel"><h2>Instruções do treinador</h2>{tacticFields()}<button className="secondary" disabled={busy||s.state.rounds>=24} onClick={()=>updatePlans(Object.fromEntries(s.state.teams.A.map(a=>[a.id,automaticBuys(s)])))}>Sugerir compras editáveis</button><label className="check-label"><input type="checkbox" checked={autoBuy} disabled={busy} onChange={e=>void chooseAutoBuy(e.target.checked)}/>Usar compras automáticas ao simular sequência</label><p className="small muted">Ao jogar uma rodada, as escolhas manuais acima sempre são usadas. A sequência mantém os planos escolhidos e pausa na troca de lados e na prorrogação. Compras na sequência: {autoBuy?'automáticas, recalculadas por rodada':'manuais, repetindo as escolhas acima'}.</p><Field label="Ritmo entre rodadas automáticas"><select value={speed} disabled={busy} onChange={e=>setSpeed(e.target.value)}><option value="normal">Normal</option><option value="fast">Acelerado</option></select></Field><div className="match-actions"><button ref={playButton} className="primary" disabled={busy} onClick={()=>run(false)}>{busy?'Processando…':'Confirmar compras e jogar rodada'}</button><button className="secondary" disabled={busy} onClick={()=>run(true)}>Simular até a próxima pausa</button>{busy&&<button className="secondary" onClick={()=>{stop.current=true;setNote('A sequência será pausada após salvar a rodada em cálculo.');}}>Pausar sequência</button>}</div><p className="small muted">Acompanhamento por rodada. A velocidade altera apenas o intervalo de exibição. Cada resultado é salvo antes de avançar.</p>{lastMs>0&&<p className="small muted">Último cálculo local: {fmt(lastMs)} ms.</p>}</section></div>
 </>}
 <AnalysisPanel session={s}/><RoundReview session={s}/>
 <section className="panel"><div className="panel-title"><h2>Desempenho do elenco</h2><span className="pill">{s.state.rounds} RODADAS</span></div><div className="table-scroll"><table><thead><tr><th>Jogador / agente</th><th>Eliminações</th><th>Mortes</th><th>1ª elim.</th><th>1ª morte</th><th>Trades</th><th>Utilitários</th><th>Plants</th><th>Desarmes</th><th>Gasto</th></tr></thead><tbody>{metrics.filter(p=>p.team==='A').map(p=><tr key={p.id}><td><b>{p.name}</b><small>{p.agent}</small></td><td>{p.kills}</td><td>{p.deaths}</td><td>{p.firstKills}</td><td>{p.firstDeaths}</td><td>{p.trades}</td><td>{p.utility}</td><td>{p.plants}</td><td>{p.defuses}</td><td>{fmt(p.spent)}</td></tr>)}</tbody></table></div><p className="small muted">Trade: eliminar, em até 5 s, o adversário que acabou de eliminar um aliado. Utilitários: habilidades efetivamente concluídas. Esses números ajudam a leitura; não são uma nota completa de cada função.</p></section>
 {report&&<div className="two-columns"><section className="panel"><h2>Leitura do confronto</h2><div className="report-fact"><span>Primeiras eliminações da sua equipe</span><b>{metrics.filter(p=>p.team==='A').reduce((n,p)=>n+p.firstKills,0)} / {s.state.rounds}</b></div><div className="report-fact"><span>Plants / desarmes da sua equipe</span><b>{metrics.filter(p=>p.team==='A').reduce((n,p)=>n+p.plants,0)} / {metrics.filter(p=>p.team==='A').reduce((n,p)=>n+p.defuses,0)}</b></div><div className="report-fact"><span>Rodadas com kit solicitado incompleto</span><b>{s.records.filter(r=>previewRound({...s,state:stateBefore(s,r.command.revision)},r.command.buys).warnings.A.length>0).length}</b></div><p className="small muted">A leitura usa os acontecimentos registrados. Resultado e correlação não provam sozinhos a causa de uma derrota. O potencial orienta a evolução; atributos e familiaridades treinados são usados na próxima partida.</p></section><section className="panel"><h2>Próximo teste</h2><p>A próxima partida recebe um novo código aleatório. Consulte ou exporte o histórico para comparar jogos; os códigos permitem reprodução técnica dos testes.</p><div className="button-row"><button className="primary" disabled={busy} onClick={prepareNext}>{data.career?'Voltar ao calendário':'Nova partida com o elenco'}</button><button className="secondary" onClick={()=>saveDownload(`partida-${s.id}.json`,historyJSON([s]))}>Exportar partida</button><button className="secondary" onClick={()=>setTab(7)}>Ver histórico</button></div><button className="text-button" onClick={diagnostic}>Baixar diagnóstico para avaliação</button></section></div>}
 {!report&&<div className="button-row end"><button className="secondary" disabled={busy||!s.records.length} onClick={()=>setTab(4)}>Ver relatório parcial</button></div>}
 </>}
 </>}
 {loaded&&!recovery&&menuLevel==='main'&&!firstAccess&&<div className="category-data-tools"><p>Progresso salvo neste navegador.<br/>{BUILD_LABEL}</p><div className="button-row"><button className="text-button" onClick={exportProgress} disabled={busy}>Exportar progresso</button><button className="text-button" onClick={()=>file.current?.click()} disabled={busy}>Importar progresso</button><button className="text-button" onClick={()=>preferences.current?.showModal()} disabled={busy}>Preferências e dados</button></div></div>}
 {menuLevel==='page'&&<footer className="footer"><span className="footer-brand"><ProductLogo/><b>{BUILD_LABEL}</b></span><span>Connect. Dominate. Ascend.</span><button className="critical-button" onClick={()=>requestRestart(false)} disabled={busy||!loaded}>Reiniciar carreira</button><button className="critical-button" onClick={reset} disabled={busy||!loaded}>Reiniciar organização</button><button onClick={diagnostic}>Diagnóstico</button></footer>}
 </main></div></div>;
 function tacticFields(){return s&&<StrategyEditor defenders={selected.map(p=>({id:`A:${p.id}`,name:p.name}))} plan={d.plan} side={nextSide(s)==='Ataque'?'attack':'defense'} disabled={busy} onChange={plan=>edit({plan})}/>;}

}
// Rebuild only the pre-round economy for the report; no simulation or extra random draw.
import {createMap,beginRound,completeRound,isRegulationSideSwitch} from '../src/map';
function stateBefore(s:Session,index:number){const accounts=(t:'A'|'B')=>s.profiles.filter(p=>p.team===t).map(p=>({id:p.id,credits:1000,weapon:p.weapon,shield:p.shield,charges:p.charges,ult:p.ult}));let state=createMap(accounts('A'),accounts('B'),s.state.initialAttack,s.state.overtimePairLimit);
 for(let i=0;i<index;i++){const record=s.records[i],ready=previewRound({...s,state},record.command.buys);state=completeRound(ready.state,record.result,record.result.kills);}return state;}
