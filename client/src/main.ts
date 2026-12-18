import * as T from 'three'
import { facility, spawn, type MovementInput } from '../../shared/src/facility'
import { createPlayer } from './player'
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
 const pause=()=>{active=false;keys.clear();overlay.hidden=false;hud.hidden=true;play.textContent='Resume training'}
 function look(dx:number,dy:number){const ratio=Number(sensitivity.value)*.00046;yaw-=dx*ratio;pitch=T.MathUtils.clamp(pitch-dy*ratio,-1.51,1.51)}
 play.addEventListener('click',()=>{
  active=true;overlay.hidden=true;hud.hidden=false;renderer.domElement.focus()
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
 play.disabled=false;play.textContent='Enter training yard';notice.textContent='Solo movement prototype. Multiplayer is not enabled yet.'
 viewport.dataset.state='ready';camera.rotation.order='YXZ'
 renderer.setAnimationLoop(now=>{
  const dt=Math.min(.08,(now-last)/1000);last=now
  if(active){
   acc+=Math.max(0,dt)
   if(pressed('ArrowLeft','ArrowRight'))yaw+=(Number(pressed('ArrowLeft'))-Number(pressed('ArrowRight')))*dt*1.45
   const input:MovementInput={strafe:Number(pressed('KeyD'))-Number(pressed('KeyA')),forward:Number(pressed('KeyW','ArrowUp'))-Number(pressed('KeyS','ArrowDown')),sprint:pressed('ShiftLeft','ShiftRight'),crouch:pressed('KeyC','ControlLeft'),jump:pressed('Space'),yaw}
   while(acc>=1/60){player.tick(input,1/60);acc-=1/60}
   eye=T.MathUtils.lerp(eye,input.crouch?.26:.65,Math.min(1,dt*12))
  }else acc=0
  const p=active||play.textContent==='Resume training'?player.position():spawn
  camera.position.set(p.x,p.y+eye,p.z)
  camera.rotation.set(pitch,yaw,0)
  viewport.dataset.x=p.x.toFixed(3);viewport.dataset.y=p.y.toFixed(3);viewport.dataset.z=p.z.toFixed(3)
  renderer.render(s,camera)
 })
}
init().catch(err=>{console.error(err);notice.textContent='This prototype needs WebGL 2 and a modern desktop browser.';play.textContent='3D unavailable'})
