import * as T from 'three'
import { facility, spawn, landmarks, type MovementInput } from '../../shared/src/facility'
import { createPlayer } from '../../shared/src/physics'
import { agents, tuning, defaultGear, makeRange, advanceRange, stepGear, isFire, isReload, type Item, type Gear, type Target } from '../../shared/src/combat'
import {createOperation,tickOperation,operationView,SUPPLY,EXTRACTION,type OperationView,type Operation} from '../../shared/src/operation'
import { MAX_PENDING_ACTIONS, SIM_STEP, type ActionPress, type Controls, type PlayerAction,type Difficulty,type PublicOperation,type Teammate } from '../../shared/src/protocol'
import {createSurvival,tickSurvival,waveView,type SurvivalState,type WaveView} from '../../shared/src/survival'
import { stageFacility } from './art'
import { createAudio } from './audio'
import { bindOnline } from './online'
import { defaultSettings, graphicsPresets } from './settings'
import { mountSettings } from './settings-panel'
import { bindMenuTools, mountGear } from './interface'
const viewport=document.querySelector<HTMLElement>('#viewport')!, overlay=document.querySelector<HTMLElement>('#overlay')!, hud=document.querySelector<HTMLElement>('#hud')!, play=document.querySelector<HTMLButtonElement>('#play')!, notice=document.querySelector<HTMLElement>('#notice')!
const playLabel=play.querySelector('span')!
const closeTools=bindMenuTools(overlay)
const matchMode=document.querySelector<HTMLElement>('#match-mode')!
type Session =
 | {mode:'menu'|'training'}
 | {mode:'survival';wave:SurvivalState;operation:Operation;difficulty:Difficulty}
 | {mode:'online';entered:boolean}
