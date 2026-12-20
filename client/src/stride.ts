import * as T from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'

// The worker rig ships with standing clips only. Layer steps over the clip,
// restoring each bone before the mixer samples the following frame.
export function createStride(model:T.Object3D){
 const legs=['L','R'].map(side=>{
  const joint=(name:string)=>model.getObjectByName(name+side)??model.getObjectByName(name+'.'+side)
  const hip=joint('UpperLeg'),knee=joint('LowerLeg'),foot=joint('Foot')
  if(!hip||!knee||!foot?.parent)return
  return {hip,knee,foot,parent:foot.parent,upper:hip.quaternion.clone(),lower:knee.quaternion.clone(),base:foot.position.clone()}
 })
 const axis=new T.Vector3(),rotation=new T.Quaternion(),ankle=new T.Vector3()
 let phase=0,weight=0
 return (distance:number,dt:number,sample:()=>void)=>{
  for(const leg of legs)if(leg){
   leg.hip.quaternion.copy(leg.upper)
   leg.knee.quaternion.copy(leg.lower)
   leg.foot.position.copy(leg.base)
  }
  sample()
  phase+=Math.min(distance,.35)*4
  weight=T.MathUtils.damp(weight,Math.min(1,distance/Math.max(.001,dt)),14,dt)
  legs.forEach((leg,i)=>{
   if(!leg)return
   const {hip,knee,foot,parent,upper,lower,base}=leg
   upper.copy(hip.quaternion);lower.copy(knee.quaternion);base.copy(foot.position)
   if(weight<.001)return
   // Feet are siblings of the body in this rig. Preserve their offsets
   // relative to the shin while rotating around the character's lateral axis.
   knee.worldToLocal(foot.getWorldPosition(ankle))
   const step=phase+i*Math.PI
   const bend=Math.max(0,Math.cos(step))*weight*.62
   const lateral=(bone:T.Object3D)=>axis.set(1,0,0)
    .applyQuaternion(model.getWorldQuaternion(rotation))
    .applyQuaternion(bone.getWorldQuaternion(rotation).invert())
   hip.rotateOnAxis(lateral(hip),-Math.sin(step)*weight*.42-bend*.5)
   knee.rotateOnAxis(lateral(knee),bend)
   foot.position.copy(parent.worldToLocal(knee.localToWorld(ankle)))
  })
 }
}

const barrel=new T.BoxGeometry(.085,.105,.52)
const metal=new T.MeshStandardMaterial({color:0x263137,roughness:.58})
const flare=new T.OctahedronGeometry(.095)
const light=new T.MeshBasicMaterial({color:0xffca7e})

export function animatePeer(root:T.Group,asset:GLTF){
 const skin=clone(asset.scene)
 skin.position.y=-.83
 const gun=new T.Mesh(barrel,metal),spark=new T.Mesh(flare,light)
 spark.position.z=.34;spark.visible=false;gun.add(spark)
 root.add(skin,gun)
 const wrist=skin.getObjectByName('WristR')??skin.getObjectByName('Wrist.R')
 const mixer=new T.AnimationMixer(skin)
 const pose=asset.animations.find(c=>c.name==='Idle_Gun_Pointing')
 if(pose)mixer.clipAction(pose).play()
 const stride=createStride(skin)
 let release=0
 return (distance:number,dt:number,fired:boolean,reduced:boolean)=>{
  if(fired)release=.12
  stride(distance,dt,()=>mixer.update(dt))
  if(wrist){
   wrist.getWorldPosition(gun.position)
   root.worldToLocal(gun.position)
   gun.position.z+=.18
  }else gun.position.set(.2,.42,.46)
  gun.rotation.x=-release
  spark.visible=release>0&&!reduced
  release=Math.max(0,release-dt)
 }
}
