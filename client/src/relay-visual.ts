import {createStride} from './stride'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { SECURITY_ALERT_TICKS,type RelaySecurityView } from '../../shared/src/relay-security'

type Cue='security-alert'|'security-release'
const base=import.meta.env.BASE_URL+'relay/'

export function mountRelaySecurity(scene:T.Scene,status:HTMLElement,cue:(event:Cue)=>void){
 const root=new T.Group();root.visible=false;scene.add(root)
 const weapon=new T.Group();root.add(weapon)
 let stride:ReturnType<typeof createStride>|undefined,lastZ=0
 let model:T.Object3D|undefined,mixer:T.AnimationMixer|undefined,action:T.AnimationAction|undefined
 let wrist:T.Object3D|undefined,current:RelaySecurityView|undefined,played='',lastShot=0,rel=0,notice=0,fired=false
 const label=document.createElement('span');label.className='security-label'
 const meter=document.createElement('span');meter.className='security-meter';meter.setAttribute('aria-hidden','true')
 status.append(label,meter)
 const actions=new Map<string,T.AnimationAction>()
 const grip=new T.Vector3()
 const spark=new T.Mesh(new T.OctahedronGeometry(.09),new T.MeshBasicMaterial({color:0xffca7e}))
 spark.position.z=.34;weapon.add(spark);spark.visible=false
 const loader=new GLTFLoader()
 let started=false
 function load(){
  if(started)return;started=true
  Promise.all([loader.loadAsync(base+'security-worker.glb'),loader.loadAsync(base+'security-blaster.glb')]).then(([guard,blaster])=>{
   model=guard.scene;stride=createStride(model)
   model.traverse(n=>{
    if(!(n instanceof T.Mesh))return
    n.castShadow=true;n.receiveShadow=true
    for(const material of Array.isArray(n.material)?n.material:[n.material]){
     if(!(material instanceof T.MeshStandardMaterial))continue
     if(material.name==='Worker_Yellow')material.color.setHex(0xb59a55)
     if(material.name==='Worker_Vest')material.color.setHex(0x46524f)
    }
   })
   root.add(model);mixer=new T.AnimationMixer(model)
   for(const clip of guard.animations)actions.set(clip.name,mixer.clipAction(clip))
   wrist=model.getObjectByName('WristR')??model.getObjectByName('Wrist.R')
   for(const n of blaster.scene.children){
    if(!(n instanceof T.Mesh))continue
    // Drop the bright kit palette for a muted fictional Foundry prop.
    n.material=new T.MeshStandardMaterial({color:0x303638,roughness:.65,metalness:.4})
   }
   const accent=new T.Mesh(new T.BoxGeometry(.055,.039,.19),new T.MeshStandardMaterial({color:0xc88c43,roughness:.7}))
   accent.position.set(.093,.06,.035)
   blaster.scene.add(accent);weapon.add(blaster.scene);played=''
   status.dataset.assets='ready'
  }).catch(()=>{
   status.dataset.assets='fallback'
   const fallback=new T.Mesh(new T.CapsuleGeometry(.24,1.12,4,6),new T.MeshStandardMaterial({color:0x465257}))
   fallback.position.y=.82; root.add(fallback)
  })
 }
 function show(view:RelaySecurityView|undefined,audible:boolean){
  if(!view){root.visible=false;spark.visible=false;weapon.visible=false;current=undefined;lastShot=0;rel=0;notice=0;fired=false;delete status.dataset.focus;delete status.dataset.phase;delete status.dataset.shot;status.hidden=true;return}
  load()
  const previous=current
  root.visible=true;root.position.set(view.x,0,view.z);weapon.visible=view.phase!=='offline'
  if(!previous){root.rotation.y=view.yaw;lastZ=view.z}
  if(view.phase==='warning'&&view.focused&&previous?.phase!=='warning'&&audible)cue('security-alert')
  if(view.phase==='recover'&&previous?.phase==='warning'){notice=.75;fired=!!view.shot}
  if(view.phase==='warning')meter.style.setProperty('--charge',String(1-view.warning/SECURITY_ALERT_TICKS))
  if(view.shot&&view.shot.id>lastShot){
   lastShot=view.shot.id
   // First snapshot after joining is a baseline, never replay its old cue.
   if(previous){rel=.23;if(audible)cue('security-release');status.dataset.shot=String(lastShot)}
  }
  current=view;status.dataset.phase=view.phase;status.dataset.focus=String(view.focused)
 }
 function frame(dt:number,reducedMotion:boolean){
  if(!current)return
  const phase=current.phase
  const turn=Math.atan2(Math.sin(current.yaw-root.rotation.y),Math.cos(current.yaw-root.rotation.y))
  root.rotation.y+=turn*Math.min(1,dt*13)
  const text=phase==='warning'?(current.focused?'GUARD AIMING AT YOU':'GUARD AIMING AT TEAMMATE'):
   (phase==='recover'&&notice>0?(fired||rel>0?'GUARD FIRED':'GUARD LOST SIGHT'):'')
  status.hidden=!text
  meter.hidden=phase!=='warning'
  if(label.textContent!==text)label.textContent=text
  notice=Math.max(0,notice-dt)
  const name=phase==='offline'?'Death':rel>0?'Gun_Shoot':phase==='warning'?'Idle_Gun_Pointing':'Idle_Gun'
  if(name!==played){
   played=name;const next=actions.get(name)
   if(next){
    if(action!==next)action?.fadeOut(.10)
    next.reset().setEffectiveWeight(1).fadeIn(.10).play()
    if(name==='Death'||name==='Gun_Shoot'){next.setLoop(T.LoopOnce,1);next.clampWhenFinished=true}
    action=next
   }
  }
  stride?.(Math.abs(root.position.z-lastZ),dt,()=>mixer?.update(reducedMotion&&name==='Idle_Gun'?0:dt))
  lastZ=root.position.z
  root.updateMatrixWorld(true)
  if(wrist){wrist.getWorldPosition(grip);root.worldToLocal(grip);weapon.position.set(grip.x,grip.y+.02,grip.z+.14)}
  else weapon.position.set(.23,1.07,.32)
  spark.visible=rel>.10&&!reducedMotion
  rel=Math.max(0,rel-dt)
 }
 return {show,frame}
}
