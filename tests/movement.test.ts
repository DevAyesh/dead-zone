import { describe, it, expect } from 'vitest'
import { movementVector, type MovementInput } from '../shared/src/facility'
import { createPlayer } from '../shared/src/physics'
const idle: MovementInput={strafe:0,forward:0,sprint:false,crouch:false,jump:false,yaw:0}
const ticks=(p:Awaited<ReturnType<typeof createPlayer>>,n:number,i:MovementInput=idle)=>{for(let j=0;j<n;j++)p.tick(i,1/60)}
describe('player movement',()=>{
 it('normalizes diagonal speed and applies movement presets',()=>{
  const m=movementVector({...idle,strafe:1,forward:1});expect(Math.hypot(m.x,m.z)).toBeCloseTo(4.2)
  expect(movementVector({...idle,forward:1,sprint:true}).z).toBeCloseTo(-6.6)
  expect(movementVector({...idle,forward:1,sprint:true,crouch:true}).z).toBeCloseTo(-2.1)
 })
 it('moves forward relative to yaw',()=>expect(movementVector({...idle,forward:1,yaw:Math.PI/2}).x).toBeCloseTo(-4.2))
 it('lands, jumps once per key press, and settles',async()=>{
  const p=await createPlayer();try{ticks(p,90);expect(p.grounded()).toBe(true);const baseline=p.position().y
   ticks(p,14,{...idle,jump:true});expect(p.position().y).toBeGreaterThan(baseline+.4)
   ticks(p,120,{...idle,jump:true});expect(p.grounded()).toBe(true);expect(p.position().y).toBeCloseTo(baseline,2)
  }finally{p.dispose()}
 })
 it('does not pass through the outer wall',async()=>{
  const p=await createPlayer();try{ticks(p,480,{...idle,forward:-1,sprint:true});expect(p.position().z).toBeGreaterThan(18.9);expect(p.position().z).toBeLessThan(19.6)}finally{p.dispose()}
 })
})
