import { expect,it } from 'vitest'
import { createActionBuffer } from '../shared/src/action-buffer'
import { MAX_PENDING_ACTIONS,type PlayerAction } from '../shared/src/protocol'
const reload=(id:number):PlayerAction=>({id,kind:'reload'})
it('waits for missing actions, ignores duplicates and processes ordered retries once',()=>{
 const q=createActionBuffer()
 const swap:PlayerAction={id:1,kind:'equip',item:'shotgun'}
 q.accept([reload(2)])
 expect(q.take()).toBeUndefined()
 q.accept([swap,reload(2)])
 q.accept([swap,reload(2),{id:3,kind:'interact'}])
 expect(q.ack).toBe(0)
 expect(q.take()).toEqual(swap)
 expect(q.take()).toEqual(reload(2))
 q.accept([reload(2)])
 expect(q.take()).toEqual({id:3,kind:'interact'})
 expect(q.take()).toBeUndefined()
 expect(q.ack).toBe(3)
})
it('caps queued work and accepts overflow only when a subsequent retry fits',()=>{
 const q=createActionBuffer()
 const input=Array.from({length:MAX_PENDING_ACTIONS+2},(_,i)=>reload(i+1))
 q.accept(input);expect(q.take()).toEqual(reload(1))
 q.accept(input);const result=Array.from({length:MAX_PENDING_ACTIONS},()=>q.take()?.id)
 expect(result).toEqual(Array.from({length:MAX_PENDING_ACTIONS},(_,i)=>i+2))
 expect(q.take()).toBeUndefined()
 q.accept(input);expect(q.take()).toEqual(reload(MAX_PENDING_ACTIONS+2))
})
