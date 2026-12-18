import { facility } from './facility'
import { applyIncoming,type Gear,type Target } from './combat'
import type { Difficulty } from './protocol'
export type Creature = Target & {kind:'infected'|'brute'|'warden';maxHp:number;clock:number;route:Array<{x:number;z:number}>}
export type PlayerTarget={id:string; x:number; z:number; gear:Gear}
export type SurvivalState={phase:'breather'|'wave'|'warden-defeated'|'failed';wave:number;next:number;enemies:Creature[]}
export type WaveView={phase:SurvivalState['phase'];wave:number;next:number;remaining:number}
export const waveView=(s:SurvivalState):WaveView=>({phase:s.phase,wave:s.wave,next:Math.ceil(Math.max(0,s.next)/30),remaining:s.enemies.filter(e=>e.hp>0).length})
export function createSurvival():SurvivalState{return {phase:'breather',wave:0,next:120,enemies:[]}}
const gates=[[-14,-16],[0,-17],[14,-16],[-15,-1],[15,-1],[15,15],[-15,15],[-3,-13],[4,-9]]
const navBoxes=facility.filter(b=>b.y+b.h/2>.25&&b.y-b.h/2<2)
export function walkable(x:number,z:number,r=.43){
 return Math.abs(x)<17.2&&Math.abs(z)<19.2&&!navBoxes.some(b=>Math.abs(b.x-x)<b.w/2+r&&Math.abs(b.z-z)<b.d/2+r)
}
const sizeX=37,sizeZ=39,mask=new Uint8Array(sizeX*sizeZ)
const coord=(i:number)=>({x:i%sizeX-18,z:Math.floor(i/sizeX)-19})
for(let i=0;i<mask.length;i++){const p=coord(i);if(walkable(p.x,p.z))mask[i]=1}
function nearest(x:number,z:number){
 let at=-1,best=Infinity
 for(let i=0;i<mask.length;i++)if(mask[i]){
  const p=coord(i),d=(p.x-x)**2+(p.z-z)**2
  if(d<best){best=d;at=i}
 }
 return at
}
export function route(x:number,z:number,gx:number,gz:number){
 const first=nearest(x,z),goal=nearest(gx,gz)
 if(first<0||goal<0||first===goal)return []
 const seen=new Int16Array(mask.length).fill(-1),q=[first];seen[first]=first
 for(let i=0;i<q.length&&seen[goal]<0;i++){
  const n=q[i]
  for(const m of [n%sizeX===0?-1:n-1,n%sizeX===sizeX-1?-1:n+1,n-sizeX,n+sizeX]){
   if(m<0||m>=mask.length||!mask[m]||seen[m]!==-1)continue
   seen[m]=n;q.push(m)
  }
 }
 if(seen[goal]<0)return []
 const path=[]
 for(let n=goal;n!==first;n=seen[n])path.push(coord(n))
 return path.reverse()
}
const direct=(x:number,z:number,xx:number,zz:number)=>{
 const count=Math.ceil(Math.hypot(xx-x,zz-z)/.35)
 for(let i=1;i<=count;i++)if(!walkable(x+(xx-x)*i/count,z+(zz-z)*i/count,.34))return false
 return true
}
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
  if(s.wave>=5){s.phase='warden-defeated';return}
  s.phase='breather';s.next=150;return
 }
 for(const e of s.enemies){
  if(e.hp<=0)continue
  const p=active.reduce((a,b)=>Math.hypot(a.x-e.x,a.z-e.z)<Math.hypot(b.x-e.x,b.z-e.z)?a:b)
  const dist=Math.hypot(p.x-e.x,p.z-e.z),open=dist<9&&direct(e.x,e.z,p.x,p.z)
  e.clock++
  if(dist<=1.23&&open){
   if(e.clock%(e.kind==='warden'?20:29)===0)applyIncoming(p.gear,Math.round((e.kind==='warden'?19:e.kind==='brute'?13:8)*diff[difficulty]))
   continue
  }
  if(!open&&(e.clock%14===0||!e.route.length))e.route=route(e.x,e.z,p.x,p.z)
  if(e.route[0]&&Math.hypot(e.x-e.route[0].x,e.z-e.route[0].z)<.22)e.route.shift()
  const goal=open?p:e.route[0];if(!goal)continue
  const dx=goal.x-e.x,dz=goal.z-e.z,len=Math.hypot(dx,dz)
  if(len<.02)continue
  const speed=(e.kind==='warden'?1.58:e.kind==='brute'?1.46:2.14)*(1+(s.wave-1)*.075)*diff[difficulty]/30
  const travel=Math.min(len,speed)
  const x=e.x+dx/len*travel,z=e.z+dz/len*travel
  if(walkable(x,z,.39)){e.x=x;e.z=z}else e.route=[]
 }
}

