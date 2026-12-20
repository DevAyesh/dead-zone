import {botControls,createBot,type DeathmatchBot} from '../../shared/src/deathmatch-bot'
import {createDeathmatch,addSeat,setSeatConnected,removeSeat,markElimination,tickDeathmatch,seatCanAct,seatCanTakeDamage,deathmatchView,type DeathmatchState} from '../../shared/src/deathmatch'
import {deathmatchFacility,deathmatchSpawns} from '../../shared/src/deathmatch-map'
import { relaySecurityView } from '../../shared/src/relay-security'
import { createActionBuffer } from '../../shared/src/action-buffer'
import { randomBytes } from 'node:crypto'
import {createOperation,tickOperation,operationView,type Operation} from '../../shared/src/operation'
import {createSurvival,tickSurvival,waveView,survivalTargets,type SurvivalState} from '../../shared/src/survival'
import { Server, type Socket } from 'socket.io'
import { z } from 'zod'
import { codeSchema,nicknameSchema,difficultySchema,modeSchema,inputPacketSchema,botCountSchema,botsForSeats,idle,SIM_STEP,CAPACITY,type Room,type PlayerSummary,type Controls,type Difficulty,type Mode,type Reply,type Admission,type Snapshot } from '../../shared/src/protocol'
import { isFire, defaultGear, applyIncoming, makeRange, advanceRange, stepGear, type Gear, type Target } from '../../shared/src/combat'
import { createPlayer } from '../../shared/src/physics'
type Actor = Awaited<ReturnType<typeof createPlayer>>
type Member = PlayerSummary & {token:string;socketId:string;actor:Actor;lastInput:number;input:Controls;seq:number;offlineAt?:number;gear:Gear;inputEpoch:string;actions:ReturnType<typeof createActionBuffer>;interactPressed:boolean;spawnIndex:number;brain?:DeathmatchBot}
type State = {code:string;members:Map<string,Member>;host:string;difficulty:Difficulty;phase:Room['phase'];frame:number;targets:Target[];mode:Mode;survival:SurvivalState;operation:Operation;deathmatch?:DeathmatchState;botCount:number;starting?:boolean}
const FAILURE=(error:string):Reply<never>=>({ok:false,error})
const urlOrigin=(origin:string)=>{try{return new URL(origin).origin}catch{return ''}}
export function setupRooms(http:Parameters<Server['attach']>[0], origins:string[], clock=Date.now, options:{allowLegacy?:boolean;defaultMode?:'training'|'deathmatch'}={}) {
 const authority=new Map<string,{until:number;count:number}>()
 const accepted=new Set(origins.map(urlOrigin).filter(Boolean))
 const io=new Server(http,{transports:['websocket'],maxHttpBufferSize:8192,allowRequest:(req,cb)=>{
  const origin=req.headers.origin
  if(!origin||!accepted.has(origin)){cb('Origin not permitted',false);return}
  const addr=req.socket.remoteAddress??'local',now=clock()
  const prev=authority.get(addr)
  const e=prev&&prev.until>now?prev:{until:now+10000,count:0}
  if(authority.size>2048&&!prev){cb('Too many sessions',false);return}
  e.count++;authority.set(addr,e);cb(e.count<=48?null:'Too many connections',e.count<=48)
 }})
 const isLegacy=(mode:Mode)=>mode!=='deathmatch'
 const rooms=new Map<string,State>(), affiliation=new Map<string,{room:State;member:Member}>()
 const humans=(r:State)=>[...r.members.values()].filter(p=>!p.brain)
 const clearBots=(r:State)=>{
  for(const [id,p] of r.members)if(p.brain){p.actor.dispose();r.members.delete(id)}
 }
 const view=(r:State):Room=>({code:r.code,phase:r.phase,host:r.host,difficulty:r.difficulty,mode:r.mode,botCount:r.botCount,players:[...r.members.values()].map(({id,nickname,connected,ready,brain})=>({id,nickname,connected,ready,...(brain?{bot:true}:{})}))})
 const emit=(r:State)=>io.to(r.code).emit('room',view(r))
 const admission=(r:State,p:Member):Reply<Admission>=>({ok:true,data:{id:p.id,token:p.token,room:view(r)}})
 const issueEpoch=()=>randomBytes(8).toString('hex')
 const resetInput=(p:Member)=>{p.input=idle();p.seq=0;p.lastInput=0;p.inputEpoch=issueEpoch();p.actions=createActionBuffer();p.interactPressed=false}
 const connectedCount=()=>io.engine.clientsCount
 const admit=async(s:Socket,r:State,nickname:string,actor:Actor)=>{
  const p:Member={id:randomBytes(8).toString('hex'),token:randomBytes(24).toString('hex'),socketId:s.id,nickname,connected:true,ready:false,actor,input:idle(),seq:0,lastInput:0,gear:defaultGear(),inputEpoch:issueEpoch(),actions:createActionBuffer(),interactPressed:false,spawnIndex:0}
  r.members.set(p.id,p);if(!r.host)r.host=p.id
  affiliation.set(s.id,{room:r,member:p})
  await s.join(r.code)
  if(!s.connected){detach(s.id);return FAILURE('Session disconnected. Try again.')}
  emit(r);return admission(r,p)
 }
 function electConnectedHost(r:State){
  if(r.members.get(r.host)?.connected)return
  const people=humans(r)
  const current=people.find(p=>p.connected)??people.find(p=>p.id===r.host)??people[0]
  if(current)r.host=current.id
 }
 function detach(socket:string){
  const f=affiliation.get(socket);if(!f)return
  affiliation.delete(socket)
  const {room:r,member:m}=f
  m.connected=false;m.offlineAt=clock();m.lastInput=0;m.ready=false
  if(r.deathmatch)setSeatConnected(r.deathmatch,m.id,false)
  electConnectedHost(r)
  emit(r)
 }
 io.on('connection',s=>{
  if(connectedCount()>128){s.disconnect();return}
  let pending=false, windowAt=clock(), events=0, inputWindow=clock(), inputs=0, floods=0
  const limited=()=>{
   const now=clock()
   if(now-windowAt>5000){windowAt=now;events=0}
   return ++events<=24
  }
  const handler=<I,O>(name:string,schema:z.ZodType<I>,fn:(i:I)=>Reply<O>|Promise<Reply<O>>)=>{
   s.on(name,(raw:unknown,cb:unknown)=>{
    if(typeof cb!=='function')return
    const reply=cb as (value:Reply<O>)=>void
    if(!limited()){reply(FAILURE('Too many requests. Try again shortly.'));return}
    const v=schema.safeParse(raw)
    if(!v.success){reply(FAILURE('Invalid request.'));return}
    Promise.resolve().then(()=>fn(v.data)).then(reply,()=>reply(FAILURE('Request could not be completed.')))
   })
  }
  handler('create',z.object({nickname:nicknameSchema,practice:z.boolean().optional()}).strict(),async({nickname,practice})=>{
   if(pending||affiliation.has(s.id)||rooms.size>=64)return FAILURE('Cannot create another room.')
   pending=true
   try{
    const mode:Mode=options.allowLegacy&&practice?'training':options.defaultMode??'deathmatch'
    const actor=mode==='deathmatch'?await createPlayer(deathmatchSpawns[0],deathmatchFacility):await createPlayer()
    if(!s.connected||rooms.size>=64){actor.dispose();return FAILURE('Room capacity reached or connection lost.')}
    let code:string
    do{code=randomBytes(5).toString('hex').toUpperCase()}while(rooms.has(code))
    const r:State={code,members:new Map(),host:'',difficulty:'standard',botCount:0,phase:'lobby',frame:0,targets:makeRange(),mode,survival:createSurvival(),operation:createOperation()}
    rooms.set(code,r);return await admit(s,r,nickname,actor)
   }finally{pending=false}
  })
  handler('join',z.object({nickname:nicknameSchema,code:codeSchema}).strict(),async({nickname,code})=>{
   if(pending||affiliation.has(s.id))return FAILURE('Leave your current room first.')
   const r=rooms.get(code)
   if(!r||r.phase!=='lobby'||r.members.size>=CAPACITY)return FAILURE('Room unavailable or full.')
   pending=true
   try{
    const offset=(r.members.size%2?1:-1)*(1.7+Math.floor(r.members.size/2)*.65)
    const actor=r.mode==='deathmatch'?await createPlayer(deathmatchSpawns[r.members.size%deathmatchSpawns.length],deathmatchFacility):await createPlayer({x:offset,y:1,z:13-1.2*Math.floor(r.members.size/2)})
    if(!s.connected||rooms.get(code)!==r||r.members.size>=CAPACITY||(r.phase as Room['phase'])!=='lobby'){actor.dispose();return FAILURE('Room unavailable or full.')}
    return await admit(s,r,nickname,actor)
   }finally{pending=false}
  })
  handler('resume',z.object({code:codeSchema,token:z.string().regex(/^[a-f0-9]{48}$/)}).strict(),async({code,token})=>{
   if(pending||affiliation.has(s.id))return FAILURE('Already in a room.')
   const r=rooms.get(code);const p=r&&[...r.members.values()].find(x=>!x.brain&&x.token===token)
   if(!r||!p||p.offlineAt!==undefined&&clock()-p.offlineAt>=60000)return FAILURE('Your previous session has expired.')
   if(p.connected)return FAILURE('This seat is already connected.')
   p.connected=true;p.socketId=s.id;p.offlineAt=undefined;resetInput(p)
   if(r.deathmatch)setSeatConnected(r.deathmatch,p.id,true)
   affiliation.set(s.id,{room:r,member:p});await s.join(r.code)
   if(!s.connected){detach(s.id);return FAILURE('Session disconnected. Try again.')}
   electConnectedHost(r);emit(r);return admission(r,p)
  })
  handler('ready',z.boolean(),ready=>{
   const f=affiliation.get(s.id)
   if(!f||f.room.phase!=='lobby')return FAILURE('Not in a lobby.')
   f.member.ready=ready;emit(f.room);return {ok:true,data:undefined}
  })
  handler('difficulty',difficultySchema,difficulty=>{
   const f=affiliation.get(s.id)
   if(!f||f.room.phase!=='lobby'||f.room.host!==f.member.id)return FAILURE('Only the lobby host can choose difficulty.')
   f.room.difficulty=difficulty;emit(f.room);return {ok:true,data:undefined}
  })
  handler('mode',modeSchema,mode=>{
   const f=affiliation.get(s.id)
   if(!f||f.room.phase!=='lobby'||f.room.host!==f.member.id)return FAILURE('Only the lobby host can choose mode.')
   if(!options.allowLegacy||!isLegacy(mode)||!isLegacy(f.room.mode))return FAILURE('This room is for Deathmatch.')
   f.room.mode=mode;emit(f.room);return {ok:true,data:undefined}
  })
  handler('bot-count',botCountSchema,botCount=>{
   const f=affiliation.get(s.id)
   if(!f||f.room.phase!=='lobby'||f.room.host!==f.member.id||f.room.mode!=='deathmatch'||f.room.starting)
    return FAILURE('Only the Deathmatch lobby host can set bots.')
   f.room.botCount=botCount;emit(f.room);return {ok:true,data:undefined}
  })
  handler('start',z.null(),async()=>{
   const f=affiliation.get(s.id)
   if(!f||f.room.phase!=='lobby'||f.room.host!==f.member.id||f.room.starting)return FAILURE('Only the lobby host can start.')
   const r=f.room, members=humans(r)
   if(members.some(x=>!x.connected||!x.ready))return FAILURE('Wait until everyone is connected and ready.')
   if(r.mode==='deathmatch'){
    const count=botsForSeats(r.botCount,members.length)
    if(members.length+count<2)return FAILURE('Invite another player or add a bot.')
    r.starting=true
    const bots:Member[]=[]
    try{
     for(let index=0;index<count;index++){
      const spawnIndex=members.length+index
      const actor=await createPlayer(deathmatchSpawns[spawnIndex],deathmatchFacility)
      bots.push({id:'bot-'+index,nickname:['Rivet [BOT]','Cinder [BOT]','Slate [BOT]'][index],token:'',socketId:'',
       connected:true,ready:true,actor,input:idle(),seq:0,lastInput:0,gear:defaultGear(),inputEpoch:'',
       actions:createActionBuffer(),interactPressed:false,spawnIndex,brain:createBot(index)})
     }
     const current=humans(r)
     if(rooms.get(r.code)!==r||r.host!==f.member.id||r.phase!=='lobby'||
       current.length!==members.length||current.some(p=>!p.connected||!p.ready||!members.includes(p))){
      for(const p of bots)p.actor.dispose()
      return FAILURE('Lobby changed. Check everyone is ready and try again.')
     }
    }catch(error){for(const p of bots)p.actor.dispose();throw error}
    finally{r.starting=false}
    for(const p of bots)r.members.set(p.id,p)
    r.deathmatch=createDeathmatch()
    let i=0
    for(const p of r.members.values()){
     addSeat(r.deathmatch,p.id,p.nickname);p.spawnIndex=i
     p.actor.restore({...deathmatchSpawns[i++],vy:0,grounded:false,jumpWasDown:false});p.gear=defaultGear()
    }
   }
   for(const p of r.members.values())resetInput(p)
   r.phase='playing';emit(r);return {ok:true,data:undefined}
  })
  handler('lobby',z.null(),()=>{
   const f=affiliation.get(s.id)
   if(!f||f.room.host!==f.member.id||f.room.phase!=='playing')return FAILURE('Only the host can return the room to the lobby.')
   if(f.room.mode==='survival'&&!['lost','extracted'].includes(f.room.operation.phase))return FAILURE('The survival match is still running.')
   if(f.room.deathmatch?.phase==='playing')return FAILURE('Deathmatch is still running.')
   clearBots(f.room)
   let index=0
   for(const p of f.room.members.values()){
    p.actor.restore({...f.room.mode==='deathmatch'?deathmatchSpawns[index]:{x:index===0?0:index%2?1.75:-1.75,y:1,z:13-index*.75},vy:0,grounded:false,jumpWasDown:false})
    index++;p.ready=false;p.gear=defaultGear();resetInput(p)
   }
   f.room.targets=makeRange();f.room.survival=createSurvival();f.room.operation=createOperation();f.room.frame=0;f.room.deathmatch=undefined
   f.room.phase='lobby';emit(f.room);return {ok:true,data:undefined}
  })
  handler('leave',z.null(),async()=>{
   const f=affiliation.get(s.id)
   if(!f)return FAILURE('Not in a room.')
   const {room:r,member:p}=f
   pending=true
   try{
    affiliation.delete(s.id);r.members.delete(p.id)
    delete r.operation.players[p.id];if(r.deathmatch)removeSeat(r.deathmatch,p.id);p.actor.dispose()
    if(humans(r).length){
     electConnectedHost(r)
     emit(r)
    }else{clearBots(r);rooms.delete(r.code)}
    await s.leave(r.code)
    return {ok:true,data:undefined}
   }finally{pending=false}
  })
  handler('ping-ms',z.null(),()=>({ok:true,data:undefined}))
  s.on('input',(raw:unknown)=>{
   const f=affiliation.get(s.id)
   if(!f||f.room.phase!=='playing')return
   const now=clock()
   if(now-inputWindow>1000){inputWindow=now;inputs=0;floods=0}
   if(++inputs>75){if(++floods>50)s.disconnect();return}
   const v=inputPacketSchema.safeParse(raw)
   if(!v.success||v.data.epoch!==f.member.inputEpoch||v.data.seq<=f.member.input.seq)return
   const {actions,epoch,...controls}=v.data
   if(actions)f.member.actions.accept(actions)
   f.member.input=controls;f.member.lastInput=now
  })
  s.on('disconnect',()=>detach(s.id))
 })
 const timer=setInterval(()=>{
  const now=clock()
  for(const [id,e] of authority)if(e.until<now)authority.delete(id)
  for(const r of rooms.values()){
   let expired=false
   for(const p of r.members.values())if(!p.connected&&p.offlineAt!==undefined&&now-p.offlineAt>=60000){
    p.actor.dispose();r.members.delete(p.id);delete r.operation.players[p.id];if(r.deathmatch)removeSeat(r.deathmatch,p.id);expired=true
   }
   if(!humans(r).length){clearBots(r);rooms.delete(r.code);continue}
   if(expired){electConnectedHost(r);emit(r)}
   if(r.phase!=='playing')continue
   const dm=r.deathmatch
   if(dm&&r.botCount>0&&!humans(r).some(p=>p.connected))continue
   if(dm)for(const id of tickDeathmatch(dm)){
    const actor=r.members.get(id)
    if(!actor)continue
    const occupied=[...r.members.values()].filter(q=>q.id!==id&&q.connected&&q.gear.health>0).map(q=>q.actor.position())
    let best=actor.spawnIndex,clearance=-1
    for(let i=0;i<deathmatchSpawns.length;i++){
     const k=(actor.spawnIndex+i+1)%deathmatchSpawns.length,pad=deathmatchSpawns[k]
     const dist=occupied.length?Math.min(...occupied.map(q=>(q.x-pad.x)**2+(q.z-pad.z)**2)):0
     if(dist>clearance){clearance=dist;best=k}
    }
    actor.spawnIndex=best;actor.actor.restore({...deathmatchSpawns[best],vy:0,grounded:false,jumpWasDown:false})
    actor.gear=defaultGear();resetInput(actor)
    if(actor.brain)actor.brain=createBot(actor.brain.index)
   }
   const targets=r.mode==='survival'?survivalTargets(r.survival):r.targets
   if(r.mode==='training')advanceRange(targets)
   for(const p of r.members.values()){
    if(!p.connected)continue
    const held=now-p.lastInput<250?p.input:idle(p.input.seq,p.input.yaw)
    const action=p.connected?p.actions.take():undefined
    const i=dm&&p.brain&&seatCanAct(dm,p.id)?botControls(p.brain,p.actor.position(),p.gear,
      [...r.members.values()].filter(q=>q.id!==p.id&&seatCanTakeDamage(dm,q.id)).map(q=>({...q.actor.position(),id:q.id,crouch:q.input.crouch})),
      dm.tick,r.difficulty):{...held,jump:false,reload:action?.kind==='reload',equip:action?.kind==='equip'?action.item:undefined}
    if(p.brain)p.input=i
    p.interactPressed=action?.kind==='interact'&&p.gear.health>0
    if(dm){
     if(seatCanAct(dm,p.id)){
      p.actor.tick(i,SIM_STEP,action?.kind==='jump')
      const others=[...r.members.values()].filter(q=>q.id!==p.id&&q.connected&&seatCanTakeDamage(dm,q.id))
      const opponents:Target[]=others.map(q=>{const at=q.actor.position();return {id:q.id,x:at.x,y:at.y+(q.input.crouch?.22:.43),z:at.z,hp:q.gear.health,reset:0,kind:'player'}})
      stepGear(p.gear,i,p.actor.position(),opponents,deathmatchFacility,(t,power)=>{
       const victim=r.members.get(t.id)
       if(!victim||!seatCanTakeDamage(dm,t.id)||victim.gear.health<=0)return
       const {health,shield}=victim.gear
       applyIncoming(victim.gear,power);t.hp=victim.gear.health
       const damage=health+shield-t.hp-victim.gear.shield
       const previous=dm.hits.at(-1)
       // Coalesce pellets from the same shot, including partial armor absorption.
       if(previous?.tick===dm.tick&&previous.attacker===p.id&&previous.victim===victim.id){
        previous.damage+=damage;previous.blood ||= t.hp<health;previous.lethal=!t.hp
       }else dm.hits.push({id:dm.nextHit++,tick:dm.tick,attacker:p.id,victim:victim.id,
        damage,blood:t.hp<health,lethal:!t.hp,weapon:p.gear.active})
       if(!victim.gear.health)markElimination(dm,p.id,victim.id)
      })
     }
    }else if(r.operation.phase!=='extracted'&&r.operation.phase!=='lost'){
     if(p.gear.health>0)p.actor.tick(i,SIM_STEP,action?.kind==='jump')
     stepGear(p.gear,i,p.actor.position(),targets)
    }
    p.seq=p.input.seq
   }
   if(r.mode==='survival'){
    const live=[...r.members.values()].filter(p=>p.connected).map(p=>({id:p.id,...p.actor.position(),gear:p.gear,interact:now-p.lastInput<250&&p.input.interact,interactPressed:p.interactPressed}))
    if(live.length&&r.operation.phase!=='extracted'&&r.operation.phase!=='lost'){tickSurvival(r.survival,live,r.difficulty);tickOperation(r.operation,r.survival,live)}
   }
   if(++r.frame%2===0){
    const connected=[...r.members.values()].filter(p=>p.connected)
    const privateOperation=r.mode==='survival'?operationView(r.operation):undefined
    const operation=privateOperation&&{...privateOperation,seats:Object.fromEntries(
     Object.entries(privateOperation.seats).map(([id,{down,dead}])=>[id,{down,dead}]),
    )}
    const world:Omit<Snapshot,'you'|'security'>={
     frame:r.frame,
     team:[...r.members.values()].map(p=>{
      const seat=operation?.seats[p.id]
      return {id:p.id,nickname:p.nickname,connected:p.connected,health:p.gear.health,armor:p.gear.shield,
       downed:p.gear.health===0&&!seat?.dead,revive:seat?.down??0,eliminated:seat?.dead??false}
     }),
     targets:(r.mode==='deathmatch'?[]:r.mode==='survival'?r.survival.enemies:targets).map(({id,x,y,z,hp,reset,kind,maxHp})=>({id,x,y,z,hp,reset,kind,maxHp})),
     wave:r.mode==='survival'?waveView(r.survival):undefined,
     operation,deathmatch:dm?deathmatchView(dm):undefined,
     players:connected.filter(p=>!dm||p.gear.health>0).map(p=>({id:p.id,state:p.actor.state(),yaw:p.input.yaw,seq:p.seq,shot:isFire(p.gear)?p.gear.effect:undefined,weapon:p.gear.active})),
    }
    for(const p of connected){
     if(p.brain)continue
     // One replaceable packet per transport. Sending a second volatile event
     // can drop it immediately after the first write marks the socket busy.
     const data:Snapshot={...world,security:r.mode==='survival'&&r.survival.security?relaySecurityView(r.survival.security,p.id):undefined,you:{id:p.id,gear:p.gear,credits:privateOperation?.seats[p.id]?.credits??0,inputEpoch:p.inputEpoch,actionAck:p.actions.ack}}
     io.sockets.sockets.get(p.socketId)?.volatile.emit('snapshot',data)
    }
   }
  }
 },1000*SIM_STEP)
 timer.unref()
 return {io,close(){clearInterval(timer);for(const r of rooms.values())for(const p of r.members.values())p.actor.dispose();rooms.clear();return io.close()}}
}