const finished=(op:OperationView|PublicOperation|undefined)=>op?.phase==='lost'||op?.phase==='extracted'
async function init() {
 const renderer=new T.WebGLRenderer({antialias:true})
 renderer.toneMapping=T.ACESFilmicToneMapping
 viewport.append(renderer.domElement)
 const s=new T.Scene(), camera=new T.PerspectiveCamera(70,1,.05,100)
 s.background=new T.Color(0x2b424e);s.fog=new T.FogExp2(0x2b424e,.027)
 const ambient=new T.HemisphereLight(0x9fcbe7,0x615449,2.05);s.add(ambient)
 const key=new T.DirectionalLight(0xffe3bd,1.63);key.position.set(3,8,7);s.add(key)
 const mats={concrete:new T.MeshStandardMaterial({color:0x526368,roughness:.92}),steel:new T.MeshStandardMaterial({color:0x4a6971,metalness:.37,roughness:.66}),crate:new T.MeshStandardMaterial({color:0x947757,roughness:.82})}
 const warm=new T.MeshStandardMaterial({color:0xe8a655,emissive:0xff983b,emissiveIntensity:1.45})
 const stripe=new T.MeshStandardMaterial({color:0xa87b40,roughness:.87})
 function box(x:number,y:number,z:number,w:number,h:number,d:number,material:T.Material) {
  const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);s.add(m)
 }
 let redraw=true
 const decorativeColliders=facility.filter(b=>(b.z===landmarks.portal.z&&Math.abs(b.x)===2.88)||(b.x===landmarks.supply.x&&b.z===landmarks.supply.z)||(b.x===landmarks.relay.x&&b.z===landmarks.relay.z))
 for(const b of facility)if(!decorativeColliders.includes(b))box(b.x,b.y,b.z,b.w,b.h,b.d,mats[b.material])
 const scenery=stageFacility(s)
 viewport.dataset.assets='loading'
 void scenery.load.then(state=>{
  viewport.dataset.assets=state;redraw=true
  if(state!=='ready')for(const b of decorativeColliders)box(b.x,b.y,b.z,b.w,b.h,b.d,mats[b.material])
 })
 for(const x of [-12,-6,6,12]){
  for(const z of [-19.65,19.65]){box(x,3,z,1.3,.12,.1,warm);box(x,.013,z/2,.10,.025,2.4,stripe)}
 }
 for (let z=-17;z<18;z+=2.5) box(0,.015,z,.11,.028,1.1,stripe)
 const player=await createPlayer()
 const keys=new Set<string>();let active=false,yaw=0,pitch=0,last=performance.now(),acc=0,eye=0.65,drag=false
 const resize=()=>{redraw=true;renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
 resize();addEventListener('resize',resize)
 const soundscape=createAudio()
 let preferences=defaultSettings()
 const reticle=hud.querySelector<HTMLElement>('.reticle')!
 mountSettings(next=>{
  preferences=next
  overlay.classList.toggle('reduce-motion',next.reducedMotion)
  const preset=graphicsPresets[next.quality]
  const scale=Math.min(window.devicePixelRatio||1,preset.pixelRatio)
  if(scale!==renderer.getPixelRatio())renderer.setPixelRatio(scale)
  camera.fov=next.fov;camera.updateProjectionMatrix()
  ambient.intensity=preset.ambient;key.intensity=preset.key
  reticle.hidden=!next.crosshair
  soundscape.setVolumes(next.masterVolume/100,next.sfxVolume/100)
  redraw=true
 })
 let lastWave=0,lastWavePhase='',lastHealth=100
 let held=false,gear:Gear=defaultGear(),ammoEffect=0, recoil=0,flash=0
 let range=makeRange()
 const waveStatus=document.querySelector<HTMLElement>('#wave-status')!
 let session:Session={mode:'menu'}, shownOperation:OperationView|PublicOperation|undefined
 const operationStatus=document.querySelector<HTMLElement>('#operation-status')!
 const results=document.querySelector<HTMLElement>('#results')!,resultTitle=document.querySelector<HTMLElement>('#result-title')!,resultDetails=document.querySelector<HTMLElement>('#result-details')!
 const resultButton=document.querySelector<HTMLButtonElement>('#result-close')!
 let reported=''
 const markers=new T.Group();s.add(markers);markers.visible=false
 for(const [zone,col] of [[SUPPLY,0xffce78],[EXTRACTION,0x4ce8bf],[{x:0,z:1,radius:2},0xfb8450]] as const){
  const m=new T.Mesh(new T.RingGeometry(zone.radius-.09,zone.radius,32),new T.MeshBasicMaterial({color:col,side:T.DoubleSide}))
  m.position.set(zone.x,.025,zone.z);m.rotation.x=-Math.PI/2;markers.add(m)
 }
 const pickups=new Map<string,T.Mesh>()
 const pickupGeometry=new T.BoxGeometry(.33,.34,.33),pickupMat=new T.MeshStandardMaterial({color:0x82ceae,emissive:0x153829})
 function showOperation(op:OperationView|PublicOperation|undefined,myId:string,privateCredits?:number){
  shownOperation=op;markers.visible=!!op
  const open=new Set<string>()
  for(const data of op?.pickups??[]){
   open.add(data.id)
   if(!pickups.has(data.id)){const mesh=new T.Mesh(pickupGeometry,pickupMat);mesh.position.set(data.x,.18,data.z);s.add(mesh);pickups.set(data.id,mesh)}
  }
  for(const [id,m] of pickups)if(!open.has(id)){s.remove(m);pickups.delete(id)}
  if(!op||op.phase==='defend'){reported='';results.hidden=true}
  if(op&&finished(op)&&reported!==op.phase){
   reported=op.phase;if(op.phase==='extracted')soundscape.cue('extract');pause()
   resultTitle.textContent=op.phase==='extracted'?'Extraction complete':'Operation lost'
   resultDetails.textContent='Relay integrity: '+op.relay+'%. '+(session.mode==='online'?'The host can return everyone to the lobby.':'You can start a new solo run.')
   results.hidden=false;syncMenu();resultButton.focus()
  }
  const me=op?.seats[myId], credits=privateCredits??(me&&'credits' in me?Number(me.credits):0), prefix=me?.dead?'OUT · ':gear.health<=0?'DOWNED · REVIVE '+(me?.down??0)+'% · ':''
  const objective=!op?'':prefix+(op.phase==='extracted'?'EXTRACTED':op.phase==='lost'?'MISSION LOST':op.phase==='extracting'?'REACH GREEN EXTRACTION RING · '+op.hold+'%':'RELAY '+op.relay+'% · '+credits+' CREDITS · '+(session.mode==='online'?'HOLD E TO REVIVE · ':'')+'E AT AMBER SUPPLY RING')
  if(operationStatus.textContent!==objective)operationStatus.textContent=objective
 }
 const soloButton=document.querySelector<HTMLButtonElement>('#solo-survival')!
 const menuButton=document.querySelector<HTMLButtonElement>('#solo-menu')!
 const showGear=mountGear(document.querySelector<HTMLElement>('#gear-status')!)
 const targetMeshes=new Map<string,T.Group>()
 const creatures=new Map<string,T.Group>()
 const creatureMat=new T.MeshStandardMaterial({color:0x6e9669,roughness:.74})
 for(const t of range){
  const accent=new T.MeshStandardMaterial({color:0x56d5c8,emissive:0x1f7d72,emissiveIntensity:.6})
  const g=new T.Group()
  const ring=new T.Mesh(new T.TorusGeometry(.31,.078,8,16),accent)
  const core=new T.Mesh(new T.OctahedronGeometry(.285),accent)
  g.add(ring,core);g.position.set(t.x,t.y,t.z);targetMeshes.set(t.id,g);s.add(g)
 }
 const viewModel=new T.Group(), rigs=new Map<Item,T.Group>()
 const finish=new T.MeshStandardMaterial({color:0x515c62,metalness:.38,roughness:.47})
 const vivid=new T.MeshStandardMaterial({color:0xf6a65b,emissive:0x502800})
 function piece(g:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material){
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);g.add(o)
 }
 for(const [i,item] of agents.entries()){
  const g=new T.Group()
  if(item==='melee'){piece(g,0,0,0,.063,.29,.062,finish);piece(g,0,.14,-.005,.108,.072,.09,vivid)}
  else if(item==='healing'){piece(g,0,0,0,.165,.105,.144,finish);piece(g,0,.054,0,.087,.01,.028,vivid);piece(g,0,.054,0,.024,.01,.091,vivid)}
  else{
   const length=[.19,.37,.26,.34,.48][i]??.2
   piece(g,0,0,-length*.25,.115,.075,length,finish);piece(g,0,.017,-length*.49,.067,.045,.12,vivid)
   piece(g,0,-.07,.047,.061,.15,.10,finish);piece(g,0,-.05,-length*.35,.084,.037,.087,vivid)
   if(item==='marksman')piece(g,0,.057,-.08,.055,.048,.13,finish)
  }
  rigs.set(item,g);viewModel.add(g)
 }
 const flare=new T.Mesh(new T.OctahedronGeometry(.046),new T.MeshBasicMaterial({color:0xffc178}))
 flare.position.set(0,.019,-.38);flare.visible=false;viewModel.add(flare)
 camera.add(viewModel);s.add(camera)
 function applyGear(g:Gear){
  gear=g
  if(g.health<lastHealth&&active)soundscape.cue('hurt');lastHealth=g.health
  if(g.effect!==ammoEffect){ammoEffect=g.effect;if(active)soundscape.gear(g)
   if(isFire(g)){recoil=.028;flash=.065}
  }
 }
 const bodyShape=new T.CapsuleGeometry(.235,.35,4,6),headShape=new T.IcosahedronGeometry(.20,1)
 const limbShape=new T.BoxGeometry(.12,.44,.14),scarShade=new T.MeshStandardMaterial({color:0x5a544b,roughness:.87})
 const spore=new T.MeshStandardMaterial({color:0xb4d38c,emissive:0x42611f,emissiveIntensity:.5})
 function leg(parent:T.Group,x:number){
  const pivot=new T.Group();pivot.position.set(x,-.43,0);const limb=new T.Mesh(limbShape,scarShade)
  limb.position.y=-.2;pivot.add(limb);parent.add(pivot);return pivot
 }
 let lastWaveText=''
 function showWave(w?:WaveView){
  if(w){
   if(active&&w.wave>lastWave&&w.phase==='wave')soundscape.cue('wave')
   if(active&&lastWavePhase==='wave'&&w.phase==='breather')soundscape.cue('clear')
   lastWave=w.wave;lastWavePhase=w.phase
  }else{lastWave=0;lastWavePhase=''}
  const summary=!w?'':w.phase==='failed'?'SURVIVAL LOST':w.phase==='warden-defeated'?'WARDEN DEFEATED':w.phase==='breather'?'NEXT WAVE · '+w.next+'s':'WAVE '+w.wave+' · '+w.remaining+' REMAINING'
  if(summary!==lastWaveText){lastWaveText=summary;waveStatus.textContent=summary}
 }
 const targetPosition=new T.Vector3(),visibleCreatures=new Set<string>(),visibleTargets=new Set<string>()
 function showTargets(targets:Target[]){
  const alive=visibleCreatures,labels=visibleTargets;alive.clear();labels.clear()
  for(const t of targets){
   if(t.kind){
    alive.add(t.id)
    let m=creatures.get(t.id)
    if(!m&&t.hp>0){
     m=new T.Group();const torso=new T.Mesh(bodyShape,creatureMat),head=new T.Mesh(headShape,vivid)
     const scale=t.kind==='warden'?1.65:t.kind==='brute'?1.24:.9
     torso.position.y=-.26;head.position.set(0,.28,.085);m.add(torso,head)
     const left=leg(m,-.14),right=leg(m,.14);left.name='LeftStep';right.name='RightStep'
     for(const side of [-1,1]){
      const arm=new T.Mesh(limbShape,creatureMat);arm.position.set(side*.29,-.20,.11);arm.rotation.z=side*.46;m.add(arm)
      const growth=new T.Mesh(headShape,spore);growth.scale.set(.36,.52,.42);growth.position.set(side*.18,.11,-.10);m.add(growth)
     }
     m.scale.setScalar(scale)
     m.position.set(t.x,t.y,t.z);creatures.set(t.id,m);s.add(m)
    }
    if(m){m.visible=t.hp>0;m.position.lerp(targetPosition.set(t.x,t.y,t.z),.55);if(m.position.lengthSq()<.1)m.position.set(t.x,t.y,t.z)}
    continue
   }
   labels.add(t.id)
   const m=targetMeshes.get(t.id);if(m){m.visible=t.hp>0;m.scale.setScalar(.78+.22*t.hp/80)}
  }
  for(const [id,m] of targetMeshes)if(!labels.has(id))m.visible=false
  for(const [id,m] of creatures)if(!alive.has(id)){s.remove(m);creatures.delete(id)}
 }
 let seq=0, holding:Controls[]=[]
 let inputEpoch:string|undefined, actionId=0
 let pendingActions:PlayerAction[]=[], newActions:ActionPress[]=[]
 function resetNetworkInput(epoch?:string){
  inputEpoch=epoch;seq=0;holding=[];actionId=0;pendingActions=[];newActions=[]
 }
 const teamList=document.querySelector<HTMLUListElement>('#team-status')!
 let teamText=''
 function showTeam(team:Teammate[],myId:string){
  const lines=team.filter(p=>p.id!==myId).map(p=>p.nickname+' · '+(!p.connected?'Offline':p.eliminated?'Out':p.downed?'Downed · revive '+p.revive+'%':'HP '+p.health+' · ARMOR '+p.armor))
  const next=JSON.stringify(lines)
  if(next!==teamText){
   teamText=next;teamList.hidden=!lines.length
   teamList.replaceChildren(...lines.map(line=>{const li=document.createElement('li');li.textContent=line;return li}))
  }
 }
 const peers=new Map<string,{mesh:T.Mesh;target:T.Vector3}>()
 const meshGeo=new T.CapsuleGeometry(.29,1,5,10)
 const meshMat=new T.MeshStandardMaterial({color:0xdb9b59,emissive:0x40230c,roughness:.65})
 const online=bindOnline(()=>{
  if(online.isLive()){
   if(session.mode!=='online')resetSession({mode:'online',entered:false})
  }else if(session.mode==='online'||(online.isSeated()&&session.mode!=='menu')){
   resetSession({mode:'menu'})
  }
  syncMenu()
 })
 online.onSnapshot(v=>{
  if(online.resetSequence()||inputEpoch!==v.you.inputEpoch)resetNetworkInput(v.you.inputEpoch)
  pendingActions=pendingActions.filter(a=>a.id>v.you.actionAck)
  applyGear(v.you.gear);showTeam(v.team,v.you.id)
  showTargets(v.targets);showWave(v.wave);showOperation(v.operation,v.you.id,v.you.credits)
  const me=v.players.find(x=>x.id===online.id())
  if(me){
   holding=holding.filter(i=>i.seq>me.seq);player.restore(me.state)
   if(gear.health>0&&!['lost','extracted'].includes(v.operation?.phase??''))for(const i of holding)player.tick(i,SIM_STEP,i.jump)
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
 function syncMenu(){
  if(active)return
  overlay.inert=!results.hidden
  overlay.classList.toggle('seated',online.isSeated())
  overlay.classList.toggle('paused',session.mode==='survival'||session.mode==='training')
  soloButton.hidden=online.isSeated()||session.mode==='survival'
  soloButton.disabled=online.isSeated()
  soloButton.classList.toggle('primary',session.mode==='menu')
  play.classList.toggle('primary',session.mode!=='menu')
  notice.textContent=session.mode==='online'
   ? finished(shownOperation)?'Match ended.':'Match live. Opening the menu does not pause play.'
   : online.isSeated()?'Ready up to join the match.'
   : session.mode!=='menu'?'Paused':'Defend the relay. Survive five waves. Extract.'
  play.disabled=online.isSeated()&&!online.isLive()||session.mode==='online'&&finished(shownOperation)
  playLabel.textContent=session.mode==='online'?(session.entered?'Resume match':'Enter match')
   :online.isSeated()?'Waiting for host'
   :session.mode==='survival'?'Resume survival':session.mode==='training'?'Resume training':'Enter training yard'
  menuButton.hidden=online.isSeated()||session.mode==='menu'||!results.hidden
 }
 function pause(){
  redraw=true;active=false;held=false;drag=false;keys.clear();newActions=[];acc=0
  overlay.hidden=false;hud.hidden=true;viewport.inert=true
  closeTools()
  if(document.pointerLockElement===renderer.domElement)document.exitPointerLock()
  syncMenu()
 }
 function resetSession(next:Session){
  session=next;resetNetworkInput()
  soundscape.reset()
  player.restore({...spawn,vy:0,grounded:false,jumpWasDown:false})
  yaw=0;pitch=0;eye=.65;range=makeRange()
  gear=defaultGear();lastHealth=gear.health;ammoEffect=0;recoil=0;flash=0
  for(const p of peers.values())s.remove(p.mesh)
  peers.clear();viewport.dataset.peers='{}';showTeam([],'')
  showTargets(next.mode==='menu'||next.mode==='training'?range:[])
  showWave();showOperation(undefined,'')
  resultTitle.textContent='';resultDetails.textContent=''
  pause()
 }
 function returnToMenu(){resetSession({mode:'menu'});play.focus()}
 resultButton.onclick=()=>{
  if(session.mode!=='online'){returnToMenu();return}
  results.hidden=true;syncMenu()
  const hostReturn=document.querySelector<HTMLButtonElement>('#room-return')!
  if(!hostReturn.hidden)hostReturn.focus();else document.querySelector<HTMLButtonElement>('#room-leave')!.focus()
 }
 menuButton.onclick=returnToMenu
 function look(dx:number,dy:number){const ratio=preferences.sensitivity*.00046;yaw-=dx*ratio;pitch=T.MathUtils.clamp(pitch-dy*ratio,-1.51,1.51)}
 function enterGameplay(){
  if(session.mode==='online')session.entered=true
  void soundscape.unlock()
  closeTools()
  matchMode.textContent=online.room()?.mode??session.mode
  active=true;acc=0;overlay.hidden=true;hud.hidden=false;viewport.inert=false;renderer.domElement.focus()
  const dragLook=()=>{hud.dataset.look='drag';document.querySelector('#aim-key')!.textContent='Drag'}
  try{
   const lock=renderer.domElement.requestPointerLock?.()
   if(lock)void lock.catch(dragLook)
   else dragLook()
  }catch{dragLook()}
 }
 play.addEventListener('click',()=>{
  if(play.disabled)return
  if(session.mode==='menu')resetSession({mode:'training'})
  enterGameplay()
 })
 soloButton.addEventListener('click',()=>{
  if(online.isSeated())return
  const d=document.querySelector<HTMLSelectElement>('#solo-difficulty')!.value
  resetSession({mode:'survival',wave:createSurvival(),operation:createOperation(),difficulty:d==='recruit'||d==='veteran'?d:'standard'})
  enterGameplay()
 })
 renderer.domElement.tabIndex=0
 renderer.domElement.addEventListener('pointerdown',(e)=>{drag=true;if(e.button===0&&active)held=true})
 addEventListener('pointerup',()=>{drag=false;held=false})
 document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement===renderer.domElement){
   if(!active){document.exitPointerLock();return}
   hud.dataset.look='locked';document.querySelector('#aim-key')!.textContent='Mouse'
  }else if(hud.dataset.look==='locked'){hud.dataset.look='drag';if(active)pause()}
 })
 addEventListener('keydown',e=>{
  if(e.code==='Escape'&&active){pause();return}
  if(!active)return
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
  keys.add(e.code)
  if(e.repeat||newActions.length+pendingActions.length>=MAX_PENDING_ACTIONS)return
  const slot=Number(e.code.replace(/^Digit/,''))
  if(slot>=1&&slot<=7)newActions.push({kind:'equip',item:agents[slot-1]})
  else if(e.code==='KeyR')newActions.push({kind:'reload'})
  else if(e.code==='Space')newActions.push({kind:'jump'})
  else if(e.code==='KeyE')newActions.push({kind:'interact'})
 })
 addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{held=false;keys.clear();newActions=[]})
 document.addEventListener('mousemove',e=>{if(active&&(document.pointerLockElement===renderer.domElement||drag))look(e.movementX,e.movementY)})
 const pressed=(...codes:string[])=>codes.some(c=>keys.has(c))
 syncMenu()
 viewport.dataset.state='ready';camera.rotation.order='YXZ'
 renderer.setAnimationLoop(now=>{
  const dt=Math.min(.25,(now-last)/1000);last=now
  if(active){
   acc+=Math.max(0,dt)
   if(pressed('ArrowLeft','ArrowRight'))yaw+=(Number(pressed('ArrowLeft'))-Number(pressed('ArrowRight')))*dt*1.45
   const input:MovementInput={strafe:Number(pressed('KeyD'))-Number(pressed('KeyA')),forward:Number(pressed('KeyW','ArrowUp'))-Number(pressed('KeyS','ArrowDown')),sprint:pressed('ShiftLeft','ShiftRight'),crouch:pressed('KeyC','ControlLeft'),jump:pressed('Space'),yaw}
   const step=SIM_STEP
   while(active&&acc>=step){
    acc-=step
    const action=newActions.shift()
    const combat={fire:held,reload:action?.kind==='reload',interact:pressed('KeyE'),equip:action?.kind==='equip'?action.item:undefined,pitch}
    const jump=action?.kind==='jump'
    if(session.mode!=='online'){
     if(gear.health>0&&!finished(shownOperation))player.tick(input,step,jump)
     const targets=session.mode==='survival'?session.wave.enemies:range
     if(session.mode==='training')advanceRange(range)
     if(!finished(shownOperation))stepGear(gear,{...input,...combat},player.position(),targets)
     if(session.mode==='survival'){
      const {wave,operation,difficulty}=session
      const party=[{id:'solo',...player.position(),gear,interact:combat.interact,interactPressed:action?.kind==='interact'}]
      if(!finished(shownOperation)){tickSurvival(wave,party,difficulty);tickOperation(operation,wave,party)}
      showOperation(operationView(operation),'solo')
      showTargets(wave.enemies);showWave(waveView(wave))
     }else showTargets(targets)
     applyGear(gear)
    }else if(online.isConnected()){
     if(online.resetSequence())resetNetworkInput()
     if(inputEpoch){
      if(action&&pendingActions.length<MAX_PENDING_ACTIONS)pendingActions.push({...action,id:++actionId})
      const frame:Controls={...input,...combat,jump,yaw:Math.atan2(Math.sin(yaw),Math.cos(yaw)),seq:++seq}
      if(gear.health>0&&!finished(shownOperation))player.tick(frame,step,jump)
      holding.push(frame);if(holding.length>16)holding.shift()
      online.enter({...frame,jump:false,reload:false,equip:undefined,epoch:inputEpoch,actions:pendingActions})
     }
    }
   }
   eye=T.MathUtils.lerp(eye,input.crouch?.26:.65,Math.min(1,dt*12))
  }else acc=0
  for (const p of peers.values())p.mesh.position.lerp(p.target,Math.min(1,dt*15))
  if(active)for(const m of creatures.values())if(m.visible){
   const phase=preferences.reducedMotion||!graphicsPresets[preferences.quality].decorativeMotion?0:now*.009+(m.position.x*.85)
   const left=m.getObjectByName('LeftStep'),right=m.getObjectByName('RightStep')
   if(left&&right){left.rotation.x=Math.sin(phase)*.36;right.rotation.x=-left.rotation.x}
  }
  const p=player.position()
  camera.position.set(p.x,p.y+eye,p.z)
  camera.rotation.set(pitch,yaw,0)
  viewport.dataset.x=p.x.toFixed(3);viewport.dataset.y=p.y.toFixed(3);viewport.dataset.z=p.z.toFixed(3)
  flash=Math.max(0,flash-dt);recoil=Math.max(0,recoil-dt*.17)
  viewModel.visible=active
  viewModel.position.set(.215,-.205,-.38+(preferences.reducedMotion?0:recoil))
  viewModel.rotation.x=!preferences.reducedMotion&&isReload(gear)&&gear.reloadTicks>0?-.36:0
  flare.visible=!preferences.reducedMotion&&graphicsPresets[preferences.quality].flash&&flash>0&&tuning[gear.active].capacity>0
  for(const [id,r] of rigs)r.visible=id===gear.active
  showGear(gear)
  if(active||redraw){renderer.render(s,camera);redraw=false}
 })
}
init().catch(err=>{console.error(err);notice.textContent='This prototype needs WebGL 2 and a modern desktop browser.';playLabel.textContent='3D unavailable'})
