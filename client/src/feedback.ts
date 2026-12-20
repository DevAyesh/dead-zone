import * as T from 'three'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'
import {itemLabels,surfaceDistance,tuning,type Item} from '../../shared/src/combat'
import type {DeathmatchView} from '../../shared/src/deathmatch'
import {deathmatchFacility} from '../../shared/src/deathmatch-map'

type Peer={mesh:T.Group;target:T.Vector3}
const colors={blood:0xaf1429,metal:0xffca68,armor:0x69efff}

export function createFeedback(scene:T.Scene,viewport:HTMLElement,hud:HTMLElement){
 const feed=hud.querySelector<HTMLElement>('#kill-feed')!
 const dealt=hud.querySelector<HTMLElement>('#damage-dealt')!
 const taken=hud.querySelector<HTMLElement>('#damage-taken')!
 const bodies=new Map<T.Group,{life:number;mixer?:T.AnimationMixer}>()
 const cube=new T.BoxGeometry(1,1,1)
 const fragments=new T.InstancedMesh(cube,new T.MeshBasicMaterial({toneMapped:false}),128)
 fragments.frustumCulled=false;fragments.count=0;scene.add(fragments)
 const pool=Array.from({length:128},()=>({pos:new T.Vector3(),velocity:new T.Vector3(),life:0,color:new T.Color()}))
 const matrix=new T.Matrix4()
 let cursor=0,lastHit=0,hitTime=0,hurtTime=0,burst=0
 const tracer=new T.Mesh(cube,new T.MeshBasicMaterial({color:0xffdf90,transparent:true,opacity:.72,toneMapped:false}))
 tracer.visible=false;scene.add(tracer)
 function spray(origin:T.Vector3,kind:keyof typeof colors){
  for(let i=0;i<12;i++){
   const p=pool[cursor++%pool.length]
   p.pos.copy(origin);p.color.setHex(colors[kind])
   p.life=.22+Math.random()*.22
   p.velocity.set(Math.random()*4-2,Math.random()*3,Math.random()*4-2)
  }
 }
 function fire(camera:T.PerspectiveCamera,weapon:Item,annex:boolean,scoped:boolean,flash:boolean){
  if(!tuning[weapon].capacity)return
  const dir=camera.getWorldDirection(new T.Vector3())
  const distance=surfaceDistance(camera.position,dir,annex?deathmatchFacility:undefined)
  const end=camera.position.clone().addScaledVector(dir,Math.min(distance,tuning[weapon].reach))
  if(distance<tuning[weapon].reach&&hitTime<=0)spray(end,'metal')
  const start=camera.localToWorld(new T.Vector3(scoped?.03:.13,scoped?-.05:-.09,-.65))
  tracer.position.lerpVectors(start,end,.5)
  tracer.scale.set(.009,.009,start.distanceTo(end))
  tracer.lookAt(end);tracer.visible=true
  burst=.075;if(flash)hud.classList.add('firing')
 }
 function fallen(root:T.Group,asset:GLTF|undefined,reduced:boolean){
  const skin=root.children.find(child=>child instanceof T.Group)
  const clip=asset?.animations.find(a=>a.name==='Death')
  let mixer:T.AnimationMixer|undefined
  if(skin&&clip){
   for(const child of root.children)child.visible=child===skin
   mixer=new T.AnimationMixer(skin)
   const action=mixer.clipAction(clip)
   action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true
   action.setDuration(1).play();mixer.update(reduced?1:0)
  }else{
   root.rotation.x=Math.PI/2;root.position.y=.29
  }
  bodies.set(root,{life:2.8,mixer})
  viewport.dataset.bodies=String(bodies.size)
 }
 function confirm(damage:number,lethal:boolean,armor:boolean){
  dealt.textContent=damage+(lethal?' DMG · Kill':armor?' ARM':' DMG')
  dealt.dataset.kind=lethal?'kill':armor?'armor':'hit'
  hitTime=lethal?1.3:.55
 }
 function incoming(hp:number,armor:number){
  taken.textContent=[hp>0?'−'+hp+' HP':'',armor>0?'−'+armor+' ARM':''].filter(Boolean).join('  ')
  hud.classList.toggle('bleeding',hp>0)
  hurtTime=.65
 }
 function read(dm:DeathmatchView,me:string,peers:Map<string,Peer>,asset:GLTF|undefined,active:boolean,reduced:boolean){
  const name=(id:string)=>dm.rows.find(row=>row.id===id)?.nickname??'Player'
  for(const hit of dm.hits){
   if(hit.id<=lastHit)continue
   lastHit=hit.id
   if(!active)continue
   const peer=peers.get(hit.victim)
   if(peer){
    if(!reduced)spray(peer.target.clone().add(new T.Vector3(0,.42,0)),hit.blood?'blood':'armor')
    if(hit.lethal)fallen(peer.mesh,asset,reduced)
   }
   if(hit.attacker===me)confirm(hit.damage,hit.lethal,!hit.blood)
   if(hit.lethal){
    const line=document.createElement('li')
    line.textContent=name(hit.attacker)+' eliminated '+name(hit.victim)+' · '+itemLabels[hit.weapon]
    line.dataset.own=hit.attacker===me?'kill':hit.victim===me?'death':'other'
    line.dataset.until=String(performance.now()+4500)
    feed.prepend(line)
    if(feed.childElementCount>3)feed.lastElementChild?.remove()
   }
  }
 }
 function frame(dt:number){
  hitTime-=dt;hurtTime-=dt;burst-=dt
  if(hitTime<=0&&dealt.textContent)dealt.textContent=''
  if(hurtTime<=0&&taken.textContent){taken.textContent='';hud.classList.remove('bleeding')}
  if(burst<=0&&tracer.visible){tracer.visible=false;hud.classList.remove('firing')}
  while(feed.lastElementChild&&Number(feed.lastElementChild.getAttribute('data-until'))<=performance.now())feed.lastElementChild.remove()
  for(const [mesh,body] of bodies){
   body.mixer?.update(dt)
   if((body.life-=dt)<=0){
    scene.remove(mesh);bodies.delete(mesh);viewport.dataset.bodies=String(bodies.size)
   }
  }
  fragments.count=0
  for(const p of pool){
   if(p.life<=0)continue
   p.life-=dt;p.velocity.y-=dt*10;p.pos.addScaledVector(p.velocity,dt)
   const size=Math.max(0,p.life)*.15
   fragments.setMatrixAt(fragments.count,matrix.makeScale(size,size,size).setPosition(p.pos))
   fragments.setColorAt(fragments.count++,p.color)
  }
  if(fragments.count){
   fragments.instanceMatrix.needsUpdate=true
   if(fragments.instanceColor)fragments.instanceColor.needsUpdate=true
  }
 }
 function reset(){
  lastHit=hitTime=hurtTime=burst=0
  feed.replaceChildren()
  for(const p of pool)p.life=0
  for(const b of bodies.values())b.life=0
  frame(0)
 }
 return {reset,frame,fire,read,confirm,incoming,retained:(mesh:T.Group)=>bodies.has(mesh)}
}
