import { expect, it, vi } from 'vitest'
import { createServer } from 'node:http'
import { io, type Socket } from 'socket.io-client'
import { setupRooms } from '../server/src/rooms'
import type { Admission, Reply, Room, Snapshot } from '../shared/src/protocol'

it('returns a defeated survival room to the lobby and clears the finished operation',async()=>{
 // Drive the real simulation faster, without modifying gameplay state or
 // substituting a fake player. The room still uses an actual WebSocket.
 vi.useFakeTimers({toFake:['setInterval']})
 const server=createServer()
 const origin='http://localhost:5173'
 const rooms=setupRooms(server,[origin],Date.now,{defaultMode:'training',allowLegacy:true})
 let client:Socket|undefined
 try{
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  client=io('http://127.0.0.1:'+(server.address() as {port:number}).port,{
   transports:['websocket'],reconnection:false,extraHeaders:{Origin:origin},
  })
  const s=client
  await new Promise<void>((resolve,reject)=>{s.once('connect',resolve);s.once('connect_error',reject)})
  async function call<T>(name:string,value:unknown):Promise<Reply<T>>{
   return new Promise((resolve,reject)=>s.timeout(1000).emit(name,value,(err:Error|null,reply:Reply<T>)=>err?reject(err):resolve(reply)))
  }
  const joined=await call<Admission>('create',{nickname:'Survivor'})
  expect(joined.ok).toBe(true)
  if(!joined.ok)throw Error(joined.error)
  let latestRoom:Room|undefined
  let latestSnapshot:Snapshot|undefined
  s.on('room',(v:Room)=>{latestRoom=v})
  s.on('snapshot',(v:Snapshot)=>{latestSnapshot=v})
  expect((await call('mode','survival')).ok).toBe(true)
  expect((await call('difficulty','veteran')).ok).toBe(true)
  expect((await call('ready',true)).ok).toBe(true)
  expect((await call('start',null)).ok).toBe(true)
  expect((await call('lobby',null)).ok).toBe(false)
  for(let i=0;i<24&&latestSnapshot?.operation?.phase!=='lost';i++){
   await vi.advanceTimersByTimeAsync(10000)
  }
  expect(latestSnapshot?.operation?.phase).toBe('lost')
  expect((await call('lobby',null)).ok).toBe(true)
  await vi.waitFor(()=>expect(latestRoom).toMatchObject({code:joined.data.room.code,phase:'lobby',players:[{id:joined.data.id,ready:false}]}))
  expect((await call('mode','training')).ok).toBe(true)
  expect((await call('ready',true)).ok).toBe(true)
  expect((await call('start',null)).ok).toBe(true)
  for(let i=0;i<5&&latestSnapshot?.operation;i++)await vi.advanceTimersByTimeAsync(200)
  expect(latestSnapshot?.operation).toBeUndefined()
  expect(latestSnapshot?.wave).toBeUndefined()
  expect(latestSnapshot?.players[0]?.state.z).toBeCloseTo(13)
 }finally{
  client?.disconnect()
  await rooms.close()
  vi.useRealTimers()
 }
},20000)
