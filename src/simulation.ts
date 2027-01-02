import {CURRENT_TACTICAL_POLICY} from './tactical-types.ts';
import {AGENTS,ABILITIES,REWORK_KINDS} from './abilities.ts';
import type {Slot} from './abilities.ts';
import {damage,professionalScore,probability} from './combat.ts';
import {randomStreams} from './random.ts';
import {mapEdges,edgeKey,shortestPath,mobilityTime,compareIds,clamp,integer,finite,WEAPONS,CADENCE_PRECISION,RANGE_SCORE,ROUND_MS,PREPARATION_MS,PLANT_MS,DEFUSE_MS,DETONATION_MS} from './rules.ts';
import type {Sector,Team} from './rules.ts';
import {decide} from './ai.ts';
import {activeEffect,presentEffect,validLink,visionBlocked,opticalPenalty,protectHits} from './rework-effects.ts';
import type {ReworkEffect} from './rework-effects.ts';
import type {ReworkKind} from './abilities.ts';
import {validateStrategy} from './strategies.ts';
import type {Area,Buff,Decision,Observation,Profile,PublicSelf,Sighting,SimEvent,SimulationOptions,SimulationResult,Unit} from './tactical-types.ts';
import {rangeFor,BALANCE_DBO04B,BALANCE_R2,BALANCE_R3,DBO04B} from './tactical-types.ts';
import {R2,TUNED,attackOrder,defenseOrder,defenseSpots,leadership,zoneOf} from './motor-r2.ts';
import {R3,TUNED_R3} from './motor-r3.ts';
import {ATTACK_BASE,DEFENSE_BASE,docaCanFire,docaRange,docaSight,docaSightLink,isDocaArea} from './doca-v2.ts';
import type {DocaPosition} from './doca-v2.ts';

interface Scheduled {at:number;phase:number;kind:string;actor?:string;target?:string;token?:number;id?:string;decision?:Decision;}
interface Hit {actor:string;target:string;raw:number;kind:string;}
interface Explosion {owner:string;team:Team;sector:Sector;damage:number;targets:number;}
const other=(team:Team):Team=>team==='A'?'B':'A';
const round2=(x:number)=>Math.round(x*100)/100;

