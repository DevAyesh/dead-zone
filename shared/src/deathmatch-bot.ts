import { hasSight, tuning, type Gear } from './combat'
import { deathmatchBounds, deathmatchFacility, deathmatchSpawns } from './deathmatch-map'
import { movementVector } from './facility'
import { createNavigation } from './navigation'
import { idle, type Controls, type Difficulty } from './protocol'

type Point = { x:number; z:number }
type Position = Point & {y:number}
type Rival = Position & {id:string;crouch:boolean}
const nav=createNavigation(deathmatchFacility,deathmatchBounds,.58)
const difficultyRules={
 recruit:{reaction:18,turn:.075,aimError:.046,burst:8,pause:16},
 standard:{reaction:11,turn:.105,aimError:.031,burst:12,pause:11},
 veteran:{reaction:7,turn:.13,aimError:.021,burst:15,pause:8},
} satisfies Record<Difficulty,{reaction:number;turn:number;aimError:number;burst:number;pause:number}>
const heading=(from:Point,to:Point)=>Math.atan2(from.x-to.x,from.z-to.z)
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
// Send the first opponent through the central lane and flank with the others.
const openingPatrol=[0,6,7]
const lastSightTicks=90
const inView=Math.cos(Math.PI*.40)

export function createBot(index:number) {
 return {index,yaw:wrap(index*2.1),pitch:0,target:'',seenAt:0,memoryUntil:0,lastSeen:undefined as Point|undefined,
  goal:undefined as Point|undefined,path:[] as Point[],routeAt:0,checkpoint:undefined as Point|undefined,
  progressAt:0,patrol:openingPatrol[index%openingPatrol.length]}
}

export type DeathmatchBot=ReturnType<typeof createBot>
export function botControls(bot:DeathmatchBot, at:Position,gear:Gear,rivals:readonly Rival[],tick:number,difficulty:Difficulty):Controls {
 const rules=difficultyRules[difficulty], input=idle(0,bot.yaw)
 const eye={...at,y:at.y+.65}
 const visible=rivals.filter(r=>{
  const angle=wrap(heading(eye,r)-bot.yaw)
  return distance(eye,r)<38&&(Math.cos(angle)>=inView||distance(eye,r)<2)
   &&hasSight(eye,{...r,y:r.y+(r.crouch?.22:.43)},deathmatchFacility)
 }).sort((a,b)=>Number(b.id===bot.target)-Number(a.id===bot.target)||distance(eye,a)-distance(eye,b))
 const rival=visible[0]
 if(rival){
  if(bot.target!==rival.id){bot.target=rival.id;bot.seenAt=tick}
  bot.lastSeen={x:rival.x,z:rival.z};bot.memoryUntil=tick+lastSightTicks
 }else bot.target='' // reacquiring requires a fresh reaction; cannot shoot at a remembered point
 if(bot.lastSeen&&(tick>=bot.memoryUntil||!rival&&distance(at,bot.lastSeen)<.85))bot.lastSeen=undefined
 let goal=bot.lastSeen??deathmatchSpawns[bot.patrol]
 if(!bot.lastSeen&&distance(at,goal)<.85){
  bot.patrol=(bot.patrol+3)%deathmatchSpawns.length;goal=deathmatchSpawns[bot.patrol]
 }
 const clear=(a:Point,b:Point)=>nav.clearSegment(a.x,a.z,b.x,b.z)
 const canMoveDirect=clear(at,goal)
 if(!bot.checkpoint||tick>=bot.progressAt){
  if(bot.checkpoint&&distance(at,bot.checkpoint)<.3&&distance(at,goal)>8){bot.path=[];bot.routeAt=0}
  bot.checkpoint={x:at.x,z:at.z};bot.progressAt=tick+30
 }
 if(!canMoveDirect&&(tick>=bot.routeAt||!bot.goal||distance(goal,bot.goal)>3)){
  bot.path=nav.route(at.x,at.z,goal.x,goal.z);bot.goal={...goal};bot.routeAt=tick+24
 }
 while(bot.path[0]&&distance(at,bot.path[0])<.35)bot.path.shift()
 if(!canMoveDirect){
  // Skip intervening nodes only when the entire swept segment is clear.
  for(let j=Math.min(10,bot.path.length-1);j>0;j--)if(clear(at,bot.path[j])){bot.path.splice(0,j);break}
 }
 const next=canMoveDirect?goal:bot.path[0]
 const steer=next?heading(at,next):wrap(bot.yaw+.5)
 const dist=rival?distance(at,rival):Infinity
 const aim= rival?heading(at,rival)+Math.sin(tick*.27+bot.index*1.7)*rules.aimError:steer
 bot.yaw=wrap(bot.yaw+Math.max(-rules.turn,Math.min(rules.turn,wrap(aim-bot.yaw))))
 const wantPitch=rival?Math.atan2(rival.y+(rival.crouch?.22:.43)-eye.y,dist):0
 bot.pitch+=Math.max(-.075,Math.min(.075,wantPitch-bot.pitch))
 input.yaw=bot.yaw;input.pitch=bot.pitch
 if(next&&clear(at,next)){
  const angle=wrap(steer-bot.yaw)
  if(!rival||dist>13||!canMoveDirect){
   if(!rival){
    // Rotate into the safe corridor before walking; a quantized diagonal
    // near a corner can leave the path even though its waypoint is valid.
    if(Math.abs(angle)<.055){input.forward=1;input.sprint=canMoveDirect&&distance(at,next)>3}
   }else{
    let best=0
    for(const forward of [-1,0,1])for(const strafe of [-1,0,1]){
     const v=movementVector({...input,forward,strafe})
     const length=Math.hypot(v.x,v.z)
     if(!length||!clear(at,{x:at.x+v.x*.12,z:at.z+v.z*.12}))continue
     const fit=((next.x-at.x)*v.x+(next.z-at.z)*v.z)/length
     if(fit>best){best=fit;input.forward=forward;input.strafe=strafe}
    }
   }
  }else{
   const side=Math.floor((tick+bot.index*17)/35)%2?1:-1
   const x=Math.cos(bot.yaw)*side,z=-Math.sin(bot.yaw)*side
   if(clear(at,{x:at.x+x*.8,z:at.z+z*.8}))input.strafe=side
   else if(clear(at,{x:at.x-x*.8,z:at.z-z*.8}))input.strafe=side===1?-1:1
  }
 }
 const item=gear.active
 if(!gear.reloadTicks){
  if(!gear.rounds[item]&&!gear.reserve[item])input.equip=(['rifle','pistol','smg','marksman','shotgun'] as const).find(arm=>gear.rounds[arm]>0||gear.reserve[arm]>0)
  else if(gear.effect===0&&item==='pistol')input.equip='rifle'
  else if(!gear.rounds[item]||!rival&&gear.rounds[item]<tuning[item].capacity/3)input.reload=gear.reserve[item]>0
 }
 const sinceSeen=tick-bot.seenAt-rules.reaction
 input.fire=!!rival&&sinceSeen>=0&&sinceSeen%(rules.burst+rules.pause)<rules.burst
  &&dist<tuning[item].reach && Math.abs(wrap(aim-bot.yaw))<.032 && Math.abs(wantPitch-bot.pitch)<.034
 return input
}
