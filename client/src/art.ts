import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { landmarks } from '../../shared/src/facility'
const mineral=0x3e5660, ink=0x1c2b33
export function stageFacility(scene:T.Scene) {
 const decorated=new T.Group();decorated.name='Foundry 07 — visual layer';scene.add(decorated)
 const geo=new T.BoxGeometry(1,1,1)
 const surface=new T.MeshStandardMaterial({color:mineral,roughness:.83,metalness:.26})
 const beam=new T.MeshStandardMaterial({color:ink,roughness:.73,metalness:.31})
 const ochre=new T.MeshStandardMaterial({color:0xb6874b,roughness:.73})
 const luminous=new T.MeshStandardMaterial({color:0xffbc77,emissive:0xdf6226,emissiveIntensity:1.35})
 const cool=new T.MeshStandardMaterial({color:0x7cbdaf,emissive:0x1d8169,emissiveIntensity:.65})
 const groups=new Map<T.Material,{pos:[number,number,number];scale:[number,number,number]}[]>()
 function box(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
  let a=groups.get(m);if(!a){a=[];groups.set(m,a)}a.push({pos:[x,y,z],scale:[w,h,d]})
 }
 for(const sign of [-1,1]){
  for(let z=-18;z<=18;z+=3){
   box(beam,sign*17.64,1.93,z,.26,3.85,.25)
   box(surface,sign*17.61,3.66,z,.18,.58,.78)
  }
  for(const z of [-19.59,19.59]){
   for(let x=-16;x<=16;x+=4)box(beam,x,1.97,z,.30,3.91,.27)
   box(surface,0,.31,z,35.1,.54,.11)
   box(beam,0,3.69,z,35.1,.27,.20)
  }
  // Roof canopies are above the shared collision envelope, leaving the
  // two central corridors and the outdoor lane unobstructed.
  for(let z=-17;z<=-1;z+=4){
   box(surface,sign*11.82,4.31,z,10.9,.15,3.98)
   box(beam,sign*11.82,4.10,z,10.95,.24,.18)
   box(luminous,sign*9.9,4.08,z,1.3,.073,.11)
  }
  for(let z=0;z<=16;z+=2)box(ochre,sign*5.54,.01,z,.13,.012,1.38)
  for(let z=-10;z<=12;z+=4){
   box(beam,sign*17.40,2.97,z,.14,.17,3.84)
   box(ochre,sign*17.34,2.97,z,.025,.039,3.79)
  }
  for(let i=0;i<8;i++){
   const a=(i-3.5)*.33
   box(i%2?ochre:beam,13+a,.028,-15.78,.28,.012,.22)
  }
 }
 box(cool,13,2.78,-18.82,1.48,.08,.15)
 box(luminous,0,3.72,-19.61,2,.095,.08)
 const matrix=new T.Matrix4(), quat=new T.Quaternion()
 for(const [m,parts] of groups){
  const batch=new T.InstancedMesh(geo,m,parts.length)
  for(const [i,p] of parts.entries())batch.setMatrixAt(i,matrix.compose(new T.Vector3(...p.pos),quat,new T.Vector3(...p.scale)))
  batch.instanceMatrix.needsUpdate=true;decorated.add(batch)
 }
 function sign(text:string,subtitle:string,x:number,y:number,z:number,width:number,tint='#e9b56f') {
  const sheet=document.createElement('canvas');sheet.width=640;sheet.height=192
  const ctx=sheet.getContext('2d')!
  ctx.fillStyle='#111c22';ctx.fillRect(0,0,640,192);ctx.strokeStyle=tint;ctx.lineWidth=7;ctx.strokeRect(12,12,616,168)
  ctx.fillStyle=tint;ctx.fillRect(22,22,15,148)
  ctx.font='bold 57px system-ui';ctx.fillText(text,58,89)
  ctx.font='bold 25px monospace';ctx.fillStyle='#ddd5bf';ctx.fillText(subtitle,60,139)
  const tex=new T.CanvasTexture(sheet);tex.colorSpace=T.SRGBColorSpace
  const m=new T.Mesh(new T.PlaneGeometry(width,width*.30),new T.MeshBasicMaterial({map:tex}))
  m.position.set(x,y,z);decorated.add(m)
 }
 sign('FOUNDRY 07','NORTH LOADING / SERVICE ACCESS',0,4.28,3.74,4.3)
 sign('RELAY','SECTOR CONTROL',-8,2.76,2.28,2.25)
 sign('EXTRACT','GREEN ZONE / EAST EXIT',13,2.81,-19.60,2.15,'#7fe6bc')
 for(const [x,y,z,color,intensity] of [[0,3.37,3.43,0xff853a,13],[-9,3.0,-6,0xf47c42,6],[13,2.6,-16,0x47efbc,12]] as const){
  const l=new T.PointLight(color,intensity,11,1.8);l.position.set(x,y,z);decorated.add(l)
 }
 const props=new T.Group();props.name='Original GLB props';decorated.add(props)
 let active=true
 const load=new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/deadzone-industrial.glb').then(asset=>{
  if(!active)return 'unloaded' as const
  for(const placement of Object.values(landmarks)){
   const source=asset.scene.getObjectByName(placement.asset)
   if(!source)throw new Error('Missing landmark '+placement.asset)
   const model=source.clone(true);model.position.set(placement.x,0,placement.z);props.add(model)
  }
  return 'ready' as const
 }).catch(()=> 'unavailable' as const)
 return {load,dispose(){active=false;scene.remove(decorated)}}
}

