import { describe, expect, it } from 'vitest'
import { defaultGear } from '../shared/src/combat'
import { createRelaySecurity, relaySecurityView, SECURITY_ALERT_TICKS, tickRelaySecurity } from '../shared/src/relay-security'

const scoutId='scout'
const target=(id='scout',x=1.5,z=5)=>({id,x,z,gear:defaultGear()})

describe('Foundry relay security encounter',()=>{
 it('gives a readable warning before a single authoritative release and recovery',()=>{
  const npc=createRelaySecurity(),first=target(),second=target('other',3,6)
  tickRelaySecurity(npc,[first,second],'standard')
  expect(relaySecurityView(npc,scoutId)).toMatchObject({phase:'warning',warning:SECURITY_ALERT_TICKS,focused:true})
  expect(relaySecurityView(npc,second.id).focused).toBe(false)
  for(let i=0;i<SECURITY_ALERT_TICKS-1;i++)tickRelaySecurity(npc,[first,second],'standard')
  expect(first.gear.shield).toBe(25);expect(relaySecurityView(npc,scoutId).shot).toBeUndefined()
  tickRelaySecurity(npc,[first,second],'standard')
  expect(relaySecurityView(npc,scoutId)).toMatchObject({phase:'recover',shot:{id:1}})
  expect(first.gear.shield).toBe(17);expect(second.gear.shield).toBe(25)
  for(let i=0;i<30;i++)tickRelaySecurity(npc,[first,second],'standard')
  expect(first.gear.shield).toBe(17);expect(relaySecurityView(npc,scoutId).shot).toBeUndefined()
 })
 it('cancels a warning when the marked seat leaves or the guard is disabled',()=>{
  for(const stop of ['leave','disable','out-of-range','behind cover']){
   const npc=createRelaySecurity(),scout=target()
   tickRelaySecurity(npc,[scout],'standard')
   const party=stop==='leave'?[]:[scout]
   if(stop==='disable')npc.body.hp=0
   if(stop==='out-of-range')scout.z=15
   if(stop==='behind cover'){scout.x=7.8;scout.z=2.85}
   for(let i=0;i<SECURITY_ALERT_TICKS+3;i++)tickRelaySecurity(npc,party,'standard')
   expect(scout.gear.shield,stop).toBe(25);expect(relaySecurityView(npc,scoutId).shot,stop).toBeUndefined()
  }
 })
})
