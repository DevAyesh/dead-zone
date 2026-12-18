import { io, type Socket } from 'socket.io-client'
import { nicknameSchema, codeSchema, botsForSeats } from '../../shared/src/protocol'
import { type Room, type Admission, type Reply, type Snapshot, type InputPacket } from '../../shared/src/protocol'
export type Online = { enter:(input:InputPacket)=>void; isLive:()=>boolean; isConnected:()=>boolean; isSeated:()=>boolean; room:()=>Room|undefined; id:()=>string|undefined; onSnapshot:(cb:(v:Snapshot)=>void)=>void; resetSequence:()=>boolean }
const safeStore = {
 read(){try{return JSON.parse(sessionStorage.getItem('deadzone-room-v1')??'null') as {code:string;token:string}|null}catch{return null}},
 write(v:{code:string;token:string}){try{sessionStorage.setItem('deadzone-room-v1',JSON.stringify(v))}catch{}},
 clear(){try{sessionStorage.removeItem('deadzone-room-v1')}catch{}}
}
export function bindOnline(onRoomChanged:()=>void,practice=false):Online {
 const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T
 const roomView=el('room-view'), message=el('room-status'), list=el('room-players'), info=el('live-status')
 const nickname=el<HTMLInputElement>('nickname'), code=el<HTMLInputElement>('room-code'), difficulty=el<HTMLSelectElement>('difficulty')
 const bots=el<HTMLSelectElement>('room-bots'),botSkill=el<HTMLSelectElement>('bot-difficulty'),botHint=el('room-bot-hint')
 const mode=el<HTMLSelectElement>('room-mode')
 const ready=el<HTMLButtonElement>('room-ready'), start=el<HTMLButtonElement>('room-start'), leave=el<HTMLButtonElement>('room-leave')
 let socket:Socket|undefined, room:Room|undefined, id:string|undefined, reset=false, handle:(v:Snapshot)=>void=()=>{}
 let canReturn=false,lastFrame=-1,leaving=false
 let reconnectAttempt=false, timer:ReturnType<typeof setInterval>|undefined
 const draw=()=>{
  roomView.hidden=!room
  el('room-entry').hidden=Boolean(room)
  if(!room){info.textContent='';delete info.dataset.transport;onRoomChanged();return}
  leave.disabled=leaving||!socket?.connected
  el('room-return').hidden=room.host!==id||room.phase!=='playing'||(room.mode!=='training'&&!canReturn)
  const mine=room.players.find(p=>p.id===id), host=room.host===id
  el('room-title').textContent='Room '+room.code
  el('room-title').dataset.code=room.code
  ready.hidden=room.phase!=='lobby'
  ready.disabled=!socket?.connected
  ready.textContent=mine?.ready?'Not ready':'Ready'
  const deathmatch=room.mode==='deathmatch',lobby=room.phase==='lobby'
  const fill=botsForSeats(room.botCount??0,room.players.filter(p=>!p.bot).length)
  start.hidden=!host||!lobby;start.disabled=!socket?.connected||(deathmatch&&room.players.length+fill<2)||room.players.some(p=>!p.ready||!p.connected)
  el('deathmatch-room-options').hidden=!deathmatch||!lobby
  el('bot-skill-option').hidden=fill===0
  bots.disabled=botSkill.disabled=!host||!lobby||!socket?.connected
  bots.value=String(room.botCount??0);botSkill.value=room.difficulty
  botHint.hidden=!deathmatch||!lobby
  botHint.textContent=fill?`${fill} bot${fill===1?'':'s'} will join at start. Friends get the open seats first.`:'Invite a friend or add a bot to play on your own.'
  el('legacy-room-options').hidden=room.mode==='deathmatch'
  difficulty.disabled=!host||room.phase!=='lobby'||!socket?.connected
  difficulty.value=room.difficulty;mode.value=room.mode;mode.disabled=difficulty.disabled
  list.replaceChildren(...room.players.map(p=>{
   const item=document.createElement('li')
   item.textContent=p.nickname+(p.id===room!.host?' · host':'')+(p.bot?'':p.connected?(p.ready?' · ready':' · not ready'):' · offline')
   return item
  }))
  onRoomChanged()
 }
 function ack<T>(event:string,value:unknown):Promise<Reply<T>>{
  return new Promise(resolve=>{
   if(!socket?.connected){resolve({ok:false,error:'Not connected.'});return}
   socket.timeout(4000).emit(event,value,(err:Error|null,reply:Reply<T>)=>resolve(err?{ok:false,error:'The server did not respond.'}:reply))
  })
 }
 function accept(v:Admission){
  id=v.id;room=v.room;reset=true;lastFrame=-1;safeStore.write({code:room.code,token:v.token})
  const url=new URL(location.href);url.searchParams.set('room',room.code);history.replaceState(null,'',url)
  info.textContent='WebSocket connected';info.dataset.transport='websocket'
  message.textContent=room.phase==='playing'?'Match connected.':'Room joined.'
  draw()
 }
 function clearRoom(){
  safeStore.clear();room=undefined;id=undefined;canReturn=false;reset=true;lastFrame=-1
  const url=new URL(location.href);url.searchParams.delete('room');history.replaceState(null,'',url)
  code.value='';delete el('room-title').dataset.code;list.replaceChildren()
  const oldSocket=socket;socket=undefined;oldSocket?.disconnect()
  if(timer){clearInterval(timer);timer=undefined}
  draw()
 }
 async function resume(){
  const saved=safeStore.read()
  if(!saved||reconnectAttempt)return
  reconnectAttempt=true
  try{
  let result=await ack<Admission>('resume',saved)
   // A refresh can overlap the old transport's disconnect for a moment.
   for(let tries=0;!result.ok&&result.error==='This seat is already connected.'&&socket?.connected&&tries<3;tries++){
    await new Promise(resolve=>setTimeout(resolve,150));result=await ack<Admission>('resume',saved)
   }
   if(result.ok)accept(result.data)
   else {message.textContent=result.error;if(result.error.includes('expired'))clearRoom()}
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
    if(r.ok&&socket?.connected&&room)info.textContent='WebSocket · '+Math.round(performance.now()-before)+' ms'
   },2000)
  })
  socket.on('disconnect',()=>{if(!socket)return;if(timer)clearInterval(timer);info.textContent='Reconnecting…';message.textContent='Connection lost. Trying to reconnect.';draw()})
  socket.on('connect_error',()=>{message.textContent='Can’t reach the game server. Check its URL and that it allows this site.'})
  socket.on('room',(v:Room)=>{if(room&&v.code===room.code){if(v.phase!==room.phase){reset=true;canReturn=false;lastFrame=-1}room=v;draw()}})
  socket.on('snapshot',(v:Snapshot)=>{if(room?.phase==='playing'&&id&&id===v.you?.id&&v.frame>lastFrame){
   lastFrame=v.frame
   const c=v.deathmatch?.phase==='results'||Boolean(v.operation&&['lost','extracted'].includes(v.operation.phase))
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
  if(!nicknameSchema.safeParse(nickname.value).success){
   message.textContent='Enter a nickname using letters, numbers, spaces, dots, underscores or hyphens.'
   nickname.focus()
   return
  }
  if(event==='join'&&!codeSchema.safeParse(code.value).success){
   message.textContent='Enter the 10-character room code using 0–9 and A–F.'
   code.focus()
   return
  }
  busy=true;message.textContent='Connecting…'
  try{
   if(!await ensure()){message.textContent='Can’t reach the multiplayer server.';return}
   const payload=event==='join'?{nickname:nickname.value,code:code.value}:{nickname:nickname.value,...(practice?{practice:true}:{})}
   const r=await ack<Admission>(event,payload)
   if(r.ok)accept(r.data);else message.textContent=r.error
  }finally{busy=false}
 }
 const selected=new URL(location.href).searchParams.get('room')
 if(selected)code.value=selected
 el('room-create').removeAttribute('disabled')
 el('room-join').removeAttribute('disabled')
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
 bots.onchange=async()=>{const r=await ack('bot-count',Number(bots.value));if(!r.ok){message.textContent=r.error;draw()}}
 botSkill.onchange=async()=>{const r=await ack('difficulty',botSkill.value);if(!r.ok){message.textContent=r.error;draw()}}
 difficulty.onchange=async()=>{const r=await ack('difficulty',difficulty.value);if(!r.ok)message.textContent=r.error}
 mode.onchange=async()=>{const r=await ack('mode',mode.value);if(!r.ok)message.textContent=r.error}
 leave.onclick=async()=>{
  if(!room||leaving)return
  leaving=true;draw()
  const r=await ack('leave',null)
  leaving=false
  if(r.ok){clearRoom();message.textContent='Room left.'}
  else{message.textContent=r.error;draw()}
 }
 el('room-return').onclick=async()=>{const r=await ack('lobby',null);if(!r.ok)message.textContent=r.error}
 start.onclick=async()=>{const r=await ack('start',null);if(!r.ok)message.textContent=r.error}
 if(safeStore.read())connection()
 return {enter:i=>{if(socket?.connected)socket.volatile.emit('input',i)},isLive:()=>room?.phase==='playing',isConnected:()=>Boolean(socket?.connected),isSeated:()=>Boolean(room),
  room:()=>room,id:()=>id,onSnapshot:cb=>{handle=cb},resetSequence:()=>{const r=reset;reset=false;return r}}
}
