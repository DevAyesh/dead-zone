import { expect, it } from 'vitest'
import { defaultGear } from '../shared/src/combat'
import { facility, landmarks } from '../shared/src/facility'
import { EXTRACTION } from '../shared/src/operation'
import type { Difficulty } from '../shared/src/protocol'
import { createSurvival, tickSurvival, type Creature, type PlayerTarget, type SurvivalState } from '../shared/src/survival'

type Point = { x: number; z: number }
type Kind = Creature['kind']
const dt = 1 / 30
const target = (x: number, z: number): PlayerTarget => ({id:'target',x,z,gear:defaultGear()})
const creature = (id: string, {x,z}: Point, kind: Kind = 'infected'): Creature =>
 ({id,x,y:1.08,z,hp:100,maxHp:100,kind,clock:0,reset:0,route:[]})
const wave = (enemies: Creature[], number = 1): SurvivalState =>
 ({phase:'wave',wave:number,next:0,enemies})
const gap = (a: Point, b: Point) => Math.hypot(a.x-b.x,a.z-b.z)

it('reaches the target at extraction instead of stalling on the east warehouse wall', () => {
 const p = target(EXTRACTION.x, EXTRACTION.z)
 const e = creature('east-wall', {x:0,z:-17})
 const state = wave([e])
 for (let tick = 0; tick < 40/dt && p.gear.shield === 25; tick++) {
  tickSurvival(state, [p], 'standard')
 }
 expect(gap(e,p)).toBeLessThanOrEqual(1.23)
 expect(p.gear.shield).toBeLessThan(25)
})

const spawns = [
 {x:-14,z:-16}, {x:0,z:-17}, {x:14,z:-16}, {x:-15,z:-1}, {x:15,z:-1},
 {x:15,z:15}, {x:-15,z:15}, {x:-3,z:-13}, {x:4,z:-9},
]
const destinations = [
 {name:'west warehouse',x:-12,z:4}, {name:'supply cabinet',x:landmarks.supply.x-.9,z:landmarks.supply.z},
 {name:'relay',x:.65,z:1}, {name:'extraction',...EXTRACTION},
 {name:'narrow access',x:landmarks.portal.x+2.3,z:landmarks.portal.z+.85},
 {name:'east loading yard',x:13,z:-6},
]
const kinds: Kind[] = ['infected','brute','warden']
const difficulties: Difficulty[] = ['recruit','standard','veteran']
const blocked = facility.filter(b=>b.y+b.h/2>.25&&b.y-b.h/2<2)

// Independently sample the swept segment through the actual map geometry. Check
// clearance and speed, not just arrival, so walking through a wall or teleporting fails.
function invalidMove(from: Point, to: Point) {
 if (gap(from,to)>.125) return 'step exceeded maximum speed'
 for (let i=0; i<=4; i++) {
  const x=from.x+(to.x-from.x)*i/4,z=from.z+(to.z-from.z)*i/4
  if (blocked.some(b=>Math.abs(x-b.x)<b.w/2+.38&&Math.abs(z-b.z)<b.d/2+.38)) {
   return 'step entered obstacle clearance'
  }
 }
}

it('navigates every spawn to six map areas with all creature types and difficulties', () => {
 const initial=createSurvival()
 initial.next=1
 tickSurvival(initial,Array.from({length:4},(_,i)=>({...target(0,13),id:String(i)})),'standard')
 const gateKey=(p:Point)=>p.x+','+p.z
 expect(new Set(initial.enemies.map(gateKey))).toEqual(new Set(spawns.map(gateKey)))

 const failures: string[] = []
 let arrived = 0, stuck = 0, elapsed = 0, count = 0
 spawns.forEach((spawn,i)=>destinations.forEach((destination,j)=>kinds.forEach((kind,k)=>{
  count++
  const difficulty=difficulties[(i+j+k)%difficulties.length]
  const label=`${spawn.x},${spawn.z} → ${destination.name} (${kind}/${difficulty})`
  const e=creature(label,spawn,kind),p=target(destination.x,destination.z)
  const state=wave([e],kind==='warden'?5:kind==='brute'?3:1)
  let stationary=0
  for (let tick=1; tick<=40/dt; tick++) {
   const from={x:e.x,z:e.z}
   tickSurvival(state,[p],difficulty)
   const error=invalidMove(from,e)
   if (error) {failures.push(`${label}: ${error}`);return}
   if (p.gear.shield<25) {arrived++;elapsed+=tick*dt;return}
   stationary=gap(from,e)<1e-6?stationary+1:0
  }
  if (stationary>=150) stuck++
  failures.push(`${label}: not reached at (${e.x.toFixed(2)},${e.z.toFixed(2)})`)
 })))
 console.info(`Navigation matrix: ${count} cases, ${arrived} successful, ${failures.length} failed, ${stuck} stuck, average ${(elapsed/Math.max(1,arrived)).toFixed(2)} s to first contact damage`)
 expect(count).toBe(162)
 expect(failures).toEqual([])
})

it('recovers when a moving player becomes reachable again, with concurrent enemies', () => {
 const p=target(-12,-3)
 const enemies=[creature('infected',spawns[0]),creature('brute',spawns[3],'brute'),creature('warden',spawns[6],'warden')]
 const state=wave(enemies,5)
 const contacted=new Set<string>()
 const stationaryTarget={x:0,z:3.4}
 for (let tick=1;tick<=40/dt&&contacted.size<enemies.length;tick++) {
  // A target temporarily off the enemy walkable region, e.g. geometry overlap
  // during simulation recovery. Enemies must not cut through the wall to reach it.
  if (tick===30) {p.x=-18;p.z=0}
  if (tick===120) {p.x=-3;p.z=4}
  if (tick>=150) {p.x+=Math.max(-.05,Math.min(.05,stationaryTarget.x-p.x));p.z+=Math.max(-.05,Math.min(.05,stationaryTarget.z-p.z))}
  const before=enemies.map(e=>({x:e.x,z:e.z}))
  tickSurvival(state,[p],'standard')
  enemies.forEach((e,i)=>{
   const error=invalidMove(before[i],e)
   if(error) throw new Error(`${e.id}: ${error}`)
   if(tick>=150&&gap(e,p)<=1.23) contacted.add(e.id)
  })
  p.gear.health=100
 }
 expect([...contacted].sort()).toEqual(['brute','infected','warden'])
})

it('keeps arrival stable at a player position slightly inside the creature clearance', () => {
 const p=target(7.4,-11)
 const e=creature('wall-edge', {x:-3,z:-10})
 const state=wave([e])
 for (let tick=0; tick<40/dt && p.gear.shield===25;tick++) {
  const from={x:e.x,z:e.z}
  tickSurvival(state,[p],'standard')
  const error=invalidMove(from,e)
  if(error) throw new Error(error)
 }
 expect(p.gear.shield).toBeLessThan(25)
})

it('does not attack through a thin warehouse wall even at short range', () => {
 const p=target(8.59,-11)
 const e=creature('wall-sight', {x:7.365,z:-11})
 const state=wave([e])
 e.clock=28
 tickSurvival(state,[p],'standard')
 expect(p.gear.shield).toBe(25)
})
