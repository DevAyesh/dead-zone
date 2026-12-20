import { createServer } from 'node:http'
import { io,type Socket } from 'socket.io-client'
import { expect,it } from 'vitest'
import { setupRooms } from '../server/src/rooms'
import { idle,type Admission,type Reply,type Snapshot } from '../shared/src/protocol'

it('real sockets play deathmatch, share scores, and respawn by server rules',async()=>{
 const http=createServer(),origin='http://localhost:5173'
 const roomserver=setupRooms(http,[origin],Date.now,{defaultMode:'deathmatch',allowLegacy:false})
 const sockets:Socket[]=[]
 try{
  await new Promise<void>(resolve=>http.listen(0,'127.0.0.1',resolve))
  const addr=http.address()
  if(!addr||typeof addr==='string')throw Error('Test server did not bind')
  async function connect(){
   const s=io('http://127.0.0.1:'+((addr as {port:number}).port),{transports:['websocket'],reconnection:false,forceNew:true,extraHeaders:{Origin:origin}})
   sockets.push(s);await new Promise<void>((r,j)=>{s.once('connect',r);s.once('connect_error',j)});return s
  }
  const host=await connect(),guest=await connect()
  async function ack<T>(s:Socket,event:string,value:unknown){
   return await new Promise<Reply<T>>((r,j)=>s.timeout(1500).emit(event,value,(err:Error|null,reply:Reply<T>)=>err?j(err):r(reply)))
  }
  const first=await ack<Admission>(host,'create',{nickname:'Alpha',practice:true})
  if(!first.ok)throw Error(first.error)
  expect(first.data.room.mode).toBe('deathmatch')
  const joined=await ack<Admission>(guest,'join',{nickname:'Bravo',code:first.data.room.code})
  if(!joined.ok)throw Error(joined.error)
  expect((await ack(host,'mode','survival')).ok).toBe(false)
  expect((await ack(host,'ready',true)).ok).toBe(true)
  expect((await ack(guest,'ready',true)).ok).toBe(true)
  const last=new Map<Socket,Snapshot>()
  for(const p of [host,guest])p.on('snapshot',(v:Snapshot)=>last.set(p,v))
  expect((await ack(host,'start',null)).ok).toBe(true)
  const wait=()=>new Promise<void>(r=>setTimeout(r,55))
  async function until(ok:()=>boolean,pump=()=>{}){
   const end=Date.now()+10000
   while(!ok()&&Date.now()<end){pump();await wait()}
   expect(ok()).toBe(true)
  }
  await until(()=>!!last.get(host)?.deathmatch&&!last.get(guest)?.deathmatch?.rows.find(r=>r.id===joined.data.id)?.protected)
  const hits=new Map<number,{damage:number;lethal:boolean}>()
  host.on('snapshot',(v:Snapshot)=>{
   for(const hit of v.deathmatch?.hits??[])if(hit.attacker===first.data.id&&hit.victim===joined.data.id)hits.set(hit.id,hit)
  })
  const epoch=last.get(host)!.you.inputEpoch
  let seq=0
  await until(()=>last.get(host)?.deathmatch?.rows.find(r=>r.id===first.data.id)?.kills===1,()=>{
   host.emit('input',{...idle(++seq),epoch,fire:true})
  })
  await until(()=>last.get(guest)?.deathmatch?.rows.find(r=>r.id===joined.data.id)?.deaths===1)
  expect([...hits.values()].reduce((sum,h)=>sum+h.damage,0)).toBe(125)
  expect([...hits.values()].filter(h=>h.lethal)).toHaveLength(1)
  expect(last.get(guest)?.wave).toBeUndefined()
  expect(last.get(guest)?.operation).toBeUndefined()
  expect(last.get(guest)?.you.gear.health).toBe(0)
  await until(()=>last.get(guest)?.you.gear.health===100)
  expect(last.get(guest)?.deathmatch?.rows.find(r=>r.id===joined.data.id)?.deaths).toBe(1)
 }finally{
  for(const s of sockets)s.disconnect()
  await roomserver.close()
 }
},25000)

it('accepts bots only from the host and gives humans priority for all four seats',async()=>{
 const http=createServer(),origin='http://localhost:5173', server=setupRooms(http,[origin])
 const clients:Socket[]=[]
 try{
  await new Promise<void>(resolve=>http.listen(0,'127.0.0.1',resolve))
  const addr=http.address()
  if(!addr||typeof addr==='string')throw Error('Test server did not bind')
  for(let n=0;n<4;n++){
   const s=io('http://127.0.0.1:'+addr.port,{transports:['websocket'],reconnection:false,forceNew:true,extraHeaders:{Origin:origin}})
   clients.push(s);await new Promise<void>((r,j)=>{s.once('connect',r);s.once('connect_error',j)})
  }
  const [host,guest,...others]=clients
  const ack=<T>(s:Socket,event:string,value:unknown)=>
   new Promise<Reply<T>>((r,j)=>s.timeout(3000).emit(event,value,(e:Error|null,reply:Reply<T>)=>e?j(e):r(reply)))
  const created=await ack<Admission>(host,'create',{nickname:'Host'})
  if(!created.ok)throw Error(created.error)
  expect(created.data.room.botCount).toBe(0)
  const {code}=created.data.room
  expect((await ack(host,'bot-count',4)).ok).toBe(false)
  expect((await ack(host,'bot-count',3)).ok).toBe(true)
  for(const [index,client] of [guest,...others].entries())expect((await ack(client,'join',{code,nickname:'Guest '+index})).ok).toBe(true)
  expect((await ack(guest,'bot-count',0)).ok).toBe(false)
  for(const s of clients)expect((await ack(s,'ready',true)).ok).toBe(true)
  const snapshot=new Promise<Snapshot>(resolve=>host.once('snapshot',resolve))
  expect((await ack(host,'start',null)).ok).toBe(true)
  expect((await snapshot).deathmatch?.rows).toHaveLength(4)
  expect((await ack(host,'bot-count',0)).ok).toBe(false)
  expect((await ack(guest,'leave',null)).ok).toBe(true)
  expect((await ack(guest,'resume',{code,token:'0'.repeat(48)})).ok).toBe(false)
 }finally{
  for(const s of clients)s.disconnect()
  await server.close()
 }
},20000)
