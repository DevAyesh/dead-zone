import { describe, expect, it } from 'vitest'
import {botControls,createBot} from '../shared/src/deathmatch-bot'
import {defaultGear,stepGear} from '../shared/src/combat'
import {deathmatchFacility} from '../shared/src/deathmatch-map'
import {createPlayer} from '../shared/src/physics'
import {botsForSeats,SIM_STEP} from '../shared/src/protocol'

const rival=(x:number,z:number)=>({id:'opponent',x,y:1,z,crouch:false})
const origin={x:0,y:1,z:12}
describe('Deathmatch bots',()=>{
 it('reserve human seats and remain off by default',()=>{
  expect([1,2,3,4].map(h=>botsForSeats(3,h))).toEqual([3,2,1,0])
  expect(botsForSeats(0,1)).toBe(0)
 })
 it('uses a human-readable reaction delay and reacquires instead of tracking through walls',()=>{
  for(const [difficulty,expected] of [['recruit',19],['standard',12],['veteran',8]] as const){
   const ai=createBot(0),gear=defaultGear();gear.active='rifle'
   const seen=Array.from({length:expected},(_,i)=>botControls(ai,origin,gear,[rival(0,1)],i+1,difficulty))
   expect(seen.slice(0,-1).every(i=>!i.fire)).toBe(true)
   expect(seen.at(-1)?.fire).toBe(true)
   // Target moves behind a warehouse bay wall and behind the bot.
   expect(botControls(ai,origin,gear,[rival(16,8)],expected+1,difficulty).fire).toBe(false)
   expect(ai.lastSeen).toEqual({x:0,z:1})
   expect(botControls(ai,origin,gear,[rival(0,1)],expected+2,difficulty).fire).toBe(false)
  }
 })
 it('waits for line of sight even when a target is facing the bot within range',()=>{
  const ai=createBot(0),gear=defaultGear();gear.active='rifle'
  const at={x:20,y:1,z:17},blocked=rival(19,8)
  for(let t=1;t<=18;t++){
   ai.yaw=Math.atan2(at.x-blocked.x,at.z-blocked.z)
   expect(botControls(ai,at,gear,[blocked],t,'veteran').fire).toBe(false)
   expect(ai.target).toBe('')
  }
 })
 it('reloads through the standard gear rules rather than refilling instantly',()=>{
  const ai=createBot(0),gear=defaultGear();gear.active='rifle';gear.rounds.rifle=0
  const input=botControls(ai,origin,gear,[],99,'standard')
  expect(input.reload).toBe(true)
  stepGear(gear,input,origin,[],deathmatchFacility)
  expect(gear.rounds.rifle).toBe(0)
  expect(gear.reloadTicks).toBeGreaterThan(0)
  for(let i=0;i<48;i++)stepGear(gear,{...input,reload:false},origin,[],deathmatchFacility)
  expect(gear.rounds.rifle).toBe(24)
  expect(gear.reserve.rifle).toBe(48)
 })
 it('uses Rapier movement to find a way around cover to a previously seen point',async()=>{
  for(const [from,goal] of [[{x:11,y:1,z:-24},{x:11,z:-12}],[{x:-9,y:1,z:13},{x:-16,z:23}],[{x:-15,y:1,z:-17},{x:-15,z:-7}]] as const){
   const actor=await createPlayer(from,deathmatchFacility), ai=createBot(0), gear=defaultGear()
   ai.lastSeen=goal;ai.memoryUntil=600
   try{
    let nearest=Infinity
    for(let t=1;t<=560;t++){
     actor.tick(botControls(ai,actor.position(),gear,[],t,'standard'),SIM_STEP)
     const at=actor.position();nearest=Math.min(nearest,Math.hypot(at.x-goal.x,at.z-goal.z))
     if(nearest<1)break
    }
    expect(nearest,JSON.stringify({from,goal,at:actor.position()})).toBeLessThan(1)
   }finally{actor.dispose()}
  }
 })
})
