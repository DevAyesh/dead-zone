import {facility,type Box} from './facility'
export const agents = ['pistol','rifle','smg','shotgun','marksman','melee','healing'] as const
export type Item = typeof agents[number]
type Vector = {x:number;y:number;z:number}
enum Action { None, Equip, Fire, Reload, Heal }
export type ActionInput={fire:boolean;reload:boolean;equip?:Item;pitch:number;yaw:number;crouch:boolean}
export type Gear={active:Item;rounds:Record<Item,number>;reserve:Record<Item,number>;cooldown:number;reloadTicks:number;health:number;shield:number;kits:number;action:Action;effect:number}
type Rules={capacity:number;stock:number;cooldown:number;reload:number;power:number;reach:number;pattern:number[]}
export const tuning:Record<Item,Rules>={
 pistol:{capacity:12,stock:48,cooldown:9,reload:33,power:16,reach:28,pattern:[0]},
 rifle:{capacity:24,stock:72,cooldown:4,reload:48,power:12,reach:40,pattern:[0]},
 smg:{capacity:30,stock:90,cooldown:3,reload:38,power:8,reach:17,pattern:[0]},
 shotgun:{capacity:5,stock:20,cooldown:21,reload:52,power:11,reach:14,pattern:[-.08,-.042,0,.042,.08]},
 marksman:{capacity:8,stock:24,cooldown:16,reload:58,power:34,reach:55,pattern:[0]},
 melee:{capacity:0,stock:0,cooldown:18,reload:0,power:30,reach:1.8,pattern:[0]},
 healing:{capacity:0,stock:0,cooldown:25,reload:0,power:0,reach:0,pattern:[]},
}
export const itemLabels:Record<Item,string>={pistol:'PULSE',rifle:'RELAY',smg:'SWITCH',shotgun:'BREACH',marksman:'LENS',melee:'ARC TOOL',healing:'MED PATCH'}
export const defaultGear=():Gear=>({active:'pistol',
 rounds:Object.fromEntries(agents.map(x=>[x,tuning[x].capacity])) as Gear['rounds'],
 reserve:Object.fromEntries(agents.map(x=>[x,tuning[x].stock])) as Gear['reserve'],
 cooldown:0,reloadTicks:0,health:100,shield:25,kits:2,action:Action.None,effect:0})
export type Target={id:string;x:number;y:number;z:number;hp:number;reset:number;kind?:'infected'|'brute'|'warden'|'player';maxHp?:number}
const fixture=[{id:'A',x:0,y:1.62,z:5.5},{id:'B',x:3.2,y:1.56,z:-3.8},{id:'C',x:-3.4,y:1.68,z:-10.2}]
export function makeRange():Target[]{return fixture.map(t=>({...t,hp:80,reset:0}))}
export function advanceRange(targets:Target[]){for(const t of targets)if(t.hp===0&&--t.reset<=0)t.hp=80}
function slab(p:Vector,v:Vector,b:Box) {
 let l=0,h=Infinity
 for(const [key,size] of [['x','w'],['y','h'],['z','d']] as const){
  const n=p[key],d=v[key],c=b[key],r=b[size]/2
  if(Math.abs(d)<1e-7){if(n<c-r||n>c+r)return Infinity;continue}
  const a=(c-r-n)/d,q=(c+r-n)/d;l=Math.max(l,Math.min(a,q));h=Math.min(h,Math.max(a,q))
  if(l>h)return Infinity
 }
 return l
}
export function surfaceDistance(origin:Vector,direction:Vector,geometry:readonly Box[]=facility){
 return geometry.reduce((nearest,box)=>Math.min(nearest,slab(origin,direction,box)),Infinity)
}
/** Uses the same obstacle intersections as virtual hit detection. */
export function hasSight(from:Vector,to:Vector,geometry:readonly Box[]):boolean{
 const delta={x:to.x-from.x,y:to.y-from.y,z:to.z-from.z}
 return !geometry.some(box=>slab(from,delta,box)<1)
}
function lineHit(p:Vector,d:Vector,reach:number,targets:Target[],geometry:readonly Box[]){
 let best=Math.min(reach,surfaceDistance(p,d,geometry)),target:Target|undefined
 for(const t of targets){
  if(t.hp<=0)continue
  const x=t.x-p.x,y=t.y-p.y,z=t.z-p.z,along=x*d.x+y*d.y+z*d.z
  if(along<0||along>=best)continue
  const radius=t.kind==='warden'?.82:t.kind==='brute'?.63:t.kind==='infected'?.54:t.kind==='player'?.55:.435
  if(x*x+y*y+z*z-along*along>radius*radius)continue
  target=t;best=along
 }
 return target
}
export function applyIncoming(g:Gear,damage:number){
 const absorbed=Math.min(g.shield,damage);g.shield-=absorbed;g.health=Math.max(0,g.health-(damage-absorbed))
}
function effect(g:Gear,action:Action){g.effect++;g.action=action}
export function stepGear(g:Gear,i:ActionInput,p:Vector,targets:Target[],geometry:readonly Box[]=facility,onHit?:(target:Target,dmg:number)=>void){
 if(g.cooldown>0)g.cooldown--
 if(g.health<=0){g.reloadTicks=0;return}
 if(g.reloadTicks>0&&--g.reloadTicks===0){
  const room=tuning[g.active].capacity-g.rounds[g.active],amount=Math.min(room,g.reserve[g.active])
  g.rounds[g.active]+=amount;g.reserve[g.active]-=amount
 }
 if(i.equip&&i.equip!==g.active){g.active=i.equip;g.reloadTicks=0;g.cooldown=Math.max(g.cooldown,5);effect(g,Action.Equip)}
 const r=tuning[g.active]
 if(i.reload&&r.reload&&g.reloadTicks===0&&g.rounds[g.active]<r.capacity&&g.reserve[g.active]>0){g.reloadTicks=r.reload;effect(g,Action.Reload);return}
 if(!i.fire||g.cooldown||g.reloadTicks)return
 if(g.active==='healing'){
  if(g.kits>0&&g.health<100){g.kits--;g.health=Math.min(100,g.health+40);g.cooldown=r.cooldown;effect(g,Action.Heal)}
  return
 }
 if(r.capacity&&!g.rounds[g.active])return
 if(r.capacity)g.rounds[g.active]--
 g.cooldown=r.cooldown;effect(g,Action.Fire)
 const eye={...p,y:p.y+(i.crouch?.26:.65)}
 for(const angle of r.pattern){
  const yaw=i.yaw+angle,c=Math.cos(i.pitch)
  const t=lineHit(eye,{x:-Math.sin(yaw)*c,y:Math.sin(i.pitch),z:-Math.cos(yaw)*c},r.reach,targets,geometry)
  if(t&&onHit){onHit(t,r.power);continue}
  if(t){t.hp=Math.max(0,t.hp-r.power);if(!t.hp)t.reset=75}
 }
}
export const isFire=(g:Gear)=>g.action===Action.Fire
export const isReload=(g:Gear)=>g.action===Action.Reload

