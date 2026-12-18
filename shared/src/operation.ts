import { type Gear, type Item, tuning } from './combat'
import type { SurvivalState } from './survival'
export const SUPPLY = {x:0,z:9.8,radius:1.6}
export const EXTRACTION = {x:13,z:-15,radius:2.5}
export const RELAY = {x:0,z:1,radius:2}
export const SUPPLY_COST=25
const reviveTicks=60, bleedTicks=450, holdTicks=120
type Seat = {credits:number;down:number;bleeding:number;dead:boolean;pressed:boolean}
export type Participant = {id:string;x:number;z:number;gear:Gear;interact:boolean;interactPressed?:boolean}
type Pickup = {id:string;item:Item|'ammo';x:number;z:number;claimed:boolean}
export type Operation = {phase:'defend'|'extracting'|'extracted'|'lost';players:Record<string,Seat>;awardWave:number;hold:number;relay:number;pickups:Pickup[]}
export type OperationView={phase:Operation['phase'];relay:number;hold:number;seats:Record<string,{credits:number;down:number;dead:boolean}>;pickups:Pickup[]}
export function createOperation():Operation {
 return {phase:'defend',players:Object.create(null) as Record<string,Seat>,awardWave:0,hold:0,relay:100,pickups:[
  {id:'crate-a',item:'ammo',x:2.6,z:8.1,claimed:false},
  {id:'crate-b',item:'rifle',x:-3.3,z:-2.2,claimed:false},
  {id:'crate-c',item:'marksman',x:5.6,z:-8.2,claimed:false},
 ]}
}
export function operationView(o:Operation):OperationView{
 return {phase:o.phase,relay:Math.ceil(o.relay),hold:Math.floor(o.hold/holdTicks*100),
 seats:Object.fromEntries(Object.entries(o.players).map(([id,p])=>[id,{credits:p.credits,down:Math.floor(p.down/reviveTicks*100),dead:p.dead}])),pickups:o.pickups.filter(p=>!p.claimed)}
}
function nearby(a:{x:number;z:number},b:{x:number;z:number},distance:number){
 return (a.x-b.x)**2+(a.z-b.z)**2<=distance*distance
}
export function tickOperation(o:Operation,w:SurvivalState,party:Participant[]){
 if(o.phase==='extracted'||o.phase==='lost')return
 for(const p of party)o.players[p.id]??={credits:0,down:0,bleeding:0,dead:false,pressed:false}
 const live=party.filter(p=>p.gear.health>0)
 if(!live.length||w.phase==='failed'){o.phase='lost';return}
 if(w.phase==='breather'&&w.wave>o.awardWave){
  o.awardWave=w.wave
  for(const p of party)o.players[p.id]!.credits+=50
 }
 for(const p of party){
  const seat=o.players[p.id]!
  if(p.gear.health>0){seat.down=0;seat.bleeding=0;continue}
  if(seat.dead)continue
  if(++seat.bleeding>=bleedTicks){seat.dead=true;seat.down=0;continue}
  const ally=live.some(q=>q.interact&&nearby(p,q,1.8))
  seat.down=ally?seat.down+1:0
  if(seat.down>=reviveTicks){p.gear.health=40;seat.bleeding=0;seat.down=0}
 }
 for(const p of live){
  const seat=o.players[p.id]!
  const justPressed=p.interactPressed??(p.interact&&!seat.pressed)
  seat.pressed=p.interact
  if(justPressed&&nearby(p,SUPPLY,SUPPLY.radius)&&seat.credits>=SUPPLY_COST){
   seat.credits-=SUPPLY_COST;p.gear.shield=Math.min(100,p.gear.shield+25)
   if(tuning[p.gear.active].capacity)p.gear.reserve[p.gear.active]+=tuning[p.gear.active].capacity
  }
  for(const pickup of o.pickups)if(!pickup.claimed&&nearby(p,pickup,.9)){
   const item=pickup.item==='ammo'?p.gear.active:pickup.item
   if(!tuning[item].capacity)continue
   pickup.claimed=true;p.gear.reserve[item]+=tuning[item].capacity
   if(pickup.item!=='ammo'){p.gear.active=item;p.gear.reloadTicks=0}
  }
 }
 if(w.phase==='wave'){
  const pressure=w.enemies.filter(e=>e.hp>0&&nearby(e,RELAY,RELAY.radius)).length
  o.relay=Math.max(0,o.relay-pressure*.047)
  if(o.relay<=0){o.phase='lost';return}
 }
 if(w.phase==='warden-defeated'){
  o.phase='extracting'
  o.hold=live.every(p=>nearby(p,EXTRACTION,EXTRACTION.radius))?o.hold+1:0
  if(o.hold>=holdTicks)o.phase='extracted'
 }
}

