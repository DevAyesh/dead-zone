import { applyIncoming, type Gear, type Target } from './combat'
import { clearSegment } from './navigation'

export const SECURITY_ALERT_TICKS = 21
const RANGE = 7.5
const RECOVERY = 46
const CENTER = { x:1.55, y:1.32, z:.42 }
const strength = { recruit:6, standard:8, veteran:10 }
type Phase = 'idle'|'warning'|'recover'|'offline'
type Player = {id:string;x:number;z:number;gear:Gear}
export type RelayShot = {id:number; x:number; z:number}
export type RelaySecurityView = {
 x:number;z:number;hp:number;yaw:number;phase:Phase;warning:number;focused:boolean;shot?:RelayShot
}

export type RelaySecurity = {
 direction:number;body:Target;phase:Phase;left:number;yaw:number;marked?:string;nextId:number;
 shot?:RelayShot;shotLife:number
}

export function createRelaySecurity():RelaySecurity {
 return {direction:1,body:{id:'relay-security',...CENTER,hp:58,reset:0},phase:'idle',left:0,yaw:0,nextId:1,shotLife:0}
}

export function relaySecurityView(s:RelaySecurity,viewer:string):RelaySecurityView {
 return {x:s.body.x,z:s.body.z,hp:s.body.hp,yaw:s.yaw,phase:s.phase,
  warning:s.phase==='warning'?s.left:0,focused:s.phase==='warning'&&s.marked===viewer,shot:s.shot}
}

export function tickRelaySecurity(s:RelaySecurity,players:readonly Player[],difficulty:keyof typeof strength) {
 if(s.shotLife>0&&--s.shotLife===0)s.shot=undefined
 if(s.body.hp<=0){s.phase='offline';s.marked=undefined;s.shot=undefined;return}
 const visible=(p:Player)=>p.gear.health>0&&Math.hypot(p.x-s.body.x,p.z-s.body.z)<=RANGE&&
  clearSegment(s.body.x,s.body.z,p.x,p.z,0)
 const orient=(p:Player)=>{s.yaw=Math.atan2(p.x-s.body.x,p.z-s.body.z)}
 const recover=(duration:number)=>{s.phase='recover';s.left=duration;s.marked=undefined}
 if(s.phase==='recover'){if(--s.left<=0)s.phase='idle';return}
 if(s.phase==='warning'){
  const player=players.find(p=>p.id===s.marked)
  if(!player||!visible(player)){recover(14);return}
  orient(player)
  if(--s.left>0)return
  applyIncoming(player.gear,strength[difficulty])
  s.shot={id:s.nextId++,x:player.x,z:player.z};s.shotLife=9
  recover(RECOVERY)
  return
 }
 let player:Player|undefined,best=Infinity
 for(const p of players)if(visible(p)){
  const d=Math.hypot(p.x-s.body.x,p.z-s.body.z)
  if(d<best){player=p;best=d}
 }
 if(player){orient(player);s.phase='warning';s.left=SECURITY_ALERT_TICKS;s.marked=player.id;return}
 // Short north-south patrol beside the relay.
 if(Math.abs(s.body.z-CENTER.z)>=2)s.direction=-Math.sign(s.body.z-CENTER.z)
 s.body.z+=s.direction*.045
 s.yaw=s.direction>0?0:Math.PI
}
