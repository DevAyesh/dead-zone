import { expect,it } from 'vitest'
import { defaultGear } from '../shared/src/combat'
import { createSurvival } from '../shared/src/survival'
import { createOperation, tickOperation, EXTRACTION, SUPPLY } from '../shared/src/operation'
const player=(id:string,x:number,z:number)=>({id,x,z,gear:defaultGear(),interact:false})
it('requires an active nearby teammate to hold interact to revive',()=>{
 const a=player('a',2,6),b=player('b',-8,8);b.gear.health=0;a.interact=true
 const op=createOperation(),survival=createSurvival()
 for(let i=0;i<90;i++)tickOperation(op,survival,[a,b])
 expect(b.gear.health).toBe(0)
 a.x=b.x;a.z=b.z+1
 for(let i=0;i<61;i++)tickOperation(op,survival,[a,b])
 expect(b.gear.health).toBe(40)
})
it('requires two living teammates to assemble at extraction after the Warden',()=>{
 const a=player('a',EXTRACTION.x,EXTRACTION.z),b=player('b',5,7),w=createSurvival()
 const op=createOperation();w.phase='warden-defeated'
 for(let i=0;i<140;i++)tickOperation(op,w,[a,b])
 expect(op.phase).toBe('extracting')
 b.x=EXTRACTION.x+.9;b.z=EXTRACTION.z
 for(let i=0;i<125;i++)tickOperation(op,w,[a,b])
 expect(op.phase).toBe('extracted')
})
it('spends only earned credits at the supply cabinet and does not charge repeatedly for held interact',()=>{
 const a=player('a',SUPPLY.x,SUPPLY.z),op=createOperation(),w=createSurvival()
 w.phase='breather';w.wave=1;w.next=90
 tickOperation(op,w,[a])
 a.interact=true
 tickOperation(op,w,[a])
 expect(op.players.a?.credits).toBe(25)
 expect(a.gear.shield).toBe(50)
 for(let i=0;i<4;i++)tickOperation(op,w,[a])
 expect(op.players.a?.credits).toBe(25)
})

