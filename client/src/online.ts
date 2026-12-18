import type { Gear } from '../../shared/src/combat'
import { io, type Socket } from 'socket.io-client'
import { type Room, type Admission, type Reply, type Snapshot, type Controls } from '../../shared/src/protocol'
export type Online = { enter:(input:Controls)=>void; isLive:()=>boolean; isConnected:()=>boolean; isSeated:()=>boolean; room:()=>Room|undefined; id:()=>string|undefined; onSnapshot:(cb:(v:Snapshot)=>void)=>void; onGear:(cb:(g:Gear)=>void)=>void; resetSequence:()=>boolean }
const safeStore = {
 read(){try{return JSON.parse(sessionStorage.getItem('deadzone-room-v1')??'null') as {code:string;token:string}|null}catch{return null}},
 write(v:{code:string;token:string}){try{sessionStorage.setItem('deadzone-room-v1',JSON.stringify(v))}catch{}},
 clear(){try{sessionStorage.removeItem('deadzone-room-v1')}catch{}}
}
export function bindOnline(onRoomChanged:()=>void):Online {
 const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T
 const roomView=el('room-view'), message=el('room-status'), list=el('room-players'), info=el('live-status')
 const nickname=el<HTMLInputElement>('nickname'), code=el<HTMLInputElement>('room-code'), difficulty=el<HTMLSelectElement>('difficulty')
 const mode=el<HTMLSelectElement>('room-mode')
 const ready=el<HTMLButtonElement>('room-ready'), start=el<HTMLButtonElement>('room-start')
 let socket:Socket|undefined, room:Room|undefined, id:string|undefined, reset=false, handle:(v:Snapshot)=>void=()=>{}
 let gearHandle:(g:Gear)=>void=()=>{}
 let canReturn=false
 let reconnectAttempt=false, timer:ReturnType<typeof setInterval>|undefined
 const draw=()=>{
  roomView.hidden=!room
  if(!room){info.textContent='';onRoomChanged();return}
  el('room-return').hidden=room.host!==id||room.phase!=='playing'||(room.mode==='survival'&&!canReturn)
  const mine=room.players.find(p=>p.id===id), host=room.host===id
  el('room-title').textContent='Room '+room.code
  el('room-title').dataset.code=room.code
  ready.disabled=room.phase!=='lobby'||!socket?.connected
  ready.textContent=mine?.ready?'Not ready':'Ready'
  start.hidden=!host;start.disabled=room.phase!=='lobby'||!socket?.connected||room.players.some(p=>!p.ready||!p.connected)
  difficulty.disabled=!host||room.phase!=='lobby'||!socket?.connected
  difficulty.value=room.difficulty;mode.value=room.mode;mode.disabled=difficulty.disabled
  list.replaceChildren(...room.players.map(p=>{
   const item=document.createElement('li')
   item.textContent=p.nickname+(p.id===room!.host?' · host':'')+(p.connected?(p.ready?' · ready':' · not ready'):' · offline')
   return item
  }))
  el('room-create').toggleAttribute('disabled',Boolean(room))
  el('room-join').toggleAttribute('disabled',Boolean(room))
  onRoomChanged()
 }
 function ack<T>(event:string,value:unknown):Promise<Reply<T>>{
  return new Promise(resolve=>{
   if(!socket?.connected){resolve({ok:false,error:'Not connected.'});return}
   socket.timeout(4000).emit(event,value,(err:Error|null,reply:Reply<T>)=>resolve(err?{ok:false,error:'The server did not respond.'}:reply))
  })
 }
 function accept(v:Admission){
  id=v.id;room=v.room;reset=true;safeStore.write({code:room.code,token:v.token})
  const url=new URL(location.href);url.searchParams.set('room',room.code);history.replaceState(null,'',url)
  info.textContent='WebSocket connected';info.dataset.transport='websocket'
  message.textContent=room.phase==='playing'?'Match connected.':'Room joined.'
  draw()
 }
 async function resume(){
  const saved=safeStore.read()
  if(!saved||reconnectAttempt)return
  reconnectAttempt=true
  try{
   const result=await ack<Admission>('resume',saved)
   if(result.ok)accept(result.data)
   else {message.textContent=result.error;if(result.error.includes('expired')){safeStore.clear();room=undefined;id=undefined;draw()}}
  }finally{reconnectAttempt=false}
 }
 function connection(){
  if(socket)return socket
  socket=io(import.meta.env.VITE_SERVER_URL||undefined,{transports:['websocket'],reconnectionDelay:250,reconnectionDelayMax:2000,timeout:4000,autoConnect:false})
  socket.on('connect',()=>{
   info.dataset.transport=socket?.io.engine.transport.name??''
   info.textContent='Connected by '+info.dataset.transport
   void resume()
   if(timer)clearInterval(timer)
   timer=setInterval(async()=>{const before=performance.now();const r=await ack('ping-ms',null)
    if(r.ok)info.textContent='WebSocket · '+Math.round(performance.now()-before)+' ms'
   },2000)
  })
  socket.on('disconnect',()=>{if(timer)clearInterval(timer);info.textContent='Reconnecting…';message.textContent='Connection lost. Trying to reconnect.';draw()})
  socket.on('connect_error',()=>{message.textContent='Can’t reach the game server. Check its URL and that it allows this site.'})
  socket.on('room',(v:Room)=>{if(room&&v.code===room.code){if(v.phase!==room.phase){reset=true;canReturn=false}room=v;draw()}})
  socket.on('gear',(g:Gear)=>{if(room?.phase==='playing')gearHandle(g)})
  socket.on('snapshot',(v:Snapshot)=>{if(room?.phase==='playing'&&id){
   const c=Boolean(v.operation&&['lost','extracted'].includes(v.operation.phase))
   if(c!==canReturn){canReturn=c;draw()}
   handle(v)
  }})
  socket.connect();return socket
 }
 async function ensure(){
  const sock=connection()
  if(sock.connected)return true
  return new Promise<boolean>(resolve=>{
   const done=(success:boolean)=>{clearTimeout(timeout);sock.off('connect',pass);sock.off('connect_error',fail);resolve(success)}
   const pass=()=>done(true),fail=()=>done(false),timeout=setTimeout(fail,5000)
   sock.once('connect',pass);sock.once('connect_error',fail)
  })
 }
 let busy=false
 async function request(event:'join'|'create'){
  if(busy||room)return
  busy=true;message.textContent='Connecting…'
  try{
   if(!await ensure()){message.textContent='Can’t reach the multiplayer server.';return}
   const payload=event==='join'?{nickname:nickname.value,code:code.value}:{nickname:nickname.value}
   const r=await ack<Admission>(event,payload)
   if(r.ok)accept(r.data);else message.textContent=r.error
  }finally{busy=false}
 }
 const selected=new URL(location.href).searchParams.get('room')
 if(selected)code.value=selected
 el('room-create').onclick=()=>void request('create')
 el('room-join').onclick=()=>void request('join')
 el('room-invite').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);message.textContent='Invitation link copied.'}
  catch{message.textContent='Share the URL or the room code shown above.'}
 }
 ready.onclick=async()=>{
  const mine=room?.players.find(p=>p.id===id)
  const r=await ack('ready',!mine?.ready);if(!r.ok)message.textContent=r.error
 }
 difficulty.onchange=async()=>{const r=await ack('difficulty',difficulty.value);if(!r.ok)message.textContent=r.error}
 mode.onchange=async()=>{const r=await ack('mode',mode.value);if(!r.ok)message.textContent=r.error}
 el('room-return').onclick=async()=>{const r=await ack('lobby',null);if(!r.ok)message.textContent=r.error}
 start.onclick=async()=>{const r=await ack('start',null);if(!r.ok)message.textContent=r.error}
 if(safeStore.read())connection()
 return {enter:i=>{if(socket?.connected)socket.volatile.emit('input',i)},isLive:()=>room?.phase==='playing',isConnected:()=>Boolean(socket?.connected),isSeated:()=>Boolean(room),
  room:()=>room,id:()=>id,onSnapshot:cb=>{handle=cb},onGear:cb=>{gearHandle=cb},resetSequence:()=>{const r=reset;reset=false;return r}}
}