/** Deterministic simulation shared by server and browser worker. AI only receives Observation. */
export class TacticalRound {
  readonly options:SimulationOptions;
  readonly units:Unit[];
  readonly events:SimEvent[]=[];
  readonly areas:Area[]=[];
  readonly effects:ReworkEffect[]=[];
  #penalties=new Map<string,number>();
  readonly kills:Record<string,number>={};
  readonly abilityUses:Record<string,number>={};
  readonly rng:ReturnType<typeof randomStreams>;
  now=0;processed=0;
  #firstCross=new Map<string,number>();
  result:SimulationResult|null=null;
  planted:{sector:Sector;deadline:number}|null=null;
  #queue:Scheduled[]=[];
  #serial=0;
  #explosions=new Map<string,Explosion>();
  #knowledge:Record<Team,Map<string,Sighting>>={A:new Map(),B:new Map()};
  #presence:Record<Team,Map<Sector,{present:boolean;until:number}>>={A:new Map(),B:new Map()};
  #targets:Record<Team,'A'|'B'>;
  #retreats=new Map<string,{edge:string;repeated:boolean}>();
  #targetChosen:Record<Team,boolean>={A:false,B:false};
  #feintShown=false;
  #feintPressureShown=false;
  #contactShown:Record<Team,boolean>={A:false,B:false};
  #focus:{site:'A'|'B';count:number;until:number}|null=null;
  #lead:{site:'A'|'B';since:number}|null=null;
  #fallen:Record<Team,{at:number;sector:Sector}|null>={A:null,B:null};
  #roleWeight=new Map<string,number>();
  #lurker:Record<Team,string|null>={A:null,B:null};
  #crowd:Record<Team,number>={A:0,B:0};
  #saving:Record<Team,boolean>={A:false,B:false};
  #judged=new Set<string>();
  constructor(profiles:Profile[],options:SimulationOptions){
    if(profiles.length!==10||new Set(profiles.map(p=>p.id)).size!==10)throw new Error('Ten unique profiles required');
    mapEdges(options.map);integer(options.seed,1,0xffffffff,'seed');
    if(!['A','B'].includes(options.attacking))throw new Error('Invalid attack team');
    if(options.tacticalPolicy!==undefined&&!['doca-v2-tactical-r4','doca-v2-tactical-r5','doca-v2-tactical-r6',CURRENT_TACTICAL_POLICY].includes(options.tacticalPolicy))throw new Error('Invalid tactical policy');
    if(options.movementPolicy!==undefined&&!['legacy-r1','require-ready-r2'].includes(options.movementPolicy))throw new Error('Invalid movement policy');
    for(const t of ['A','B'] as const){
      const group=profiles.filter(p=>p.team===t);
      if(group.length!==5||new Set(group.map(p=>p.agent)).size!==5)throw new Error('Five unique agents per team required');
      const plan=options.plans[t];
      validateStrategy(plan);
    }
    this.options=structuredClone(options);this.rng=randomStreams(options.seed);
    this.#targets={A:options.plans.A.site,B:options.plans.B.site};
    this.units=structuredClone(profiles).sort((a,b)=>a.team.localeCompare(b.team)||AGENTS.indexOf(a.agent)-AGENTS.indexOf(b.agent)).map((p)=>{
      if(!AGENTS.includes(p.agent)||!(p.weapon in WEAPONS)||p.attrs.length!==8||p.charges.length!==3||p.charges.some(c=>typeof c!=='boolean'))throw new Error('Invalid profile');
      p.attrs.forEach(v=>finite(v,1,100,'attribute'));[p.agentFamiliarity,p.mapFamiliarity,p.morale,p.fatigue].forEach(v=>finite(v,0,100,'condition'));
      finite(p.shield,0,50,'shield');integer(p.ult,0,8,'ultimate');
      const roles=['Anchor','Main OP','Support','Lurker','Entry','Second'];
      const group=profiles.filter(q=>q.team===p.team).sort((a,b)=>(roles.indexOf(a.role??'Support')-roles.indexOf(b.role??'Support'))||AGENTS.indexOf(a.agent)-AGENTS.indexOf(b.agent));
      const index=group.findIndex(q=>q.id===p.id),attacking=p.team===options.attacking;
      // Retake keeps a reserve in mid and one anchor at each site, instead of
      // stacking all five in spawn and forcing an exposed full-team rotation.
      const retake=options.plans[p.team].defense==='retake';
      let sector:Sector=options.map==='doca-v2'?(attacking?'attack':'defense'):attacking?'attack':retake?(index===0?'A':index===1?'B':'mid'):index<2?'A':index<4?'B':'mid';
      sector=options.initial?.[p.id]?.sector??sector;
      if(options.map==='doca-v2'?!isDocaArea(sector):!['attack','defense','A','B','mid'].includes(sector))throw new Error('Invalid initial sector');
      const life=options.initial?.[p.id]?.life??10000;integer(life,1,10000,'life');
      return {...p,sector,vital:{life,shield:Math.round(p.shield*100),temporary:0,reduction:0},usedUlt:false,
        buffs:[],readyAt:0,action:null,movement:null,shotToken:0,shotTarget:null,nextDecision:0};
    });
    if(this.#r2())for(const team of ['A','B'] as const){
      const seen:Record<string,number>={};
      for(const u of this.units.filter(x=>x.team===team).sort((a,b)=>(b.roleFit??1)-(a.roleFit??1)||AGENTS.indexOf(a.agent)-AGENTS.indexOf(b.agent))){
        const role=u.role??'Support',n=seen[role]??0;seen[role]=n+1;this.#roleWeight.set(u.id,R2.repeat[n]*(u.roleFit??1));
        if(n)this.#crowd[team]++;
        if(role==='Lurker'&&!n)this.#lurker[team]=u.id;
      }
    }
    const preparation=options.map==='doca-v2'?PREPARATION_MS:0;
    this.#schedule({at:ROUND_MS+preparation,phase:5,kind:'timeout'});
    if(preparation){this.#emit({kind:'preparation_start',detail:String(preparation)});if(options.ai!==false)this.#schedule({at:0,phase:4,kind:'organize'});this.#schedule({at:preparation,phase:1,kind:'actionStart'});}
    if(options.ai!==false)this.#schedule({at:preparation,phase:4,kind:'think'});
    for(const s of options.script??[]){integer(s.at,0,140000+preparation,'script time');if(!this.get(s.actor))throw new Error('Unknown script actor');this.#schedule({at:s.at,phase:4,kind:'script',actor:s.actor,decision:s.decision});}
    for(const team of ['A','B'] as const){const plan=options.plans[team];this.#emit({kind:'plan_start',team,detail:JSON.stringify(plan)});if(!profiles.some(p=>p.team===team&&p.role==='Entry'))this.#emit({kind:'role_notice',team,detail:'Sem Entry designado: iniciativa depende da situação e aptidões.'});}
    this.#observeAll();this.#refreshShots();
  }
  #actorRank(id:string){const u=this.get(id);if(!u)return null;let x=(this.options.seed^((AGENTS.indexOf(u.agent)+1+(u.team==='B'?8:0))*0x9e3779b9)^Math.floor(this.now/500))>>>0;x^=x>>>16;x=Math.imul(x,0x85ebca6b);x^=x>>>13;return x>>>0;}
  #compareActors(a:string,b:string){
    const x=this.#actorRank(a),y=this.#actorRank(b);
    if(x!==null&&y!==null)return x-y;
    // Keep one total order for mixed unit/area events. Comparing an ID with an
    // area label between two ranked units made the comparator non-transitive.
    if(x!==null)return -1;if(y!==null)return 1;return compareIds(a,b);
  }
  get(id:string){return this.units.find(u=>u.id===id);}
  #dbo04b(){return (this.options.balance===BALANCE_DBO04B||this.options.balance===BALANCE_R2||this.options.balance===BALANCE_R3)&&this.options.map==='doca-v2';}
  #r2(){return (this.options.balance===BALANCE_R2||this.#r3())&&this.options.map==='doca-v2';}
  #r3(){return this.options.balance===BALANCE_R3&&this.options.map==='doca-v2';}
  #slots(team:Team){return this.units.filter(u=>u.team===team).map(u=>({id:u.id,role:u.role,slot:AGENTS.indexOf(u.agent)}));}
  /** Motor r2: index of the leader. Without one, or once fallen, the team keeps only part of it. */
  #leadership(team:Team){
    const group=this.units.filter(u=>u.team===team),best=(l:Unit[])=>Math.max(...l.map(u=>leadership(u.attrs))),named=group.filter(u=>u.igl);
    if(!named.length)return best(group)*R2.noLeader;
    // One leader: the best of those named.
    return named.some(u=>u.vital.life>0&&leadership(u.attrs)===best(named))?best(named):best(named)*R2.fallenLeader;
  }
  /** Motor r2: a settled Main OP holds a prepared angle, so close range no longer slows the first shots. */
  #aim(a:Unit,b:Unit){const r=this.#range(a,b);return r==='short'&&this.#r2()&&a.role==='Main OP'&&!a.movement&&(this.#roleWeight.get(a.id)??0)>=.5?'medium' as const:r;}
  /** Motor r2: what each role adds in its own situation. */
  #roleScore(u:Unit){
    const K=this.#r3()?R3:R2;
    const w=this.#roleWeight.get(u.id)??0,attacking=u.team===this.options.attacking,zone=zoneOf(u.sector);let x=0;
    if(w)switch(u.role){
      case 'Entry':if(attacking?!this.planted&&zone===this.#targets[u.team]:this.planted?zone===this.planted.sector:u.sector==='mid'||zone&&!!u.movement)x=R2.entry;break;
      case 'Second':{const f=this.#fallen[u.team];if(f&&this.now-f.at<=R2.tradeMs&&(f.sector===u.sector||this.#adjacent(f.sector,u.sector)))x=R2.second;break;}
      case 'Anchor':if(!u.movement&&(attacking?this.planted&&zone===this.planted.sector:!this.planted&&zone))x=R2.anchor;break;
      case 'Lurker':if(!this.planted&&!this.alive(u.team).some(a=>a!==u&&a.sector===u.sector))x=R2.lurker;break;
      case 'Main OP':if(!u.movement&&u.weapon==='precision')x=R2.mainOp;break;
    }
    x*=w;
    const support=this.alive(u.team).filter(a=>a!==u&&a.role==='Support'&&a.sector===u.sector).map(a=>this.#roleWeight.get(a.id)??0);
    if(support.length)x+=R2.support*Math.max(...support);
    if(u.buffs.some(b=>b.kind==='speed'&&b.until>this.now))x+=R2.agility;
    if(!attacking&&!this.planted&&u.sector==='mid'&&!u.movement&&this.options.plans[u.team].defense==='aggressive')x+=R2.forward;
    const mates=this.alive(u.team);
    if(mates.length<this.alive(other(u.team)).length||u.vital.life<5000)x+=(u.attrs[7]-50)*K.composure;
    if(mates.some(a=>a!==u&&(a.sector===u.sector||this.#adjacent(a.sector,u.sector))))x+=(u.attrs[5]-50)*K.communication;
    if(!u.movement)x+=(u.attrs[6]-50)*K.discipline;
    if(u.buffs.some(b=>b.until>this.now&&(b.kind==='speed'||b.kind==='position'))||this.effects.some(e=>e.owner===u.id&&presentEffect(e,this.now))||this.areas.some(a=>a.owner===u.id&&this.#active(a)))x+=(u.attrs[4]-50)*K.utility;
    if(this.#r3()){
      if(mates.length===1&&this.alive(other(u.team)).length>1)x+=(R3.lone+Math.max(0,u.attrs[7]-40)*R3.loneComposure)*Math.min(2,this.alive(other(u.team)).length-1);
      x-=Math.max(0,u.fatigue-R3.tiredFrom)*R3.tired;
      if(!attacking&&!this.planted&&zone&&!u.movement&&this.options.plans[u.team].defense==='balanced')x+=R3.hold;
    }
    return x-this.#crowd[u.team]*R2.crowd+(this.#leadership(u.team)-50)*R2.leader;
  }
  /** Motor r2: utility training and the Support role make effects last longer. */
  #ability(u:Unit,slot:Slot){
    const base=ABILITIES[u.agent][slot];if(!this.#r2())return base;
    const s={...base,...TUNED[base.name],...(this.#r3()?TUNED_R3[base.name]:{})};
    const support=u.role==='Support'?this.#roleWeight.get(u.id)??0:0,factor=clamp(.8+u.attrs[4]*.004+support*R2.supportDuration,.8,1.45);
    return {...s,duration:Math.round(s.duration*factor),cast:Math.max(250,s.cast-Math.round(support*R2.supportCastMs))};
  }
  #perceive(){
    const t=other(this.options.attacking),plan=this.options.plans[t],seen=[...this.#knowledge[t].values()].filter(x=>x.until>this.now&&(this.get(x.id)?.vital.life??0)>0);
    const scouted=[...this.#presence[t].entries()].filter(([,x])=>x.until>this.now&&x.present).map(([s])=>s);
    const count=(site:'A'|'B')=>Math.max(seen.filter(x=>zoneOf(x.sector)===site).length,scouted.some(s=>zoneOf(s)===site)?1:0),a=count('A'),b=count('B'),site=a>b?'A' as const:b>a?'B' as const:null;
    const index=this.#leadership(t),patient=plan.defense==='reading'||plan.defenseInstruction==='cautious',hold=R2.holdBaseMs+Math.round(index*R2.holdPerPointMs);
    if(!site)this.#lead=null;else if(this.#lead?.site!==site)this.#lead={site,since:this.now};
    if(site&&(!patient||Math.max(a,b)>=2||this.now-PREPARATION_MS>=30000)){
      const n=Math.max(a,b);
      if(this.#focus?.site===site)this.#focus={site,count:Math.max(n,this.#focus.count),until:this.now+hold};
      else if(this.now-this.#lead!.since>=Math.round((R2.reactBaseMs+(100-index)*R2.reactPerPointMs)*R2.react[plan.defense]))this.#focus={site,count:n,until:this.now+hold};
    }
    if(this.#focus&&this.#focus.until<=this.now)this.#focus=null;
  }
  alive(team?:Team){return this.units.filter(u=>u.vital.life>0&&(!team||u.team===team));}
  #emit(e:Omit<SimEvent,'at'>){this.events.push({at:this.now,...e});}
  #schedule(e:Scheduled){integer(e.at,this.now,200000,'scheduled time');this.#queue.push(e);}
  #token(){return ++this.#serial;}
  #active(a:Area){return a.active&&a.until>this.now;}
  #adjacent(a:Sector,b:Sector){return mapEdges(this.options.map).some(([x,y])=>x===a&&y===b||x===b&&y===a);}
  #range(a:Unit,b:Unit){return this.options.map==='doca-v2'?docaRange(a as DocaPosition,b as DocaPosition):rangeFor(this.options.map,b.movement?.to??b.sector);}
  #visible(a:Unit,b:Unit){
    if(a.vital.life<=0||b.vital.life<=0||a.team===b.team)return false;
    if(this.options.map==='doca-v2'&&this.now<PREPARATION_MS)return false;
    if(this.options.map==='doca-v2'){
      const sight=docaSight(a as DocaPosition,b as DocaPosition);
      return sight.visible&&sight.edges.every(edge=>!visionBlocked(this.effects,this.now,a.team,edge)&&!this.areas.some(x=>this.#active(x)&&x.edges.includes(edge)&&(x.kind==='smoke'||x.kind==='barrier')));
    }
    if(a.movement||b.movement){
      const m=a.movement??b.movement!,observer=a.movement?b:a;
      const observerMove=observer.movement;
      if(observerMove?edgeKey(observerMove.from,observerMove.to)!==edgeKey(m.from,m.to):observer.sector!==m.from&&observer.sector!==m.to)return false;
      return !visionBlocked(this.effects,this.now,a.team,edgeKey(m.from,m.to))&&!this.areas.some(x=>this.#active(x)&&x.edges.includes(edgeKey(m.from,m.to))&&(x.kind==='smoke'||x.kind==='barrier'));
    }
    if(a.sector===b.sector)return true;
    if(!this.#adjacent(a.sector,b.sector))return false;
    const edge=edgeKey(a.sector,b.sector);
    return !visionBlocked(this.effects,this.now,a.team,edge)&&!this.areas.some(x=>this.#active(x)&&x.edges.includes(edge)&&(x.kind==='smoke'||x.kind==='barrier'));
  }
  #known(team:Team,id:string){return (this.#knowledge[team].get(id)?.until??0)>this.now;}
  #reveal(team:Team,u:Unit,ms:number,source:string,tracking=false,tracker?:string){
    const prior=this.#knowledge[team].get(u.id);
    this.#knowledge[team].set(u.id,{id:u.id,sector:u.sector,until:Math.max(prior?.until??0,this.now+ms),trackingUntil:tracking?this.now+ms:prior?.trackingUntil,tracker:tracking?tracker:prior?.tracker,source});
    this.#emit({kind:'revealed',actor:u.id,sector:u.sector,team,detail:source});
  }
  #observeAll(){
    this.#syncEffects();
    for(const u of this.alive()){const penalty=opticalPenalty(this.effects,this.now,u);if(penalty!==(this.#penalties.get(u.id)??0)){this.#penalties.set(u.id,penalty);this.#emit({kind:penalty?'optical_penalty':'optical_restored',actor:u.id,amount:penalty,detail:'basis points'});}}
    for(const u of this.alive())for(const e of this.alive(other(u.team)))if(this.#visible(u,e)){
      if(!this.#contactShown[u.team]){this.#contactShown[u.team]=true;this.#emit({kind:'first_contact',team:u.team,actor:u.id,target:e.id,sector:e.sector});}
      const prior=this.#knowledge[u.team].get(e.id);
      this.#knowledge[u.team].set(e.id,{id:e.id,sector:e.sector,until:Math.max(this.now+1000,prior?.until??0),trackingUntil:prior?.trackingUntil,tracker:prior?.tracker,source:'vision'});
    }
    for(const t of ['A','B'] as const)for(const sighting of this.#knowledge[t].values()){
      const u=this.get(sighting.id),tracker=sighting.tracker?this.get(sighting.tracker):undefined;
      if(u&&(sighting.trackingUntil??0)>this.now&&(this.options.map!=='doca-v2'||tracker&&this.#visible(tracker,u)))sighting.sector=u.sector;
    }
  }
  #public(u:Unit):PublicSelf{return {id:u.id,team:u.team,agent:u.agent,sector:u.sector,neutralizing:u.action?.kind==='destroy'?u.action.device:undefined,movement:u.movement?{from:u.movement.from,to:u.movement.to}:null,life:u.vital.life,shield:u.vital.shield,
    charges:[...u.charges],ult:u.ult,usedUlt:u.usedUlt,ready:u.readyAt<=this.now,busy:!!u.action||!!u.movement,action:u.action?.kind??(u.movement?'move':null),
    role:u.role,slot:AGENTS.indexOf(u.agent),tactical:{entry:this.#collectiveScore(u,[0,0,25,20,30,25,0,0]),retake:this.#collectiveScore(u,[0,0,0,30,25,25,20,0]),reading:u.attrs[3],communication:u.attrs[5],discipline:u.attrs[6]}};}
  #collectiveScore(u:Unit,weights:number[]){
    const condition={agent:u.agentFamiliarity,map:u.mapFamiliarity,morale:u.morale,fatigue:u.fatigue};
    const participants=this.alive(u.team).filter(a=>a.sector===u.sector).length;
    const bond=finite(this.options.teamwork?.[u.team]??50,0,100,'teamwork');
    return professionalScore(u.attrs,condition,weights)*(1+(participants>=2?bond/100*.08:0));
  }
  observeFor(id:string):Observation{
    const u=this.get(id);if(!u)throw new Error('Unknown observer');
    const offset=this.options.map==='doca-v2'?PREPARATION_MS:0;
    const retreat=this.#retreats.get(id);
    const reportExits=this.options.map==='doca-v2'&&(this.options.tacticalPolicy??CURRENT_TACTICAL_POLICY)==='doca-v2-tactical-r7'&&!u.movement;
    return {now:Math.max(0,this.now-offset),self:this.#public(u),allies:this.units.filter(x=>x.team===u.team&&x.id!==id).map(x=>this.#public(x)),
      ...(retreat?.repeated?{retreatEdge:retreat.edge}:{}),
      visible:this.alive(other(u.team)).filter(x=>this.#visible(u,x)).map(x=>({
        id:x.id,sector:x.sector,action:x.action?.kind??(x.movement?'move':null),
        // A moving contact reports its origin. Only expose links actually seen
        // at this observer's exit, never a hidden destination beyond the corner.
        ...(reportExits&&x.movement?{visibleExits:docaSight(u as DocaPosition,x as DocaPosition).edges.filter(e=>e.split(':').includes(u.sector))}:{}),
      })),
      known:[...this.#knowledge[u.team].values()].filter(x=>x.until>this.now).map(x=>({id:x.id,sector:x.sector})),
      presence:[...this.#presence[u.team].entries()].filter(([,x])=>x.until>this.now).map(([sector,x])=>({sector,present:x.present})),
      devices:[...this.areas.filter(x=>this.#active(x)&&x.team!==u.team&&x.sector===u.sector&&['alarm','trap','barrier'].includes(x.kind)).map(x=>({id:x.id,kind:x.kind,sector:x.sector})),...this.effects.filter(x=>presentEffect(x,this.now)&&x.neutralizeMs&&x.team!==u.team&&x.sector===u.sector).map(x=>({id:x.id,kind:x.kind,sector:x.sector}))],
      effects:this.effects.filter(e=>presentEffect(e,this.now)&&e.team===u.team).map(e=>({id:e.id,kind:e.kind,sector:e.sector,edges:e.edges.map(([a,b])=>edgeKey(a,b)),target:e.target,capacity:e.capacity,until:e.until-offset})),
      blocked:this.areas.filter(x=>this.#active(x)&&x.kind==='barrier'&&(x.team===u.team||this.alive(u.team).some(ally=>x.edges.some(edge=>edge.split(':').includes(ally.sector))))).flatMap(x=>x.edges),planted:this.planted?{...this.planted,deadline:this.planted.deadline-offset}:null,
      ...(this.#r2()?{r2:{focus:u.team!==this.options.attacking&&this.#focus?{site:this.#focus.site,count:this.#focus.count}:null,lurker:this.#lurker[u.team]}}:{}),
      attacking:this.options.attacking,map:this.options.map,plan:structuredClone(this.options.plans[u.team]),attackTarget:this.#targets[u.team],...(this.options.map==='doca-v2'?{feintShifted:this.#feintShown}: {})};
  }
  #stopShot(u:Unit){u.shotToken++;u.shotTarget=null;}
  // Proposed Beta 1.1 traversal rule: fire at half cadence, while actions still block it.
  #canShoot(u:Unit){return u.vital.life>0&&!u.action&&(this.options.map!=='doca-v2'||this.now>=PREPARATION_MS);}
  #canFireAt(a:Unit,b:Unit){return this.#visible(a,b)&&(this.options.map!=='doca-v2'||docaCanFire(a as DocaPosition,b as DocaPosition));}
  #canAct(u:Unit){return u.vital.life>0&&!u.action&&!u.movement;}
  #endEffect(e:ReworkEffect,reason:string){if(!e.active)return;e.active=false;this.#emit({kind:'effect_ended',actor:e.owner,ability:e.ability,sector:e.sector,detail:JSON.stringify({effect:e.id,reason,remaining:e.capacity})});}
  #syncEffects(){for(const e of this.effects)if(e.active){if(e.until<=this.now)this.#endEffect(e,'expired');else if(e.kind==='interposition'&&!validLink(e,this.units))this.#endEffect(e,'link_broken');}}
  #deployEffect(u:Unit,slot:Slot,sector:Sector,target?:string,edge?:[Sector,Sector],edges?:[Sector,Sector][]){
    const skill=this.#ability(u,slot),kind=skill.kind as ReworkKind;
    const neutralize:Partial<Record<ReworkKind,number>>={optical_wall:1000,optical_filter:1000,refraction:1500,cover:1000,route_cover:1000,redoubt:2000};
    const capacities:Partial<Record<ReworkKind,number>>={cover:6000,interposition:3000,route_cover:4000,redoubt:10000};
    const anchor=kind==='optical_filter'?edge!.find(s=>s!==u.sector)!:kind==='distortion'?sector:u.sector;
    const chosenEdges=kind==='refraction'||kind==='redoubt'?edges!:['optical_wall','optical_filter','cover','route_cover'].includes(kind)&&edge?[edge]:[];
    const effect:ReworkEffect={id:`effect:${this.#token()}`,kind,ability:skill.name,owner:u.id,team:u.team,sector:anchor,edges:structuredClone(chosenEdges),target,activeAt:this.now+skill.warning,until:this.now+skill.warning+skill.duration,active:true,value:skill.value,capacity:capacities[kind],neutralizeMs:neutralize[kind]};
    this.effects.push(effect);this.#emit({kind:'effect_deployed',actor:u.id,ability:skill.name,sector:anchor,detail:JSON.stringify({id:effect.id,edges:effect.edges,activeAt:effect.activeAt,until:effect.until,capacity:effect.capacity,target})});
    if(skill.warning){this.#emit({kind:'ability_warning',actor:u.id,ability:skill.name,sector:anchor,amount:skill.warning});this.#schedule({at:effect.activeAt,phase:1,kind:'reworkActivate',id:effect.id});}
    else this.#emit({kind:'effect_activated',actor:u.id,ability:skill.name,sector:anchor,detail:effect.id});
    this.#schedule({at:effect.until,phase:1,kind:'reworkExpire',id:effect.id});
  }
  #buff(u:Unit,kind:Buff['kind'],duration:number,value:number){
    // Strongest reduction only; identical shields replace rather than add.
    u.buffs.push({kind,until:this.now+duration,value});
    if(kind==='temporary')u.vital.temporary=Math.max(u.vital.temporary,value);
    this.#schedule({at:this.now+duration,phase:1,kind:'expire'});
  }
  #area(owner:Unit,kind:Area['kind'],sector:Sector,duration:number,value=0,edges:string[]=[]){
    const area:Area={id:`area:${this.#token()}`,owner:owner.id,team:owner.team,kind,sector,until:duration?this.now+duration:145001,edges,value,active:true};
    this.areas.push(area);if(duration)this.#schedule({at:area.until,phase:1,kind:'expire'});return area;
  }
  #travelFactor(u:Unit){
    const buffs=u.buffs.filter(b=>b.until>this.now);
    const speed=Math.min(1,...buffs.filter(b=>b.kind==='speed').map(b=>b.value));
    const slow=Math.max(1,...buffs.filter(b=>b.kind==='slow').map(b=>b.value),...this.areas.filter(a=>this.#active(a)&&a.team!==u.team&&a.sector===u.sector&&['slow','confinement'].includes(a.kind)).map(()=>1.5));
    return Math.round(clamp(speed*slow,.5,1.5)*10000);
  }
  #progress(to:number){
    for(const u of this.alive())if(u.movement){const m=u.movement,elapsed=to-m.updated,travel=m.remaining*m.factor/10000;
      if(elapsed>=travel){m.remaining=0;m.delay=Math.max(0,m.delay-(elapsed-travel));}
      else m.remaining=Math.max(0,m.remaining-elapsed*10000/m.factor);
      m.updated=to;
    }
  }
  #rescheduleMovement(){
    for(const u of this.alive())if(u.movement){const m=u.movement,factor=this.#travelFactor(u);if(factor!==m.factor){m.factor=factor;m.token=this.#token();this.#schedule({at:this.now+Math.ceil(m.remaining*factor/10000+m.delay),phase:1,kind:'arrive',actor:u.id,token:m.token});}}
  }
  #enforceBarriers(){
    for(const u of this.alive())if(u.movement&&this.areas.some(a=>this.#active(a)&&a.kind==='barrier'&&a.edges.includes(edgeKey(u.movement!.from,u.movement!.to)))){
      u.movement=null;this.#emit({kind:'move_blocked',actor:u.id,sector:u.sector});
    }
  }
  #startMove(u:Unit,to:Sector,kind?:'dash'|'step'){
    const edge=mapEdges(this.options.map).find(([a,b])=>a===u.sector&&b===to||b===u.sector&&a===to);
    if(!edge||this.areas.some(a=>this.#active(a)&&a.kind==='barrier'&&a.edges.includes(edgeKey(u.sector,to))))return false;
    const base=kind?mobilityTime(edge[2],kind):edge[2];
    const delay=this.areas.some(a=>this.#active(a)&&a.kind==='delay'&&a.team!==u.team&&a.edges.includes(edgeKey(u.sector,to)))?2000:0;
    const token=this.#token(),factor=this.#travelFactor(u);this.#stopShot(u);
    u.movement={from:u.sector,to,remaining:base,initial:base,updated:this.now,factor,token,delay};
    this.#schedule({at:this.now+Math.ceil(base*factor/10000)+delay,phase:1,kind:'arrive',actor:u.id,token});
    this.#syncEffects();this.#emit({kind:'move_start',actor:u.id,sector:to,detail:kind??'normal'});return true;
  }
  #arrive(u:Unit,to:Sector,step=false){
    u.sector=to;u.movement=null;u.action=null;
    const noDelay=u.buffs.some(b=>b.kind==='speed'&&b.value===.6&&b.until>this.now);
    const settled=this.#dbo04b()&&u.team!==this.options.attacking&&!this.planted&&this.now>=PREPARATION_MS;
    u.readyAt=this.now+(noDelay?0:settled?(this.#r2()?R2:DBO04B).defensiveRecoveryMs:1000);this.#schedule({at:u.readyAt,phase:1,kind:'ready',actor:u.id});
    this.#emit({kind:'arrived',actor:u.id,sector:to});
    if(step){this.#presence[other(u.team)].set(to,{present:true,until:this.now+1000});this.#emit({kind:'arrival_signal',actor:u.id,sector:to});}
    for(const a of this.areas.filter(a=>this.#active(a)&&a.team!==u.team&&a.sector===to)){
      if(a.kind==='alarm'){this.#reveal(a.team,u,2000,'alarm');a.active=false;}
      if(a.kind==='trap'){this.#buff(u,'slow',3000,1.5);a.active=false;this.#emit({kind:'trap_triggered',actor:u.id,detail:a.id});}
      if(a.kind==='sensor')this.#reveal(a.team,u,1000,'sensor');
    }
  }
  #score(u:Unit){
    const active=u.buffs.filter(b=>b.until>this.now);
    const impairment=Math.max(0,...active.filter(b=>b.kind==='blind'||b.kind==='disorient').map(b=>b.value),...this.areas.filter(a=>this.#active(a)&&a.team!==u.team&&a.sector===u.sector&&a.kind==='confinement').map(a=>a.value));
    const attrs=this.#dbo04b()&&u.team!==this.options.attacking?u.attrs.map((v,i)=>i===2?Math.min(100,v*(this.#r2()?R2:DBO04B).defensivePositioning):v) as typeof u.attrs:u.attrs;
    const base=professionalScore(attrs,{agent:u.agentFamiliarity,map:u.mapFamiliarity,morale:u.morale,fatigue:u.fatigue,impairment,positioning:Math.max(0,...active.filter(b=>b.kind==='position').map(b=>b.value))});
    return this.#r2()?base*(this.#r3()?R3:R2).base+this.#roleScore(u):base;
  }
  #refreshShots(){
    if(this.options.autoFire===false)return;
    for(const u of this.alive()){
      if(!this.#canShoot(u)||u.readyAt>this.now){if(u.shotTarget)this.#stopShot(u);continue;}
      const targetRank=(e:Unit)=>{let x=(this.options.seed^Math.imul(AGENTS.indexOf(u.agent)+1,0x85ebca6b)^Math.imul(AGENTS.indexOf(e.agent)+1,0x9e3779b9)^Math.floor(this.now/500))>>>0;x^=x>>>16;x=Math.imul(x,0x7feb352d);return (x^(x>>>15))>>>0;};
      const visible=this.alive(other(u.team)).filter(e=>this.#canFireAt(u,e)).sort((a,b)=>(a.sector===u.sector?-1:0)-(b.sector===u.sector?-1:0)||(this.options.map==='doca-v2'?targetRank(a)-targetRank(b):this.#compareActors(a.id,b.id)));
      const existing=visible.find(x=>x.id===u.shotTarget),target=existing??visible[0];
      if(!target){if(u.shotTarget)this.#stopShot(u);continue;}
      if(existing)continue;
      this.#stopShot(u);u.shotTarget=target.id;
      const cadence=(u.weapon==='precision'?CADENCE_PRECISION[this.#aim(u,target)]:WEAPONS[u.weapon].cadence)*(u.movement?2:1);
      this.#schedule({at:this.now+cadence,phase:0,kind:'shot',actor:u.id,target:target.id,token:u.shotToken});
    }
  }
  #applyHits(hits:Hit[]){
    this.#syncEffects();const protectedBatch=protectHits(hits,this.effects,this.units,this.now,(a,b)=>this.#compareActors(a,b));
    for(const a of protectedBatch.absorbed)this.#emit({kind:'damage_prevented',actor:a.effect.owner,target:a.target,ability:a.effect.ability,amount:a.amount,detail:JSON.stringify({effect:a.effect.id,source:a.actor,raw:a.raw,remaining:a.effect.capacity,unit:'centipoints'})});
    for(const e of this.effects)if(e.active&&e.capacity===0)this.#endEffect(e,'capacity_exhausted');
    hits=protectedBatch.hits;
    // Apply all damage from this timestamp before checking objective completions.
    for(const target of this.alive()){
      const incoming=hits.filter(h=>h.target===target.id);if(!incoming.length)continue;
      const reduction=Math.max(0,...this.areas.filter(a=>this.#active(a)&&!target.movement&&a.team===target.team&&a.kind==='safe'&&a.sector===target.sector).map(a=>a.value));
      const raw=incoming.reduce((s,h)=>s+h.raw,0),before=target.vital.life;
      target.vital=damage({...target.vital,reduction:Math.round(reduction*10000)},raw);
      for(const hit of incoming)this.#emit({kind:hit.kind,actor:hit.actor,target:target.id,amount:hit.raw,sector:target.sector});
      if(before>0&&target.vital.life===0){
        const killer=[...incoming].sort((a,b)=>b.raw-a.raw||this.#compareActors(a.actor,b.actor))[0].actor;
        this.kills[killer]=(this.kills[killer]??0)+1;target.action=null;target.movement=null;target.buffs=[];target.vital.temporary=0;this.#stopShot(target);
        this.#fallen[target.team]={at:this.now,sector:target.sector};
        this.#emit({kind:'eliminated',actor:target.id,target:killer,team:target.team});
      }
    }
  }
  #finish(winner:Team,reason:string){
    if(this.result)return;
    for(const e of this.effects)if(e.active)this.#endEffect(e,'round_end');
    this.#emit({kind:'round_end',team:winner,detail:reason});
    const actors=structuredClone(this.units).map(u=>{u.vital.temporary=0;u.vital.reduction=0;u.buffs=[];u.action=null;u.movement=null;return u;});
    this.result={winner,reason,at:this.now,actors,events:structuredClone(this.events),kills:{...this.kills},rng:{combat:this.rng.combat.state,decisions:this.rng.decisions.state},processed:this.processed,abilityUses:{...this.abilityUses}};
  }
  #checkEnd(){
    const attack=this.alive(this.options.attacking).length,defense=this.alive(other(this.options.attacking)).length;
    if(!attack&&!defense)this.#finish(this.planted?this.options.attacking:other(this.options.attacking),'mutual_elimination');
    else if(!defense)this.#finish(this.options.attacking,'defenders_eliminated');
    else if(!attack&&!this.planted)this.#finish(other(this.options.attacking),'attackers_eliminated');
  }
  #targetsIn(owner:Unit,sector:Sector,maximum:number,visual=false){
    return this.alive(other(owner.team)).filter(u=>!u.movement&&u.sector===sector&&(!visual||this.#visible(owner,u))).sort((a,b)=>this.#compareActors(a.id,b.id)).slice(0,maximum);
  }
  #validCast(u:Unit,slot:Slot,sector:Sector,target?:string,edge?:[Sector,Sector],edges?:[Sector,Sector][]){
    const s=ABILITIES[u.agent][slot],adjacent=this.#adjacent(u.sector,sector),local=sector===u.sector;
    const t=target?this.get(target):undefined;
    if(this.options.map==='doca-v2'&&!local&&!['dash','step','teleport'].includes(s.kind)&&(!isDocaArea(u.sector)||!isDocaArea(sector)||!docaSightLink(u.sector,sector)))return false;
    if(slot===3?(u.ult<8||u.usedUlt):!u.charges[slot])return false;
    if(REWORK_KINDS.includes(s.kind)){
      if(s.kind==='interposition')return !!t&&t.id!==u.id&&t.team===u.team&&t.vital.life>0&&!t.movement&&t.sector===u.sector;
      if(s.kind==='distortion')return local||adjacent;
      const valid=(e:[Sector,Sector])=>e.length===2&&this.#adjacent(e[0],e[1])&&e.includes(u.sector);
      if(s.kind==='refraction'||s.kind==='redoubt')return local&&!!edges&&edges.length===2&&edges.every(valid)&&edgeKey(...edges[0])!==edgeKey(...edges[1]);
      return local&&!!edge&&valid(edge);
    }
    if(s.kind==='teleport')return !!t&&t.vital.life>0&&t.team===u.team&&t.sector===sector&&(this.options.map!=='doca-v2'||local||adjacent&&isDocaArea(u.sector)&&isDocaArea(sector)&&docaSightLink(u.sector,sector)&&!this.areas.some(a=>this.#active(a)&&a.kind==='barrier'&&a.edges.includes(edgeKey(u.sector,sector))));
    if(s.kind==='fortress'||s.kind==='speed'||s.kind==='position'||s.kind==='sweep')return true;
    if(s.kind==='guard')return !!t&&t.team===u.team&&t.vital.life>0&&t.sector===u.sector;
    if(s.kind==='track')return !!t&&t.team!==u.team&&t.vital.life>0&&this.#known(u.team,t.id)&&(this.options.map!=='doca-v2'||this.#visible(u,t));
    if(s.kind==='interrupt')return !!t&&t.team!==u.team&&t.vital.life>0&&(t.sector===u.sector||this.#r2()&&adjacent&&this.#visible(u,t))&&this.#known(u.team,t.id)&&!!t.action;
    if(['alarm','trap','safe'].includes(s.kind))return local;
    if(['dash','step','scan'].includes(s.kind))return adjacent;
    if((u.agent==='Estalo'&&slot===3||u.agent==='Pulso'&&slot===3||u.agent==='Farol'&&slot===2)&&!adjacent)return false;
    if(!local&&!adjacent)return false;
    if(['blind','disorient'].includes(s.kind))return this.#targetsIn(u,sector,s.targets,s.kind==='blind').some(t=>this.#known(u.team,t.id));
    if(s.kind==='smoke'&&u.agent==='Bruma'&&slot===3)return true;
    if(['smoke','barrier','delay'].includes(s.kind))return !!edge&&this.#adjacent(edge[0],edge[1])&&(edge[0]===sector||edge[1]===sector)&&(u.agent==='Bruma'&&slot===0||edge.includes(u.sector));
    return true;
  }
  issue(id:string,d:Decision):boolean{
    if(this.result)return false;const u=this.get(id);if(!u)return false;
    if(d.kind==='move'&&this.options.map==='doca-v2'&&(this.options.movementPolicy??'require-ready-r2')==='require-ready-r2'&&this.now<u.readyAt)return false;
    if(this.options.map==='doca-v2'&&this.now<PREPARATION_MS){
      if(d.kind==='wait')return true;
      const base=u.team===this.options.attacking?ATTACK_BASE:DEFENSE_BASE;
      // DBO-04-B: during preparation the defense may also walk the legal links towards the gallery.
      const staging=this.#dbo04b()&&u.team!==this.options.attacking&&d.kind==='move'&&(u.sector==='defense'&&d.to==='gallery'||u.sector==='gallery'&&(d.to==='gallery_a'||d.to==='gallery_b'));
      if(!staging&&(d.kind!=='move'||!isDocaArea(u.sector)||!isDocaArea(d.to)||!base.includes(u.sector)||!base.includes(d.to)))return false;
    }
    if(d.kind==='move'&&u.action?.kind==='destroy'&&this.#adjacent(u.sector,d.to)){const device=u.action.device;u.action=null;this.#emit({kind:'destroy_cancelled',actor:id,detail:device});}
    if(u.movement&&d.kind==='move'&&d.to!==u.movement.to){
      if(!this.#adjacent(u.sector,d.to))return false;
      u.movement=null;this.#emit({kind:'move_cancelled',actor:id,sector:u.sector});
    }
    if(!this.#canAct(u))return false;
    if(d.kind==='wait')return true;
    if(d.kind==='move'){
      const started=this.#startMove(u,d.to);
      if(started&&d.intent==='preserve'){
        const edge=edgeKey(u.sector,d.to);
        this.#retreats.set(id,{edge,repeated:this.#retreats.get(id)?.edge===edge});
      }
      return started;
    }
    if(d.kind==='cast'){
      if(![0,1,2,3].includes(d.slot))return false;
      const sector=d.sector??u.sector;
      if(!this.#validCast(u,d.slot,sector,d.target,d.edge,d.edges))return false;
      this.#stopShot(u);const token=this.#token();u.action={kind:'cast',token,slot:d.slot,sector,target:d.target,edge:d.edge?structuredClone(d.edge):undefined,edges:d.edges?structuredClone(d.edges):undefined};
      this.#schedule({at:this.now+this.#ability(u,d.slot).cast,phase:2,kind:'complete',actor:id,token});
      this.#emit({kind:'cast_start',actor:id,ability:ABILITIES[u.agent][d.slot].name,sector});return true;
    }
    if(d.kind==='plant'){
      if(u.team!==this.options.attacking||!['A','B'].includes(u.sector)||this.planted||this.now+PLANT_MS>ROUND_MS+(this.options.map==='doca-v2'?PREPARATION_MS:0)||this.units.some(x=>x.action?.kind==='plant'))return false;
    }else if(d.kind==='defuse'){
      if(u.team===this.options.attacking||!this.planted||u.sector!==this.planted.sector||this.now+DEFUSE_MS>this.planted.deadline||this.units.some(x=>x.action?.kind==='defuse'))return false;
    }else if(d.kind==='destroy'){
      const device=this.areas.find(a=>a.id===d.device&&this.#active(a)&&a.team!==u.team&&(a.sector===u.sector||a.kind==='barrier'&&a.edges.some(e=>e.split(':').includes(u.sector))));
      const effect=this.effects.find(e=>e.id===d.device&&presentEffect(e,this.now)&&e.neutralizeMs&&e.team!==u.team&&e.sector===u.sector);
      if(!effect&&(!device||!['alarm','trap','barrier'].includes(device.kind)))return false;
    }else return false;
    this.#stopShot(u);const token=this.#token();u.action={kind:d.kind,token,device:d.kind==='destroy'?d.device:undefined};
    const duration=d.kind==='plant'?PLANT_MS:d.kind==='defuse'?DEFUSE_MS:this.effects.find(a=>a.id===(d as {device:string}).device)?.neutralizeMs??(this.areas.find(a=>a.id===(d as {device:string}).device)?.kind==='barrier'?2000:1000);
    this.#schedule({at:this.now+duration,phase:3,kind:'complete',actor:id,token});this.#emit({kind:`${d.kind}_start`,actor:id});return true;
  }
  #resolveAbility(u:Unit,slot:Slot,sector:Sector,target?:string,edge?:[Sector,Sector],edges?:[Sector,Sector][]){
    const s=this.#ability(u,slot);
    if((REWORK_KINDS.includes(s.kind)||this.options.map==='doca-v2'&&s.kind==='teleport')&&!this.#validCast(u,slot,sector,target,edge,edges)){this.#emit({kind:'cast_cancelled',actor:u.id,ability:s.name,detail:'Alvo ou posição deixou de ser elegível; recurso preservado.'});return;}
    if(slot===3){u.ult-=8;u.usedUlt=true;}else u.charges[slot]=false;
    this.abilityUses[s.name]=(this.abilityUses[s.name]??0)+1;this.#emit({kind:'cast_complete',actor:u.id,ability:s.name,sector});
    const t=target?this.get(target):undefined;
    if(REWORK_KINDS.includes(s.kind)){this.#deployEffect(u,slot,sector,target,edge,edges);return;}
    switch(s.kind){
      case 'blind':case 'disorient':
        for(const e of this.#targetsIn(u,sector,s.targets,s.kind==='blind'))this.#buff(e,s.kind,s.duration,s.value);break;
      case 'blast':{
        const id=`blast:${this.#token()}`;this.#explosions.set(id,{owner:u.id,team:u.team,sector,damage:s.value,targets:s.targets});
        this.#emit({kind:'blast_warning',actor:u.id,sector,detail:String(s.warning)});this.#schedule({at:this.now+s.warning,phase:0,kind:'blast',id});break;
      }
      case 'dash':case 'step':
        if(this.#startMove(u,sector,s.kind)){
          // Arrival signal is carried by the movement's completion event.
          u.movement!.step=s.kind==='step';
        }break;
      case 'speed':case 'position':this.#buff(u,s.kind,s.duration,s.value);break;
      case 'teleport':if(t&&t.team===u.team&&t.vital.life>0&&t.sector===sector)this.#arrive(u,sector,true);break;
      case 'scan':{
        const area=this.#area(u,'scan',sector,s.duration);this.#schedule({at:this.now,phase:4,kind:'scanTick',id:area.id});break;
      }
      case 'track':if(t&&t.vital.life>0)this.#reveal(u.team,t,s.duration,'track',true,u.id);break;
      case 'sweep':{
        const area=this.#area(u,'scan',u.sector,s.duration);area.value=1;this.#schedule({at:this.now,phase:4,kind:'scanTick',id:area.id});break;
      }
      case 'interrupt':if(t&&t.team!==u.team&&(t.sector===u.sector||this.#r2()&&this.#visible(u,t))&&t.action){t.action=null;this.#emit({kind:'interrupted',actor:u.id,target:t.id});}break;
      case 'smoke':{
        let edges:string[]=[];
        if(u.agent==='Bruma'&&slot===3){
          const covered=[sector,...(this.#adjacent(sector,u.sector)?[u.sector]:[])].slice(0,2);
          edges=mapEdges(this.options.map).filter(([a,b])=>covered.includes(a)||covered.includes(b)).map(([a,b])=>edgeKey(a,b));
        }else if(edge){
          edges=[edgeKey(...edge)];
          if(s.targets===2){const more=mapEdges(this.options.map).find(([a,b])=>(a===sector||b===sector)&&edgeKey(a,b)!==edges[0]);if(more)edges.push(edgeKey(more[0],more[1]));}
        }
        this.#area(u,'smoke',sector,s.duration,0,edges);break;
      }
      case 'zone':{
        const area=this.#area(u,'zone',sector,s.duration,s.value);for(let offset=0;offset<5000;offset+=1000)this.#schedule({at:this.now+offset,phase:0,kind:'zoneTick',id:area.id});break;
      }
      case 'slow':case 'safe':case 'confinement':case 'sensor':this.#area(u,s.kind,sector,s.duration,s.value);break;
      case 'alarm':case 'trap':if(!this.areas.some(a=>this.#active(a)&&a.owner===u.id&&a.kind===s.kind))this.#area(u,s.kind,u.sector,0);break;
      case 'barrier':case 'delay':if(edge)this.#area(u,s.kind,u.sector,s.duration,s.value,[edgeKey(...edge)]);break;
      case 'guard':if(t&&t.vital.life>0&&t.team===u.team&&t.sector===u.sector)this.#buff(t,'temporary',s.duration,s.value);break;
      case 'fortress':for(const a of this.alive(u.team))this.#buff(a,'temporary',s.duration,s.value);break;
    }
  }
  /** Fixed draw of the round: the same situation is always judged the same way. */
  #percent(key:string){let x=this.options.seed>>>0;for(const c of key)x=Math.imul(x^c.charCodeAt(0),0x01000193)>>>0;x^=x>>>15;x=Math.imul(x,0x2c1b3c6d);return ((x^(x>>>12))>>>0)%10000/100;}
  /** Motor r3: with the round lost, the leader may call the team back to keep its weapons for the next one. */
  #judgeSave(){
    for(const team of ['A','B'] as const){
      if(this.#saving[team]||this.options.allIn?.includes(team))continue;
      const attacking=team===this.options.attacking,mates=this.alive(team),rivals=this.alive(other(team)).length;
      if(!mates.some(u=>u.weapon!=='basic')||attacking&&this.planted||!attacking&&!this.planted)continue;
      const walk=(u:Unit)=>shortestPath('doca-v2',u.sector,this.planted!.sector)?.ms??0;
      const late=!attacking&&!mates.some(u=>u.action?.kind==='defuse')&&mates.every(u=>this.now+walk(u)+DEFUSE_MS+R3.retakeMarginMs>this.planted!.deadline);
      if(!late){
        if(rivals-mates.length<(mates.length===1?2:R3.behind))continue;
        const key=`save:${team}:${mates.length}:${rivals}:${this.planted?1:0}`;if(this.#judged.has(key))continue;this.#judged.add(key);
        if(this.#percent(key)>=R3.callBase+(this.#leadership(team)-50)*R3.callPerPoint)continue;
      }
      this.#saving[team]=true;
      const caller=[...mates].sort((a,b)=>Number(!!b.igl)-Number(!!a.igl)||leadership(b.attrs)-leadership(a.attrs))[0];
      this.#emit({kind:'save_call',team,actor:caller.id,detail:late?'no time left':'outnumbered'});
    }
  }
  /** The way back of one athlete who follows the call, or null to keep fighting. */
  #saveStep(u:Unit):Decision|null{
    if(!this.#saving[u.team]||u.weapon==='basic'||this.#percent(`stay:${u.id}`)<(100-u.attrs[6])*R3.disobey)return null;
    const base:Sector=u.team===this.options.attacking?'attack':'defense';if(u.sector===base)return {kind:'wait'};
    const blocked=this.areas.filter(a=>this.#active(a)&&a.kind==='barrier').flatMap(a=>a.edges),next=shortestPath('doca-v2',u.sector,base,blocked)?.path[1];
    return next&&!this.alive(other(u.team)).some(e=>e.sector===next&&this.#visible(u,e))?{kind:'move',to:next}:{kind:'wait'};
  }
  #think(){
    this.#observeAll();if(this.#r2())this.#perceive();if(this.#r3())this.#judgeSave();
    const actionTime=this.now-(this.options.map==='doca-v2'?PREPARATION_MS:0);
    const falseSite=this.#targets[this.options.attacking]==='A'?'B':'A';
    const pressure=this.options.map!=='doca-v2'||this.alive(this.options.attacking).some(u=>u.sector===falseSite||u.sector===(falseSite==='A'?'corridor_a':'corridor_b'));
    if(this.options.map==='doca-v2'&&!this.#feintPressureShown&&pressure&&this.options.plans[this.options.attacking].attack==='feint'){this.#feintPressureShown=true;this.#emit({kind:'feint_pressure',team:this.options.attacking,sector:falseSite,detail:'Atacantes alcançaram o corredor ou ponto da finta.'});}
    if(!this.#feintShown&&actionTime>=(this.#r3()?R3.feintMs:18000)&&(this.options.map==='doca-v2'?this.#feintPressureShown:pressure)&&this.options.plans[this.options.attacking].attack==='feint'){this.#feintShown=true;this.#emit({kind:'strategy_shift',team:this.options.attacking,sector:this.#targets[this.options.attacking],detail:'Fim da finta; rotação para o foco confirmado.'});}
    for(const team of ['A','B'] as const)if(team===this.options.attacking&&!this.#targetChosen[team]&&(actionTime>=10000&&this.options.plans[team].attack==='control'||this.#r2()&&actionTime>=6000&&actionTime<30000&&this.options.plans[team].attack!=='fast')){
      const ranked=this.alive(team).sort((a,b)=>(b.attrs[3]*.35+b.attrs[5]*.30+b.attrs[6]*.20+b.attrs[7]*.15)-(a.attrs[3]*.35+a.attrs[5]*.30+a.attrs[6]*.20+a.attrs[7]*.15));
      const igl=ranked.find(p=>p.igl)??ranked[0];
      const known=[...this.#knowledge[team].values()].filter(s=>s.until>this.now);
      const presence=[...this.#presence[team].entries()].filter(([,s])=>s.until>this.now);
      if(this.#r2()&&this.options.plans[team].attack!=='control'){
        if(known.filter(s=>s.sector===this.#targets[team]).length<R2.crowded)continue;
        this.#targetChosen[team]=true;if(!this.rng.decisions.chance(clamp(Math.round((this.#leadership(team)-45)*100),0,6000)))continue;
        this.#targets[team]=this.#targets[team]==='A'?'B':'A';this.#emit({kind:'igl_call',actor:igl.id,sector:this.#targets[team],detail:'crowded site'});continue;
      }
      if(igl&&(known.length||presence.length)&&this.rng.decisions.chance(Math.round(this.#r2()?clamp(this.#leadership(team)*100,500,9500):igl.attrs[3]*100))){
        const count=(site:Sector)=>known.filter(s=>s.sector===site).length+(presence.some(([sector,s])=>sector===site&&s.present)?1:0);
        if(count('A')!==count('B')){this.#targets[team]=count('A')<count('B')?'A':'B';this.#targetChosen[team]=true;this.#emit({kind:'igl_call',actor:igl.id,sector:this.#targets[team],detail:'observed presence'});}
      }
    }
    for(const u of this.alive()){
      if(u.nextDecision>this.now||!this.#canAct(u))continue;
      const view=this.observeFor(u.id);
      let decision=decide(view,this.rng.decisions,this.options.tacticalPolicy,this.#dbo04b());
      // DBO-04-B: in a fast execution each attacker waits its turn before crossing into the site.
      if(this.#dbo04b()&&u.team===this.options.attacking&&view.plan.attack==='fast'&&decision.kind==='move'&&(u.sector==='reception'&&decision.to==='corridor_a'||u.sector==='maintenance'&&decision.to==='corridor_b')){
        const first=this.#firstCross.get(u.id)??this.now;this.#firstCross.set(u.id,first);
        const lead=(x:Unit)=>x.role==='Entry'?-2:x.role==='Second'?-1:0;
        const rank=this.units.filter(x=>x.team===u.team).sort((a,b)=>lead(a)-lead(b)||AGENTS.indexOf(a.agent)-AGENTS.indexOf(b.agent)).indexOf(u);
        if(this.now<first+rank*(this.#r3()?R3:this.#r2()?R2:DBO04B).fastSpacingMs)decision={kind:'wait'};
      }
      const back=this.#r3()?this.#saveStep(u):null;if(back)decision=back;
      this.issue(u.id,decision);
      // Professional discipline affects execution timing; no hidden attribute bonuses.
      u.nextDecision=this.now+Math.round(300+(100-u.attrs[6])*3+(100-u.attrs[5])*2+(this.#r2()?(60-this.#leadership(u.team))*4:0));
    }
    this.#schedule({at:this.now+250,phase:4,kind:'think'});
  }
  #processDamage(batch:Scheduled[]){
    const hits:Hit[]=[];
    for(const e of batch){
      if(e.kind==='shot'){
        const u=this.get(e.actor!),t=this.get(e.target!);
        if(!u||!t||e.token!==u.shotToken||!this.#canShoot(u)||u.readyAt>this.now||!this.#canFireAt(u,t)){if(u&&e.token===u.shotToken)this.#stopShot(u);continue;}
        const range=this.#range(u,t),a=this.#score(u)+(u.weapon==='precision'?RANGE_SCORE[range]:0),b=this.#score(t)+(t.weapon==='precision'?RANGE_SCORE[range]:0);
        const hit=this.rng.combat.chance(clamp(probability(a,b)-opticalPenalty(this.effects,this.now,u),1000,9000));this.#emit({kind:'shot',actor:u.id,target:t.id,detail:hit?'hit':'miss'});
        if(hit)hits.push({actor:u.id,target:t.id,raw:WEAPONS[u.weapon].damage*100,kind:'weapon_damage'});
        const cadence=(u.weapon==='precision'?CADENCE_PRECISION[this.#aim(u,t)]:WEAPONS[u.weapon].cadence)*(u.movement?2:1);
        this.#schedule({at:this.now+cadence,phase:0,kind:'shot',actor:u.id,target:t.id,token:u.shotToken});
      }else if(e.kind==='blast'){
        const blast=this.#explosions.get(e.id!);if(!blast)continue;
        const owner=this.get(blast.owner)!;
        // Placed explosives persist after death and re-evaluate occupancy at detonation.
        for(const t of this.#targetsIn(owner,blast.sector,blast.targets))hits.push({actor:blast.owner,target:t.id,raw:blast.damage,kind:'blast_damage'});
        this.#explosions.delete(e.id!);
      }else if(e.kind==='zoneTick'){
        const area=this.areas.find(a=>a.id===e.id);if(!area||!this.#active(area))continue;
        for(const t of this.alive(other(area.team)).filter(u=>!u.movement&&u.sector===area.sector))hits.push({actor:area.owner,target:t.id,raw:area.value,kind:'zone_damage'});
      }
    }
    this.#applyHits(hits);
  }
  #process(e:Scheduled){
    if(e.kind==='organize'){
      if(this.#dbo04b()){
        for(const u of this.alive(other(this.options.attacking)))this.issue(u.id,{kind:'move',to:'gallery'});
        this.#schedule({at:DBO04B.secondPreparationMs,phase:4,kind:'stage'});
      }
      const plan=this.options.plans[this.options.attacking];
      for(const u of this.alive(this.options.attacking)){
        const index=this.#r2()?attackOrder(this.#slots(u.team)).findIndex(x=>x.id===u.id):AGENTS.indexOf(u.agent),site=plan.attack==='feint'?(plan.site==='A'?'B':'A'):plan.site;
        if(plan.attack==='control'&&(this.#r2()?index<R2.control:index%2===0)||plan.attack==='split'&&index%2===0||this.#lurker[u.team]===u.id&&(plan.attack==='control'||plan.attack==='feint'))continue;
        this.issue(u.id,{kind:'move',to:site==='A'?'attack_west':'attack_east'});
      }
      return;
    }
    if(e.kind==='stage'){
      const defending=other(this.options.attacking),plan=this.options.plans[defending];
      const roster=this.alive(defending).sort((a,b)=>AGENTS.indexOf(a.agent)-AGENTS.indexOf(b.agent));
      const defaults=this.#r2()?defenseSpots(plan):plan.defense==='retake'?['A','B','gallery','gallery','gallery']:plan.defense==='aggressive'?['A','B','mid','mid','mid']:['A','B','A','B','mid'];
      if(this.#r2()){const order=defenseOrder(this.#slots(defending)).map(x=>x.id);roster.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));}
      for(const [i,u] of roster.entries()){
        const next=shortestPath('doca-v2',u.sector,(plan.defenseAssignments?.[u.id]??defaults[i]) as Sector)?.path[1];
        if(next==='gallery_a'||next==='gallery_b')this.issue(u.id,{kind:'move',to:next});
      }
      return;
    }
    if(e.kind==='actionStart'){this.#emit({kind:'action_start',detail:'Fim da preparação; ambas as equipes liberadas.'});return;}
    if(e.kind==='reworkActivate'){const effect=this.effects.find(x=>x.id===e.id);if(effect&&presentEffect(effect,this.now))this.#emit({kind:'effect_activated',actor:effect.owner,ability:effect.ability,sector:effect.sector,detail:effect.id});return;}
    if(e.kind==='reworkExpire'){const effect=this.effects.find(x=>x.id===e.id);if(effect&&effect.active)this.#endEffect(effect,'expired');return;}
    if(e.kind==='think'){this.#think();return;}
    if(e.kind==='script'){this.issue(e.actor!,e.decision!);return;}
    if(e.kind==='timeout'){if(!this.planted)this.#finish(other(this.options.attacking),'time_expired');return;}
    if(e.kind==='detonate'){if(this.planted)this.#finish(this.options.attacking,'detonation');return;}
    if(e.kind==='scanTick'){
      const area=this.areas.find(a=>a.id===e.id);if(!area||!this.#active(area))return;
      if(area.value===1){const owner=this.get(area.owner);for(const enemy of this.alive(other(area.team)))if(this.options.map!=='doca-v2'||owner&&this.#visible(owner,enemy))this.#reveal(area.team,enemy,1000,'sweep');}
      else this.#presence[area.team].set(area.sector,{present:this.alive(other(area.team)).some(x=>x.sector===area.sector),until:area.until});
      if(this.now+1000<area.until)this.#schedule({at:this.now+1000,phase:4,kind:'scanTick',id:area.id});return;
    }
    const u=e.actor?this.get(e.actor):undefined;if(!u||u.vital.life<=0)return;
    if(e.kind==='arrive'){
      const movement=u.movement;if(!movement||movement.token!==e.token)return;
      this.#arrive(u,movement.to,!!movement.step);return;
    }
    if(e.kind==='complete'){
      const action=u.action;if(!action||action.token!==e.token)return;u.action=null;
      if(action.kind==='cast')this.#resolveAbility(u,action.slot!,action.sector!,action.target,action.edge,action.edges);
      else if(action.kind==='plant'&&!this.planted){
        this.planted={sector:u.sector,deadline:this.now+DETONATION_MS};this.#emit({kind:'planted',actor:u.id,sector:u.sector});this.#schedule({at:this.planted.deadline,phase:5,kind:'detonate'});
      }else if(action.kind==='defuse'&&this.planted){this.#emit({kind:'defused',actor:u.id});this.#finish(other(this.options.attacking),'defused');}
      else if(action.kind==='destroy'){
        const effect=this.effects.find(e=>e.id===action.device);if(effect&&presentEffect(effect,this.now)&&effect.sector===u.sector){this.#endEffect(effect,'neutralized');this.#emit({kind:'destroyed',actor:u.id,detail:effect.id});}
        const device=this.areas.find(a=>a.id===action.device);if(device&&this.#active(device)){device.active=false;this.#emit({kind:'destroyed',actor:u.id,detail:device.id});}
      }
    }
  }
  advance(until:number){
    integer(until,this.now,140001+(this.options.map==='doca-v2'?PREPARATION_MS:0),'advance time');
    while(this.#queue.length&&!this.result){
      this.#queue.sort((a,b)=>a.at-b.at||a.phase-b.phase||this.#compareActors(a.actor??a.id??'',b.actor??b.id??''));
      if(this.#queue[0].at>until)break;
      const at=this.#queue[0].at;this.#progress(at);this.now=at;
      for(const u of this.units){
        if(!u.buffs.some(b=>b.kind==='temporary'&&b.until>this.now))u.vital.temporary=0;
        u.buffs=u.buffs.filter(b=>b.until>this.now);
      }
      while(this.#queue.some(e=>e.at===at)&&!this.result){
        this.#queue.sort((a,b)=>a.at-b.at||a.phase-b.phase||this.#compareActors(a.actor??a.id??'',b.actor??b.id??''));
        const first=this.#queue.shift()!;if(++this.processed>100000)throw new Error('Round event limit');
        if(first.phase===0){
          const batch=[first];while(this.#queue[0]?.at===at&&this.#queue[0]?.phase===0)batch.push(this.#queue.shift()!);
          this.processed+=batch.length-1;this.#processDamage(batch);
        }else if(first.phase===2){
          const batch=[first];while(this.#queue[0]?.at===at&&this.#queue[0]?.phase===2)batch.push(this.#queue.shift()!);
          this.processed+=batch.length-1;
          // Resolve interruptions and visual blockers before other casts. Damage created
          // by completed casts is applied after this group and before objective completion.
          const priority=(e:Scheduled)=>{const u=e.actor?this.get(e.actor):null,slot=u?.action?.slot;
            const kind=u&&slot!==undefined?ABILITIES[u.agent][slot].kind:'';return kind==='interrupt'?0:['smoke','barrier','optical_wall','optical_filter'].includes(kind)?1:2;};
          batch.sort((a,b)=>priority(a)-priority(b)||this.#compareActors(a.actor??'',b.actor??''));
          for(const e of batch)this.#process(e);
        }else this.#process(first);
        this.#enforceBarriers();this.#rescheduleMovement();this.#observeAll();this.#refreshShots();
      }
      if(!this.result)this.#checkEnd();
    }
    if(!this.result){this.#progress(until);this.now=until;this.#observeAll();}
    return this.result;
  }
  run(){this.advance(140001+(this.options.map==='doca-v2'?PREPARATION_MS:0));if(!this.result)throw new Error('Non-terminating round');return this.result;}
}

export function simulateRound(profiles:Profile[],options:SimulationOptions){return new TacticalRound(profiles,options).run();}
