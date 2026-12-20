import {it,expect} from 'vitest'
import {createPlayer} from '../shared/src/physics'
import {deathmatchFacility,deathmatchSpawns} from '../shared/src/deathmatch-map'
import {botControls,createBot} from '../shared/src/deathmatch-bot'
import {defaultGear,stepGear} from '../shared/src/combat'
import {SIM_STEP} from '../shared/src/protocol'
import {createRelaySecurity,tickRelaySecurity,relaySecurityView} from '../shared/src/relay-security'

it('advances down the opening lane and damages a visible opponent within four seconds',async()=>{
 const actor=await createPlayer(deathmatchSpawns[1],deathmatchFacility)
 const ai=createBot(0),gear=defaultGear()
 const target={...deathmatchSpawns[0],y:1.28,id:'host',hp:100,reset:0,kind:'player' as const}
 try{
  for(let tick=1;tick<=120;tick++){
   const visible=tick<=30?[]:[{...target,y:.85,crouch:false}]
   const input=botControls(ai,actor.position(),gear,visible,tick,'standard')
   actor.tick(input,SIM_STEP)
   stepGear(gear,input,actor.position(),[target],deathmatchFacility)
  }
  expect(actor.position().z).toBeGreaterThan(-10)
  expect(target.hp).toBeLessThan(100)
 }finally{actor.dispose()}
})

it('patrols while idle and stops to warn a player',()=>{
 const guard=createRelaySecurity(),view=()=>relaySecurityView(guard,'scout')
 const start=view()
 for(let tick=0;tick<30;tick++)tickRelaySecurity(guard,[],'standard')
 const moved=view()
 expect(Math.abs(moved.z-start.z)).toBeGreaterThan(1)
 tickRelaySecurity(guard,[{id:'scout',x:1,z:4,gear:defaultGear()}],'standard')
 expect(view()).toMatchObject({phase:'warning',z:moved.z})
})
