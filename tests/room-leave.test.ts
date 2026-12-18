import { expect, it, vi } from 'vitest'
import { createServer } from 'node:http'
import { io, type Socket } from 'socket.io-client'
import { setupRooms } from '../server/src/rooms'
import type { Admission, Reply, Room } from '../shared/src/protocol'

it('removes the departing seat, revokes its resume token and lets the remaining host restart',async()=>{
 const server=createServer()
 const origin='http://localhost:5173'
 const rooms=setupRooms(server,[origin],Date.now,{defaultMode:'training',allowLegacy:true}), sockets:Socket[]=[]
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
 const port=(server.address() as {port:number}).port
 async function connect(){
  const s=io('http://127.0.0.1:'+port,{transports:['websocket'],reconnection:false,forceNew:true,extraHeaders:{Origin:origin}})
  sockets.push(s)
  await new Promise<void>((resolve,reject)=>{s.once('connect',resolve);s.once('connect_error',reject)})
  return s
 }
 async function send<T>(s:Socket,event:string,payload:unknown):Promise<Reply<T>> {
  return new Promise((resolve,reject)=>s.timeout(1000).emit(event,payload,(err:Error|null,reply:Reply<T>)=>err?reject(err):resolve(reply)))
 }
 async function done<T>(s:Socket,event:string,payload:unknown):Promise<T> {
  const ret=await send<T>(s,event,payload)
  if(!ret.ok)throw Error(ret.error)
  return ret.data
 }
 try{
  const host=await connect(),guest=await connect()
  const {room,token}=await done<Admission>(host,'create',{nickname:'Host'})
  const entrant=await done<Admission>(guest,'join',{code:room.code,nickname:'Guest'})
  await done(host,'ready',true);await done(guest,'ready',true);await done(host,'start',null)
  let latest:Room|undefined
  guest.on('room',(next:Room)=>{latest=next})
  await done(host,'leave',null)
  await vi.waitFor(()=>expect(latest).toMatchObject({host:entrant.id,players:[{id:entrant.id}]}))
  expect((await send(host,'resume',{code:room.code,token})).ok).toBe(false)
  await done(guest,'lobby',null)
  const returned=await done<Admission>(host,'join',{code:room.code,nickname:'Returned'})
  expect(returned.token).not.toBe(token)
  expect(returned.room.host).toBe(entrant.id)
  await done(guest,'leave',null);await done(host,'leave',null)
  expect((await send(host,'join',{code:room.code,nickname:'Nobody'})).ok).toBe(false)
 }finally{
  for(const s of sockets)s.disconnect()
  await rooms.close()
 }
})
