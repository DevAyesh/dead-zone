import { afterEach, expect, it } from 'vitest'
import { createServer } from 'node:http'
import { io,type Socket } from 'socket.io-client'
import { setupRooms } from '../server/src/rooms'
import { idle,type Admission,type Reply,type Room,type Snapshot } from '../shared/src/protocol'
let close: (()=>Promise<unknown>)|undefined
const sockets:Socket[]=[]
afterEach(async()=>{
 for(const s of sockets.splice(0))s.disconnect()
 await close?.()
 close=undefined
})
async function harness(clock=Date.now){
 const h=createServer()
 const origin='http://localhost:5173'
 const rooms=setupRooms(h,[origin],clock,{defaultMode:'training',allowLegacy:true});close=()=>rooms.close()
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
 const before=await observe(a,'snapshot',v=>v)
 const snapshot=observe(a,'snapshot',v=>v.frame>before.frame?v:undefined)
 a.emit('input',{...idle(1),epoch:before.you.inputEpoch,credits:999})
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
 const pre=await observe(host,'snapshot',v=>v)
 const state=Promise.all([handle(host),handle(guest)])
 host.emit('input',{...idle(1),epoch:pre.you.inputEpoch,fire:true})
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

type Equipped = Snapshot & {you?: {id:string; gear: import('../shared/src/combat').Gear;credits:number}}
function observe<T>(s:Socket,event:string,pick:(v:Equipped)=>T|undefined,ms=2500):Promise<T>{
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{s.off(event,listener);reject(new Error('Timed out waiting for '+event))},ms)
  function listener(v:Equipped){const result=pick(v);if(result!==undefined){clearTimeout(timer);s.off(event,listener);resolve(result)}}
  s.on(event,listener)
 })
}
async function startPlayers(n:number){
 const connect=await harness(),host=await connect(),members=[host]
 const first=value(await call<Admission>(host,'create',{nickname:'Host'})), adm=[first]
 for(let j=1;j<n;j++){const s=await connect();members.push(s);adm.push(value(await call<Admission>(s,'join',{code:first.room.code,nickname:'Guest '+j})))}
 for(const s of members)value(await call(s,'ready',true))
 const firstFrames=Promise.all(members.map(s=>observe(s,'snapshot',v=>v)))
 value(await call(host,'start',null))
 return {members,adm,first:await firstFrames,connect}
}
it.each([2,4])('delivers private authoritative equipment on every received snapshot to %i WebSocket peers',async n=>{
 const {members,adm,first}=await startPlayers(n)
 expect(first.map(v=>v.you?.id)).toEqual(adm.map(a=>a.id))
 for(const v of first){
  expect(v.you?.gear).toMatchObject({active:'pistol',rounds:{pistol:12},reserve:{pistol:48},reloadTicks:0,health:100,shield:25,kits:2})
  expect(v.players.every(p=>!('gear' in p)&&!('credits' in p))).toBe(true)
  expect(Object.keys(v).filter(k=>k==='you')).toHaveLength(1)
 }
 const [host,...rest]=members
 const fired=observe(host,'snapshot',s=>s.you&&s.you.gear.rounds.pistol<12?s.you.gear:undefined)
 host.emit('input',{...idle(1),epoch:first[0].you.inputEpoch,fire:true})
 const shot=await fired
 expect(shot.rounds.pistol).toBe(11)
 for(const s of rest){const other=await observe(s,'snapshot',p=>p.you?.gear);expect(other.rounds.pistol).toBe(12)}
})
it('restores equipment and ammunition after reconnect without copying another seat',async()=>{
 const {members,adm,connect,first}=await startPlayers(2)
 const [host,guest]=members
 const fired=observe(host,'snapshot',s=>s.you&&s.you.gear.rounds.pistol===11?s:undefined)
 host.emit('input',{...idle(1),epoch:first[0].you.inputEpoch,fire:true})
 await fired
 const disconnected=new Promise<void>(resolve=>guest.on('room',v=>{if(v.players.some((p:{id:string;connected:boolean})=>p.id===adm[0].id&&!p.connected))resolve()}))
 host.disconnect();await disconnected
 const retry=await connect()
 const state=observe(retry,'snapshot',s=>s.you?.gear)
 value(await call<Admission>(retry,'resume',{code:adm[0].room.code,token:adm[0].token}))
 expect((await state).rounds.pistol).toBe(11)
})

