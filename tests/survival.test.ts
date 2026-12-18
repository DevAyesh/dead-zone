import {expect,it} from 'vitest'
import {defaultGear} from '../shared/src/combat'
import {createSurvival,route,tickSurvival,walkable} from '../shared/src/survival'
const player=()=>({x:0,z:13,id:'one',gear:defaultGear()})
it('uses a route of walkable cells around the warehouse barrier',()=>{
 const path=route(-12,4,-12,-3)
 expect(path.length).toBeGreaterThan(8)
 expect(path.every(p=>walkable(p.x,p.z))).toBe(true)
 expect(path.some(p=>p.x>-6)).toBe(true)
})
it('spawns a team-scaled wave and publishes the warden after earlier waves',()=>{
 const p=player(),solo=createSurvival(),team=createSurvival()
 solo.next=1;team.next=1
 tickSurvival(solo,[p],'standard')
 tickSurvival(team,[p,{...player(),id:'two'}],'standard')
 expect(solo.enemies.length).toBeLessThan(team.enemies.length)
 for(let i=0;i<4;i++){
  for(const e of solo.enemies)e.hp=0
  tickSurvival(solo,[p],'standard')
  expect(solo.phase).toBe('breather')
  solo.next=1
  tickSurvival(solo,[p],'standard')
 }
 expect(solo.wave).toBe(5);expect(solo.enemies.some(e=>e.kind==='warden')).toBe(true)
 for(const e of solo.enemies)e.hp=0
 tickSurvival(solo,[p],'standard')
 expect(solo.phase).toBe('warden-defeated')
})
it('an infected attack affects server-owned armor before health',()=>{
 const p=player(),s=createSurvival();s.next=1;tickSurvival(s,[p],'standard')
 const e=s.enemies[0]!;e.x=p.x;e.z=p.z+.8;e.clock=28
 tickSurvival(s,[p],'standard')
 expect(p.gear.shield).toBe(17);expect(p.gear.health).toBe(100)
 p.gear.health=0;tickSurvival(s,[p],'standard');expect(s.phase).toBe('failed')
})
