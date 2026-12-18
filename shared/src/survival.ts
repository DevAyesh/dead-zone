import { clearSegment,route } from './navigation'
import { applyIncoming,type Gear,type Target } from './combat'
import { createRelaySecurity, tickRelaySecurity, type RelaySecurity } from './relay-security'
import type { Difficulty } from './protocol'
export { route,walkable } from './navigation'
type Pursuit = {id:string;x:number;z:number;retry:number;stalled:number}
export type Creature = Target & {kind:'infected'|'brute'|'warden';maxHp:number;clock:number;route:Array<{x:number;z:number}>;pursuit?:Pursuit}
export type PlayerTarget={id:string; x:number; z:number; gear:Gear}
export type SurvivalState={phase:'breather'|'wave'|'warden-defeated'|'failed';wave:number;next:number;enemies:Creature[];security?:RelaySecurity}
export const survivalTargets=(s:SurvivalState):Target[]=>s.security?[...s.enemies,s.security.body]:s.enemies
export type WaveView={phase:SurvivalState['phase'];wave:number;next:number;remaining:number}
export const waveView=(s:SurvivalState):WaveView=>({phase:s.phase,wave:s.wave,next:Math.ceil(Math.max(0,s.next)/30),remaining:s.enemies.filter(e=>e.hp>0).length})
export function createSurvival():SurvivalState{return {phase:'breather',wave:0,next:120,enemies:[]}}
const gates=[[-14,-16],[0,-17],[14,-16],[-15,-1],[15,-1],[15,15],[-15,15],[-3,-13],[4,-9]]
const diff={recruit:.8,standard:1,veteran:1.25}
function spawn(state:SurvivalState,count:number,difficulty:Difficulty){
 state.wave++
 const n=state.wave===5?Math.min(8,count+3):Math.min(14,3+state.wave+2*(count-1))
 state.enemies=Array.from({length:n},(_,i)=>{
  const [x,z]=gates[(i+state.wave+2*(i>=gates.length?1:0))%gates.length]
  const kind=state.wave===5&&i===0?'warden':state.wave>=3&&i%4===0?'brute':'infected'
  const maxHp=Math.round((kind==='warden'?290:kind==='brute'?112:42+4*state.wave)*diff[difficulty])
  return {id:'creature-'+state.wave+'-'+i,x,y:kind==='warden'?1.37:1.08,z,hp:maxHp,maxHp,reset:0,kind,clock:i%12,route:[]}
 })
 state.security=state.wave===1?createRelaySecurity():undefined
 state.phase='wave';state.next=0
}
export function tickSurvival(s:SurvivalState,players:PlayerTarget[],difficulty:Difficulty){
 if(s.phase==='failed'||s.phase==='warden-defeated')return
 const active=players.filter(p=>p.gear.health>0)
 if(!active.length){s.phase='failed';return}
 if(s.phase==='breather'){
  if(--s.next<=0)spawn(s,players.length,difficulty)
  return
 }
 if(s.enemies.every(e=>e.hp<=0)){
  s.security=undefined
  if(s.wave>=5){s.phase='warden-defeated';return}
  s.phase='breather';s.next=150;return
 }
 if(s.security)tickRelaySecurity(s.security,active,difficulty)
 for(const e of s.enemies){
  if(e.hp<=0)continue
  const p=active.reduce((a,b)=>Math.hypot(a.x-e.x,a.z-e.z)<Math.hypot(b.x-e.x,b.z-e.z)?a:b)
  const dist=Math.hypot(p.x-e.x,p.z-e.z)
  e.clock++
  // A player can hug cover closer than the enemy can walk. Require a clear
  // line of sight for contact damage without requiring an enemy-sized endpoint.
  if(dist<=1.23&&clearSegment(e.x,e.z,p.x,p.z,0)){
   if(e.clock%(e.kind==='warden'?20:29)===0)applyIncoming(p.gear,Math.round((e.kind==='warden'?19:e.kind==='brute'?13:8)*diff[difficulty]))
   e.route.length=0
   continue
  }

  const open=dist<9&&clearSegment(e.x,e.z,p.x,p.z)
  if(open)e.route.length=0
  else {
   const pursuit=e.pursuit??={id:p.id,x:p.x,z:p.z,retry:e.clock,stalled:0}
   const targetChanged=pursuit.id!==p.id||Math.hypot(pursuit.x-p.x,pursuit.z-p.z)>1
   if(e.clock>=pursuit.retry&&(targetChanged||!e.route.length||pursuit.stalled>=3)){
    e.route=route(e.x,e.z,p.x,p.z)
    // Bound searches and stagger simultaneous enemies; stable paths are reused.
    e.pursuit={id:p.id,x:p.x,z:p.z,retry:e.clock+(e.route.length?12:30)+e.clock%5,stalled:0}
   }
   // Only discard waypoints when the later segment is independently clear.
   // Bound lookahead and spread these checks across enemy ticks.
   if(e.clock%6===0)for(let i=Math.min(5,e.route.length-1);i>0;i--){
    const next=e.route[i]
    if(clearSegment(e.x,e.z,next.x,next.z)){e.route.splice(0,i);break}
   }
  }
  const goal=open?p:e.route[0];if(!goal)continue
  const dx=goal.x-e.x,dz=goal.z-e.z,len=Math.hypot(dx,dz)
  const speed=(e.kind==='warden'?1.58:e.kind==='brute'?1.46:2.14)*(1+(s.wave-1)*.075)*diff[difficulty]/30
  const x=len<=speed?goal.x:e.x+dx/len*speed,z=len<=speed?goal.z:e.z+dz/len*speed
  if(clearSegment(e.x,e.z,x,z)){
   e.x=x;e.z=z
   if(!open&&len<=speed)e.route.shift()
   if(e.pursuit)e.pursuit.stalled=0
  }else if(e.pursuit){
   // The next tick can try another validated waypoint; repeated blocked
   // movement invalidates the route after the plan throttle expires.
   e.pursuit.stalled++
  }
 }
}
