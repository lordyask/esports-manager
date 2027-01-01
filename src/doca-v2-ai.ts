import {CURRENT_TACTICAL_POLICY} from './tactical-types.ts';
import {ABILITIES} from './abilities.ts';
import type {Slot} from './abilities.ts';
import {edgeKey,shortestPath} from './rules.ts';
import {ATTACK_BASE,DEFENSE_BASE,docaSightLink,isDocaArea} from './doca-v2.ts';
import {R2,zoneOf,defenseSpots,attackOrder,defenseOrder} from './motor-r2.ts';
import type {Decision,Observation,TacticalPolicy} from './tactical-types.ts';

// Only retreat along the baseward path. A blocked first step is not a reason
// to turn toward the fight and circle the map to get home.
export function preserveRetreat(view:Observation):Decision {
 const from=view.self.sector;
 const next=shortestPath('doca-v2',from,'attack')?.path[1];
 if(!next)return {kind:'wait'};
 const edge=edgeKey(from,next);
 const occupied=view.visible.some(enemy=>enemy.visibleExits?.includes(edge)??(enemy.sector===next));
 if(view.blocked.includes(edge)||occupied)return {kind:'wait'};
 return {kind:'move',to:next,intent:'preserve'};
}

/** Route decisions use only the team's public observations and its own orders. */
export function decideDocaV2(view:Observation,policy:TacticalPolicy=CURRENT_TACTICAL_POLICY):Decision {
 const {self}=view,attacking=self.team===view.attacking;
 if(!isDocaArea(self.sector))return {kind:'wait'};
 const all=[self,...view.allies].sort((a,b)=>(a.slot??0)-(b.slot??0)),alive=all.filter(a=>a.life>0);
 const roster=all,otherSite=view.attackTarget==='A'?'B':'A';
 let destination:'A'|'B'|'mid'|'gallery'|'link_a'|'link_b'|'corridor_a'|'corridor_b'|'cover_a'|'cover_b';
 if(view.planted){
  if(attacking)return {kind:'wait'};
  destination=view.planted.sector==='A'?'A':'B';
 }else if(attacking){
  const strategy=view.plan.attack;
  const site=strategy==='feint'&&!view.feintShifted?otherSite:view.attackTarget;
  destination=site;
  if(strategy==='control'&&view.now<15000&&(!view.r2||attackOrder(roster).findIndex(a=>a.id===self.id)<R2.control)&&['attack','attack_west','attack_east','triage','bend_south','bend_north','mid'].includes(self.sector))destination='mid';
  // Motor r2: the Lurker works away from the group, through the middle, and joins from the link.
  if(view.r2&&(strategy==='control'||strategy==='feint')&&view.r2.lurker===self.id&&view.now<R2.lurkMs+12000){
   const link=view.attackTarget==='A'?'link_a':'link_b';
   if(view.now<R2.lurkMs&&self.sector==='mid')return {kind:'wait'};
   destination=view.now<R2.lurkMs&&self.sector!==link&&self.sector!==view.attackTarget?'mid':view.attackTarget;
  }
  // Motor r2: a feint shows itself in the corridor and does not enter the false site.
  if(view.r2&&strategy==='feint'&&!view.feintShifted&&self.sector===(site==='A'?'corridor_a':'corridor_b'))return {kind:'wait'};
  if(strategy==='split'&&view.now<35000){
   const order=view.r2?attackOrder(roster):roster,index=order.findIndex(a=>a.id===self.id);
   const flank=index%2===0,stage=flank?(site==='A'?'link_a':'link_b'):(site==='A'?'corridor_a':'corridor_b');
   const ready=new Set([site,site==='A'?'link_a':'link_b',site==='A'?'corridor_a':'corridor_b']);
   const otherGroup=order.some((a,i)=>a.life>0&&i%2!==index%2&&ready.has(a.sector));
   if(self.sector===stage&&!otherGroup)return {kind:'wait'};
   if(!ready.has(self.sector))destination=stage;
  }
  if(self.sector===destination)return {kind:'wait'};
 }else{
  const explicit=view.plan.defenseAssignments?.[self.id];
  const roster=view.r2?defenseOrder(all):all,index=roster.findIndex(a=>a.id===self.id);
  const defaults=view.r2?defenseSpots(view.plan):view.plan.defense==='retake'?['A','B','gallery','gallery','gallery']:view.plan.defense==='aggressive'?['A','B','mid','mid','mid']:['A','B','A','B','mid'];
  destination=explicit??(defaults[Math.max(0,index)] as 'A'|'B'|'mid'|'gallery');
  const known=view.known;
  const siteOf=(s:string)=>['A','cover_a','corridor_a','reception','link_a','gallery_a'].includes(s)?'A':['B','cover_b','corridor_b','maintenance','link_b','gallery_b'].includes(s)?'B':null;
  const countA=known.filter(x=>siteOf(x.sector)==='A').length,countB=known.filter(x=>siteOf(x.sector)==='B').length;
  const focus=view.r2?.focus??null;
  // Motor r2: the team remembers the site under pressure; an Anchor only leaves the post for a mass attack.
  const observed=view.r2?(focus&&(self.role!=='Anchor'||focus.site===destination||focus.count>=R2.anchorLeaves)?focus.site:null):countA>countB?'A':countB>countA?'B':null;
  const patient=view.plan.defense==='reading'||view.plan.defenseInstruction==='cautious';
  if(observed&&(!!view.r2||!patient||known.length>=2||view.now>=30000))destination=observed;
  // A defender should leave its assigned site for cover only if that position
  // can observe at least one of its entrances. Older matches retain their policy.
  if(!observed&&(destination==='A'||destination==='B')){
   const assigned=roster.filter((a,i)=>(view.plan.defenseAssignments?.[a.id]??defaults[i])===destination);
   const cover=destination==='A'?'cover_a':'cover_b';
   const entrances=destination==='A'?['corridor_a','link_a','gallery_a'] as const:['corridor_b','link_b','gallery_b'] as const;
   if(assigned[1]?.id===self.id&&(policy==='doca-v2-tactical-r4'||entrances.some(entry=>docaSightLink(cover,entry))))destination=cover;
  }
  if(self.sector===destination)return {kind:'wait'};
 }
 // After repeated contact on the same approach, keep the plan's waypoint
 // and try another connection instead of shuttling between the same two areas.
 const retreatEdge=attacking&&self.life<3500&&!view.planted&&policy==='doca-v2-tactical-r7'&&view.plan.attackInstruction==='preserve'?view.retreatEdge:undefined;
 let path=shortestPath('doca-v2',self.sector,destination,view.blocked);
 if(retreatEdge&&path?.path.some((area,i,route)=>i>0&&edgeKey(route[i-1],area)===retreatEdge)){
  path=shortestPath('doca-v2',self.sector,destination,[...view.blocked,retreatEdge])??path;
 }
 if(!path||path.path.length<2)return {kind:'wait'};
 const next=path.path[1];
 // Do not force five defenders to different sites; explicit assignments remain valid.
 // A visible opponent on the next connection can be fought instead of crossing blindly.
 if(view.visible.some(e=>e.sector===self.sector||e.sector===next))return {kind:'wait'};
 if(attacking&&view.plan.attackInstruction==='utility'&&view.now<1500&&ATTACK_BASE.includes(self.sector))return {kind:'wait'};
 if(attacking&&view.plan.attackInstruction==='trade'&&view.now<15000&&alive.filter(a=>a.sector===self.sector).length<2)return {kind:'wait'};
 for(const slot of [0,1,2,3] as Slot[]){
  if(slot===3?self.ult<8||self.usedUlt:!self.charges[slot])continue;
  const kind=ABILITIES[self.agent][slot].kind;
  // Motor r2: acceleration is kept for the crossing that leads to the contested site.
  if(kind==='speed'&&view.r2&&!(attacking?zoneOf(next)===view.attackTarget&&zoneOf(self.sector)===view.attackTarget:!!view.r2.focus||!!view.planted))continue;
  if(kind==='speed'&&view.now<40000&&!DEFENSE_BASE.includes(self.sector))return {kind:'cast',slot};
  if(kind==='dash'||kind==='step')return {kind:'cast',slot,sector:next};
 }
 return {kind:'move',to:next};
}
