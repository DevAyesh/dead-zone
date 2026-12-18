import { expect,it } from 'vitest'
import { defaultGear,makeRange,stepGear,applyIncoming } from '../shared/src/combat'
const origin={x:0,y:.85,z:13}
const trigger={fire:true,reload:false,crouch:false,pitch:0,yaw:0}
it('consumes one round per allowed shot and updates an unblocked target',()=>{
 const g=defaultGear(),targets=makeRange()
 stepGear(g,trigger,origin,targets)
 expect(g.rounds.pistol).toBe(11)
 expect(targets[0]?.hp).toBeLessThan(80)
 stepGear(g,trigger,origin,targets)
 expect(g.rounds.pistol).toBe(11)
})
it('replenishes the magazine from reserve after the reload timer',()=>{
 const g=defaultGear(),targets=makeRange()
 stepGear(g,trigger,origin,targets)
 stepGear(g,{...trigger,fire:false,reload:true},origin,targets)
 expect(g.rounds.pistol).toBe(11)
 for(let i=0;i<40;i++)stepGear(g,{...trigger,fire:false},origin,targets)
 expect(g.rounds.pistol).toBe(12)
 expect(g.reserve.pistol).toBe(47)
})
it('absorbs simulated damage with armor and disables combat at zero health',()=>{
 const g=defaultGear(),targets=makeRange()
 applyIncoming(g,40);expect(g.shield).toBe(0);expect(g.health).toBe(85)
 applyIncoming(g,100);stepGear(g,trigger,origin,targets)
 expect(g.rounds.pistol).toBe(12);expect(targets[0]?.hp).toBe(80)
})
it('uses a med patch only when health is below full',()=>{
 const g=defaultGear(),targets=makeRange()
 stepGear(g,{...trigger,equip:'healing'},origin,targets)
 for(let i=0;i<5;i++)stepGear(g,trigger,origin,targets)
 expect(g.kits).toBe(2)
 applyIncoming(g,65);stepGear(g,trigger,origin,targets)
 expect(g.health).toBe(100);expect(g.kits).toBe(1)
})
