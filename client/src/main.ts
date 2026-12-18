import * as T from 'three'
import { facility, spawn, type MovementInput } from '../../shared/src/facility'
import { createPlayer } from '../../shared/src/physics'
import { SIM_STEP, type Controls } from '../../shared/src/protocol'
import { bindOnline } from './online'
import './style.css'
const viewport=document.querySelector<HTMLElement>('#viewport')!, overlay=document.querySelector<HTMLElement>('#overlay')!, hud=document.querySelector<HTMLElement>('#hud')!, play=document.querySelector<HTMLButtonElement>('#play')!, notice=document.querySelector<HTMLElement>('#notice')!, sensitivity=document.querySelector<HTMLInputElement>('#sensitivity')!
async function init() {
 const renderer=new T.WebGLRenderer({antialias:true})
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
 renderer.toneMapping=T.ACESFilmicToneMapping
 viewport.append(renderer.domElement)
 const s=new T.Scene(), camera=new T.PerspectiveCamera(70,1,.05,100)
 s.background=new T.Color(0x1f2c30);s.fog=new T.FogExp2(0x1f2c30,.024)
 s.add(new T.HemisphereLight(0xb2d4e5,0x45443f,2.3))
 const key=new T.DirectionalLight(0xffd3a1,2);key.position.set(3,8,7);s.add(key)
 const mats={concrete:new T.MeshStandardMaterial({color:0x626665,roughness:.92}),steel:new T.MeshStandardMaterial({color:0x314950,metalness:.37,roughness:.66}),crate:new T.MeshStandardMaterial({color:0x746144,roughness:.82})}
 const warm=new T.MeshStandardMaterial({color:0xe8a655,emissive:0xff983b,emissiveIntensity:1.45})
 const stripe=new T.MeshStandardMaterial({color:0xa87b40,roughness:.87})
 function box(x:number,y:number,z:number,w:number,h:number,d:number,material:T.Material) {
  const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);s.add(m)
 }
 for(const b of facility)box(b.x,b.y,b.z,b.w,b.h,b.d,mats[b.material])
 for(const x of [-12,-6,6,12]){
  for(const z of [-19.65,19.65]){box(x,3,z,1.3,.12,.1,warm);box(x,.013,z/2,.10,.025,2.4,stripe)}
 }
 for (let z=-17;z<18;z+=2.5) box(0,.015,z,.11,.028,1.1,stripe)
 const player=await createPlayer()
 const keys=new Set<string>();let active=false,yaw=0,pitch=0,last=performance.now(),acc=0,eye=0.65,drag=false
 const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
 resize();addEventListener('resize',resize)
 let seq=0, inMatch=false, holding:Controls[]=[]
 const peers=new Map<string,{mesh:T.Mesh;target:T.Vector3}>()
 const meshGeo=new T.CapsuleGeometry(.29,1,5,10)
 const meshMat=new T.MeshStandardMaterial({color:0xdb9b59,emissive:0x40230c,roughness:.65})
 const online=bindOnline(()=>{
  if(!active) {
   play.disabled=online.isSeated()&&!online.isLive()
   play.textContent=online.isLive()?'Enter match':online.isSeated()?'Waiting for host':'Enter training yard'
  }
 })
 online.onSnapshot(v=>{
  if(online.resetSequence()){seq=0;holding=[]}
  const me=v.players.find(x=>x.id===online.id())
  if(me){
   holding=holding.filter(i=>i.seq>me.seq);player.restore(me.state)
   for(const i of holding)player.tick(i,SIM_STEP)
  }
  const ids=new Set(v.players.filter(x=>x.id!==online.id()).map(x=>x.id))
  for(const [id,p] of peers)if(!ids.has(id)){s.remove(p.mesh);peers.delete(id)}
  const remote:Record<string,number>={}
  for(const other of v.players){
   if(other.id===online.id())continue
   const {x,y,z}=other.state
   remote[other.id]=z
   let p=peers.get(other.id)
   if(!p){const mesh=new T.Mesh(meshGeo,meshMat);mesh.position.set(x,y,z);s.add(mesh);p={mesh,target:new T.Vector3()};peers.set(other.id,p)}
   p.target.set(x,y,z)
  }
  viewport.dataset.peers=JSON.stringify(remote)
 })
 const pause=()=>{active=false;keys.clear();overlay.hidden=false;hud.hidden=true;play.textContent=inMatch?'Resume match':'Resume training'}
 function look(dx:number,dy:number){const ratio=Number(sensitivity.value)*.00046;yaw-=dx*ratio;pitch=T.MathUtils.clamp(pitch-dy*ratio,-1.51,1.51)}
 play.addEventListener('click',()=>{
  inMatch=online.isLive();active=true;overlay.hidden=true;hud.hidden=false;renderer.domElement.focus()
  try{const lock=renderer.domElement.requestPointerLock?.();lock?.catch(()=>{hud.dataset.look='drag';document.querySelector('#controls')!.textContent='WASD · DRAG TO LOOK · SHIFT · SPACE · C · ESC'})}catch{hud.dataset.look='drag'}
 })
 renderer.domElement.tabIndex=0
 renderer.domElement.addEventListener('pointerdown',()=>{drag=true})
 addEventListener('pointerup',()=>{drag=false})
 document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement===renderer.domElement)hud.dataset.look='locked';else if(hud.dataset.look==='locked')pause()})
 addEventListener('keydown',e=>{if(e.code==='Escape'&&active){pause();return}if(active&&['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();if(active)keys.add(e.code)})
 addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>keys.clear())
 document.addEventListener('mousemove',e=>{if(active&&(document.pointerLockElement===renderer.domElement||drag))look(e.movementX,e.movementY)})
 const pressed=(...codes:string[])=>codes.some(c=>keys.has(c))
 play.disabled=false;play.textContent='Enter training yard';notice.textContent='Enter solo training or join a private multiplayer room.'
 viewport.dataset.state='ready';camera.rotation.order='YXZ'
 renderer.setAnimationLoop(now=>{
  const dt=Math.min(.08,(now-last)/1000);last=now
  if(active){
   acc+=Math.max(0,dt)
   if(pressed('ArrowLeft','ArrowRight'))yaw+=(Number(pressed('ArrowLeft'))-Number(pressed('ArrowRight')))*dt*1.45
   const input:MovementInput={strafe:Number(pressed('KeyD'))-Number(pressed('KeyA')),forward:Number(pressed('KeyW','ArrowUp'))-Number(pressed('KeyS','ArrowDown')),sprint:pressed('ShiftLeft','ShiftRight'),crouch:pressed('KeyC','ControlLeft'),jump:pressed('Space'),yaw}
   const step=inMatch?SIM_STEP:1/60
   while(acc>=step){
    if(!inMatch)player.tick(input,step)
    else if(online.isConnected()){
     if(online.resetSequence()){seq=0;holding=[]}
     const frame:Controls={...input,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),seq:++seq}
     player.tick(frame,step);holding.push(frame);holding=holding.slice(-16);online.enter(frame)
    }
    acc-=step
   }
   eye=T.MathUtils.lerp(eye,input.crouch?.26:.65,Math.min(1,dt*12))
  }else acc=0
  for (const p of peers.values())p.mesh.position.lerp(p.target,Math.min(1,dt*15))
  const p=active||inMatch||play.textContent==='Resume training'?player.position():spawn
  camera.position.set(p.x,p.y+eye,p.z)
  camera.rotation.set(pitch,yaw,0)
  viewport.dataset.x=p.x.toFixed(3);viewport.dataset.y=p.y.toFixed(3);viewport.dataset.z=p.z.toFixed(3)
  renderer.render(s,camera)
 })
}
init().catch(err=>{console.error(err);notice.textContent='This prototype needs WebGL 2 and a modern desktop browser.';play.textContent='3D unavailable'})
