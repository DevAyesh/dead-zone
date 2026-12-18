import { afterEach, expect, it } from 'vitest'
import { createServer } from 'node:http'
import { io,type Socket } from 'socket.io-client'
import { setupRooms } from '../server/src/rooms'
import { idle,type Admission,type Reply,type Snapshot } from '../shared/src/protocol'
let close: (()=>Promise<unknown>)|undefined
const sockets:Socket[]=[]
afterEach(async()=>{
 for(const s of sockets.splice(0))s.disconnect()
 await close?.()
 close=undefined
})
async function harness(){
 const h=createServer()
 const origin='http://localhost:5173'
 const rooms=setupRooms(h,[origin]);close=()=>rooms.close()
 await new Promise<void>(resolve=>h.listen(0,'127.0.0.1',resolve))
 const port=(h.address() as {port:number}).port
 return async (allowed=true)=>{
  const s=io('http://127.0.0.1:'+port,{transports:['websocket'],reconnection:false,forceNew:true,extraHeaders:{Origin:allowed?origin:'https://other.invalid'}})
  sockets.push(s)
  await new Promise<void>((resolve,reject)=>{s.once('connect',resolve);s.once('connect_error',reject)})
  return s
 }
}
function call<T>(s:Socket,event:string,body:unknown):Promise<Reply<T>>{
 return new Promise((resolve,reject)=>s.timeout(2000).emit(event,body,(err:Error|null,data:Reply<T>)=>err?reject(err):resolve(data)))
}
function value<T>(r:Reply<T>):T{if(!r.ok)throw Error(r.error);return r.data}
it('enforces capacity, starting authority, valid origins and ready state',async()=>{
 const connect=await harness(),a=await connect(), b=await connect()
 const r=value(await call<Admission>(a,'create',{nickname:'Host'})).room
 expect(r.code).toMatch(/^[A-F0-9]{10}$/)
 expect((await call(b,'join',{code:r.code,nickname:''})).ok).toBe(false)
 const bRoom=value(await call<Admission>(b,'join',{code:r.code,nickname:'Two'})).room
 const c=await connect(),d=await connect(),e=await connect()
 value(await call(c,'join',{code:r.code,nickname:'Three'}))
 expect(value(await call<Admission>(d,'join',{code:r.code,nickname:'Four'})).room.players).toHaveLength(4)
 expect((await call(e,'join',{code:r.code,nickname:'Five'})).ok).toBe(false)
 expect((await call(b,'start',null)).ok).toBe(false)
 expect((await call(a,'start',null)).ok).toBe(false)
 expect(bRoom.host).toBe(r.host)
 await expect(connect(false)).rejects.toThrow()
})
it('does not share membership across rooms and rejects non-input state fields',async()=>{
 const connect=await harness(),a=await connect(),b=await connect()
 const aa=value(await call<Admission>(a,'create',{nickname:'One'}))
 const bb=value(await call<Admission>(b,'create',{nickname:'Two'}))
 expect(bb.room.players.map(x=>x.nickname)).toEqual(['Two'])
 expect(aa.room.code).not.toBe(bb.room.code)
 expect((await call(b,'resume',{code:aa.room.code,token:bb.token})).ok).toBe(false)
 value(await call(a,'ready',true));value(await call(a,'start',null))
 const snapshot=new Promise<Snapshot>(resolve=>a.once('snapshot',resolve))
 a.emit('input',{...idle(1),credits:999})
 const state=await snapshot
 expect(state.players).toHaveLength(1)
 expect(state.players[0]?.seq).toBe(0)
})
it('authoritatively applies one shot and synchronizes a target to two clients',async()=>{
 const connect=await harness(),host=await connect(),guest=await connect()
 const a=value(await call<Admission>(host,'create',{nickname:'Host'}))
 value(await call(guest,'join',{nickname:'Guest',code:a.room.code}))
 value(await call(host,'ready',true));value(await call(guest,'ready',true));value(await call(host,'start',null))
 const handle=(s:Socket)=>new Promise<number>(resolve=>{
  const inspect=(snap:Snapshot)=>{const hp=snap.targets[0]?.hp
   if(typeof hp==='number'&&hp<80){s.off('snapshot',inspect);resolve(hp)}
  }
  s.on('snapshot',inspect)
 })
 const state=Promise.all([handle(host),handle(guest)])
 host.emit('input',{...idle(1),fire:true})
 expect(await state).toEqual([64,64])
})
it('advances the same server survival wave for both connected clients',async()=>{
 const connect=await harness(),host=await connect(),guest=await connect()
 const a=value(await call<Admission>(host,'create',{nickname:'Host'}))
 value(await call(guest,'join',{nickname:'Guest',code:a.room.code}))
 expect((await call(guest,'mode','survival')).ok).toBe(false)
 value(await call(host,'mode','survival'))
 value(await call(host,'ready',true));value(await call(guest,'ready',true))
 const firstWave=(s:Socket)=>new Promise<string[]>(resolve=>{
  const handle=(snap:Snapshot)=>{if(snap.wave?.wave===1){s.off('snapshot',handle);resolve(snap.targets.map(t=>t.id))}}
  s.on('snapshot',handle)
 })
 const states=Promise.all([firstWave(host),firstWave(guest)])
 value(await call(host,'start',null))
 const [aIds,bIds]=await states
 expect(aIds?.length).toBeGreaterThan(1);expect(aIds).toEqual(bIds)
},12000)
it('allows the room host to reset training and the same seats to ready again',async()=>{
 const connect=await harness(),host=await connect(),guest=await connect()
 const ad=value(await call<Admission>(host,'create',{nickname:'Host'}))
 value(await call(guest,'join',{nickname:'Guest',code:ad.room.code}))
 value(await call(host,'ready',true));value(await call(guest,'ready',true));value(await call(host,'start',null))
 expect((await call(guest,'lobby',null)).ok).toBe(false)
 const lobby=new Promise<{players:Array<{ready:boolean}>}>(resolve=>guest.once('room',resolve))
 value(await call(host,'lobby',null))
 expect((await lobby).players.map(p=>p.ready)).toEqual([false,false])
 value(await call(host,'ready',true));value(await call(guest,'ready',true))
 expect((await call(host,'start',null)).ok).toBe(true)
})
