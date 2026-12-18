import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { facility, landmarks } from '../../shared/src/facility'
const mineral=0x3e5660, ink=0x1c2b33
export function stageFacility(scene:T.Object3D) {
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
 // Inset ribs, door surrounds and the freight decks above the side lanes.
 const zinc=new T.MeshPhongMaterial({color:0x65777c})
 const rust=new T.MeshPhongMaterial({color:0x90442a})
 const lamp=new T.MeshBasicMaterial({color:0xffecd0,toneMapped:false})
 const bloom=document.createElement('canvas');bloom.width=bloom.height=128
 const brush=bloom.getContext('2d')!
 const glow=brush.createRadialGradient(64,64,0,64,64,64)
 glow.addColorStop(0,'#fff8cd');glow.addColorStop(.12,'#ffac5555');glow.addColorStop(1,'#ff760000')
 brush.fillStyle=glow;brush.fillRect(0,0,128,128)
 const aura=new T.SpriteMaterial({map:new T.CanvasTexture(bloom),blending:T.AdditiveBlending,transparent:true,depthWrite:false})
 function light(x:number,y:number,z:number,size:number){
  const sprite=new T.Sprite(aura)
  sprite.scale.set(size,size,1);sprite.position.set(x,y,z)
  decorated.add(sprite)
 }
 function pipe(x:number,y:number,z:number,radius:number,len:number,mat:T.Material,horizontal=false){
  const tube=new T.Mesh(new T.CylinderGeometry(radius,radius*1.03,len,16),mat)
  if(horizontal)tube.rotation.z=Math.PI/2
  tube.position.set(x,y,z);tube.castShadow=true;tube.receiveShadow=true;decorated.add(tube)
 }
 for(const side of [-1,1]){
  const cx=side<0?-12:11
  for(let x=cx-6;x<=cx+6;x+=3){
   box(beam,x,1.72,2.28,.16,3.44,.17)
   box(zinc,x,1.72,2.38,.07,3.44,.035)
   box(beam,x,.4,2.35,.24,.8,.19)
   box(ochre,x,.6,2.46,.23,.19,.03)
  }
  box(beam,cx,.26,2.28,12,.52,.11)
  box(ochre,cx,.55,2.35,12,.065,.03)
  box(beam,cx,3.39,2.26,12.16,.18,.32)
  for(const h of [4.56,4.96])box(ochre,cx,h,1.98,11.5,.045,.05)
  for(let x=cx-5.7;x<cx+6;x+=1.27)box(zinc,x,4.59,1.98,.045,.83,.05)
  for(const x of [cx-3.75,cx+3.75]){
   box(beam,x,3.16,2.49,1.3,.22,.26)
   box(lamp,x,3.1,2.63,1.12,.085,.025)
   light(x,3.08,2.69,2.6)
  }
  // Service tanks and exhausts sit completely outside the playable boundary.
  for(const z of [-13,4,17]){
   const x=side*22
   pipe(x,4,z,3.5,8,surface)
   for(const h of [4.35,7.75,8.05])pipe(x,h,z,3.58,.17,beam)
   pipe(x,9.2,z,.86,2.4,rust)
   for(let i=-3;i<=3;i++)box(zinc,x-side*3.52,5.5,z+i*.39,.1,6,.075)
  }
  for(const z of [-23,23]){
   const x=side*12
   box(beam,x,3.25,z,15,6.5,4)
   box(surface,x,6.65,z,15.4,.34,4.4)
   for(let i=-6;i<=6;i++){
    box(zinc,x+i,5.27,z-Math.sign(z)*2.04,.88,1.05,.1)
    box(i%3===0?luminous:beam,x+i,5.27,z-Math.sign(z)*2.11,.77,.9,.08)
   }
  }
  const x=side*4.4
  box(beam,x,2.9,-19.4,.18,5.8,.18)
  box(beam,x,5.7,-19.4,1.55,.65,.15)
  for(const t of [-.53,0,.53])box(lamp,x+t,5.7,-19.3,.41,.47,.04)
  light(x,5.7,-19.18,3.3)
  for(const z of [-7,10]){
   const path=new T.CatmullRomCurve3([
    new T.Vector3(side*17,7,z),new T.Vector3(side*10,5.15,z+.5),
    new T.Vector3(side*3,6.1,z),new T.Vector3(-side*17,7,z-2)
   ])
   decorated.add(new T.Mesh(new T.TubeGeometry(path,34,.028,5,false),beam))
  }
 }
 for(const b of facility.filter(b=>b.material==='crate'&&b.w>2)){
  for(const side of [-1,1]){
   for(const h of [.11,1.22]){
    box(beam,b.x,h,b.z+side*1.04,2.34,.17,.075)
    box(beam,b.x+side*1.14,h,b.z,.075,.17,2.15)
   }
   for(const dx of [-.97,-.5,.5,.97]){
    box(beam,b.x+dx,.66,b.z+side*1.05,.105,1.32,.1)
    box(beam,b.x+side*1.15,.66,b.z+dx,.1,1.32,.105)
   }
   box(beam,b.x+side*.5,1.31,b.z,.115,.07,2.12)
  }
 }
 for(const h of [4.03,4.54])pipe(0,h,-5.5,.23,35,h===4.03?rust:zinc,true)
 for(let x=-16;x<=16;x+=2){
  box(beam,x,4.28,-5.5,.13,1.14,.59)
  box(ochre,x,4.69,-5.18,.12,.13,.05)
 }
 for(const side of [-1,1]){
  box(beam,side*2.56,4.11,3.43,.16,1.3,.23)
  box(zinc,side*2.56,4.1,3.56,.065,1.3,.04)
  box(beam,side*2.88,2.7,3.75,.46,.73,.22)
  box(luminous,side*2.88,2.7,3.87,.19,.59,.04)
  light(side*2.88,2.7,3.95,2.2)
 }
 box(beam,0,4.81,3.45,5.45,.16,.54)
 box(lamp,0,3.28,3.81,1.78,.07,.014)
 light(0,3.22,3.9,2.8)
 const matrix=new T.Matrix4(), quat=new T.Quaternion()
 for(const [m,parts] of groups){
  const batch=new T.InstancedMesh(geo,m,parts.length)
  for(const [i,p] of parts.entries())batch.setMatrixAt(i,matrix.compose(new T.Vector3(...p.pos),quat,new T.Vector3(...p.scale)))
  batch.castShadow=true;batch.receiveShadow=true;batch.instanceMatrix.needsUpdate=true;decorated.add(batch)
 }
 function sign(text:string,subtitle:string,x:number,y:number,z:number,width:number,tint='#e9b56f') {
  const sheet=document.createElement('canvas');sheet.width=640;sheet.height=192
  const ctx=sheet.getContext('2d')!
  ctx.fillStyle='#111c22';ctx.fillRect(0,0,640,192);ctx.strokeStyle=tint;ctx.lineWidth=7;ctx.strokeRect(12,12,616,168)
  ctx.fillStyle=tint;ctx.fillRect(22,22,15,148)
  ctx.font='900 76px sans-serif';ctx.fillText(text,58,95,540)
  ctx.font='bold 24px monospace';ctx.fillStyle='#ddd5bf';ctx.fillText(subtitle,60,139)
  const tex=new T.CanvasTexture(sheet);tex.colorSpace=T.SRGBColorSpace
  const m=new T.Mesh(new T.PlaneGeometry(width,width*.30),new T.MeshBasicMaterial({map:tex}))
  m.position.set(x,y,z);decorated.add(m)
 }
 sign('FOUNDRY 07','NORTH LOADING / SERVICE ACCESS',0,4.16,3.74,4.8)
 sign('RELAY','SECTOR CONTROL',-7.5,2.31,2.49,2.48)
 sign('SUPPLY','FIELD EQUIPMENT',6.5,2.31,2.49,2.48)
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
   const model=source.clone(true);model.traverse(o=>{o.castShadow=true;o.receiveShadow=true});model.position.set(placement.x,0,placement.z);props.add(model)
  }
  return 'ready' as const
 }).catch(()=> 'unavailable' as const)
 return {load,dispose(){active=false;scene.remove(decorated)}}
}