it('keeps an equipment switch delivered immediately before an ordinary movement input',async()=>{
 const {members,first}=await startPlayers(2)
 const host=members[0]
 const epoch=first[0].you.inputEpoch
 const switched=observe(host,'snapshot',v=>v.you?.gear.active==='marksman'?v.you:undefined)
 host.emit('input',{...idle(1),epoch,actions:[{id:1,kind:'equip',item:'marksman'}]})
 host.emit('input',{...idle(2),epoch})
 expect((await switched).gear.active).toBe('marksman')
})
it('handles a retried reload with intervening ordinary inputs and rejects a stale match epoch',async()=>{
 const {members,first}=await startPlayers(2)
 const [host,guest]=members
 const epoch=first[0].you.inputEpoch
 const fired=observe(host,'snapshot',v=>v.you.gear.rounds.pistol===11?v:undefined)
 host.emit('input',{...idle(1),epoch,fire:true})
 await fired
 const reloaded=observe(host,'snapshot',v=>v.you.gear.rounds.pistol===12&&v.you.gear.reserve.pistol===47?v:undefined,4500)
 host.emit('input',{...idle(2),epoch,actions:[{id:1,kind:'reload'}]})
 host.emit('input',{...idle(3),epoch})
 host.emit('input',{...idle(4),epoch,actions:[{id:1,kind:'reload'}]})
 const after=await reloaded
 expect(after.you.actionAck).toBe(1)
 value(await call(host,'lobby',null))
 value(await call(host,'ready',true));value(await call(guest,'ready',true))
 const restarted=observe(host,'snapshot',v=>v.you.inputEpoch!==epoch?v:undefined)
 value(await call(host,'start',null))
 const next=await restarted
 const validated=observe(host,'snapshot',v=>v.players.find(p=>p.id===v.you.id)?.seq===1?v:undefined)
 host.emit('input',{...idle(9000),epoch,actions:[{id:1,kind:'equip',item:'healing'}]})
 host.emit('input',{...idle(1),epoch:next.you.inputEpoch,actions:[{id:1,kind:'equip',item:'rifle'}]})
 const received=await validated
 expect(received.you.gear.active).toBe('rifle')
 expect(received.you.gear.reserve.pistol).toBe(48)
},12000)

it('migrates the host on disconnect, rejects duplicate live connections, and restores the original seat',async()=>{
 const {members,adm,connect}=await startPlayers(2)
 const [host,guest]=members
 const duplicate=await connect()
 const args={code:adm[0].room.code,token:adm[0].token}
 const rejected=await call<Admission>(duplicate,'resume',args)
 expect(rejected).toMatchObject({ok:false,error:'This seat is already connected.'})
 const migration=new Promise<Room>(resolve=>guest.once('room',resolve))
 host.disconnect()
 expect((await migration).host).toBe(adm[1].id)
 const restored=value(await call<Admission>(duplicate,'resume',args))
 expect(restored.id).toBe(adm[0].id)
 expect(restored.room.host).toBe(adm[1].id)
 expect((await call(duplicate,'lobby',null)).ok).toBe(false)
 expect((await call(guest,'lobby',null)).ok).toBe(true)
},12000)
it('expires a disconnected seat after 60 seconds and removes it from the public roster',async()=>{
 let now=Date.now()
 const connect=await harness(()=>now),host=await connect(),guest=await connect()
 const h=value(await call<Admission>(host,'create',{nickname:'Host'}))
 const a=value(await call<Admission>(guest,'join',{code:h.room.code,nickname:'Guest'}))
 const offline=new Promise<Room>(resolve=>host.once('room',resolve))
 guest.disconnect()
 expect((await offline).players.find(p=>p.id===a.id)?.connected).toBe(false)
 const removed=new Promise<Room>(resolve=>host.once('room',resolve))
 now+=60001
 expect((await removed).players).toHaveLength(1)
 const retry=await connect()
 expect((await call(retry,'resume',{code:h.room.code,token:a.token})).ok).toBe(false)
},10000)
