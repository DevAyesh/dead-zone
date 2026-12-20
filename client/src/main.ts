import {createFeedback} from './feedback'
import {createDeathmatchArena} from './deathmatch-arena'
import {deathmatchFacility,deathmatchMapName,deathmatchSpawns} from '../../shared/src/deathmatch-map'
import type {DeathmatchView} from '../../shared/src/deathmatch'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {animatePeer} from './stride'
import type {GLTF} from 'three/addons/loaders/GLTFLoader.js'
import { spawn, type MovementInput } from '../../shared/src/facility'
import { createPlayer } from '../../shared/src/physics'
import { agents, defaultGear, makeRange, advanceRange, stepGear, isFire, type Gear, type Target } from '../../shared/src/combat'
import {createOperation,tickOperation,operationView,SUPPLY,RELAY,EXTRACTION,type OperationView,type Operation} from '../../shared/src/operation'
import { MAX_PENDING_ACTIONS, SIM_STEP, type ActionPress, type Controls, type PlayerAction,type Difficulty,type PublicOperation,type Teammate } from '../../shared/src/protocol'
import {createSurvival,tickSurvival,waveView,survivalTargets,type SurvivalState,type WaveView} from '../../shared/src/survival'
import { relaySecurityView } from '../../shared/src/relay-security'
import { mountRelaySecurity } from './relay-visual'
import { createEquipment } from './equipment'
import { createFoundrySky, createYard } from './yard'
import { stageFacility } from './art'
import { createAudio } from './audio'
import { bindOnline } from './online'
import { defaultSettings, graphicsPresets } from './settings'
import { mountSettings } from './settings-panel'
import { bindMenuTools } from './interface'
import { mountGear, mountNavigation } from './hud'
const viewport=document.querySelector<HTMLElement>('#viewport')!, overlay=document.querySelector<HTMLElement>('#overlay')!, hud=document.querySelector<HTMLElement>('#hud')!, play=document.querySelector<HTMLButtonElement>('#play')!, notice=document.querySelector<HTMLElement>('#notice')!
const playLabel=play.querySelector('span')!
const closeTools=bindMenuTools(overlay)
const legacyQa=import.meta.env.VITE_DEADZONE_LEGACY_QA==='1'&&new URLSearchParams(location.search).get('legacy')==='1'
if(legacyQa)document.documentElement.dataset.legacyQa='true'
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
 s.background=new T.Color(0x789299);s.fog=new T.FogExp2(0x779097,.021)
 const ambient=new T.HemisphereLight(0xcbe4f4,0x8f8072,2);s.add(ambient)
 const key=new T.DirectionalLight(0xffdfb4,2)
 key.position.set(-18,19,-11);key.castShadow=true
 Object.assign(key.shadow.camera,{left:-29,right:29,top:29,bottom:-29,near:.1,far:70})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.mapSize.set(1024,1024)
 key.shadow.normalBias=.025
 s.add(key)
 renderer.shadowMap.autoUpdate=false
 renderer.shadowMap.type=T.PCFShadowMap
 const yardStage=new T.Group();s.add(yardStage)
 const annex=createDeathmatchArena();s.add(annex);annex.visible=!legacyQa
 const annexSky=createFoundrySky(annex)
 const yard=legacyQa?createYard(yardStage):undefined
 yardStage.visible=legacyQa
 viewport.dataset.assets=legacyQa?'loading':'ready'
 if(yard)void stageFacility(yardStage).load.then(state=>{
  viewport.dataset.assets=state;renderer.shadowMap.needsUpdate=true
  if(state!=='ready')yard.fallback()
 })
 const legacyPlayer=legacyQa?await createPlayer():undefined
 const matchPlayer=await createPlayer(deathmatchSpawns[0],deathmatchFacility)
 let player=legacyPlayer??matchPlayer
 const keys=new Set<string>();let active=false,yaw=0,pitch=0,last=performance.now(),acc=0,eye=0.65,drag=false
 let nextPreview=0
 const resize=()=>{nextPreview=0;renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()}
 resize();addEventListener('resize',resize)
 const feedback=createFeedback(s,viewport,hud)
 const soundscape=createAudio()
 const security=mountRelaySecurity(s,document.querySelector<HTMLElement>('#security-status')!,soundscape.cue)
 let preferences=defaultSettings()
 const reticle=hud.querySelector<HTMLElement>('.reticle')!
 mountSettings(next=>{
  preferences=next
  overlay.classList.toggle('reduce-motion',next.reducedMotion)
  const preset=graphicsPresets[next.quality]
  const scale=Math.min(window.devicePixelRatio||1,preset.pixelRatio)
  if(scale!==renderer.getPixelRatio())renderer.setPixelRatio(scale)
  camera.fov=next.fov;camera.updateProjectionMatrix()
  ambient.intensity=preset.ambient*.83;key.intensity=preset.key*1.9
  renderer.shadowMap.enabled=next.quality==='high'
  renderer.shadowMap.needsUpdate=true
  reticle.hidden=!next.crosshair
  soundscape.setVolumes(next.masterVolume/100,next.sfxVolume/100)
 })
 let lastWave=0,lastWavePhase='',lastHealth=100,lastShield=25,hurtTime=0
 let shotPending=false,aiming=false,held=false,gear:Gear=defaultGear(),ammoEffect=0, recoil=0,flash=0
 let range=makeRange()
 const waveStatus=document.querySelector<HTMLElement>('#wave-status')!
 let session:Session={mode:'menu'}, shownOperation:OperationView|PublicOperation|undefined
 const operationStatus=document.querySelector<HTMLElement>('#operation-status')!
 const results=document.querySelector<HTMLElement>('#results')!,resultTitle=document.querySelector<HTMLElement>('#result-title')!,resultDetails=document.querySelector<HTMLElement>('#result-details')!
 const resultButton=document.querySelector<HTMLButtonElement>('#result-close')!
 let reported='', match:DeathmatchView|undefined,lastMatchText='',lastScoreRows=''
 const dmStatus=document.querySelector<HTMLElement>('#dm-status')!,dmSpawn=document.querySelector<HTMLElement>('#dm-spawn')!
 const dmHeadline=document.querySelector<HTMLElement>('#dm-headline')!
 const scoreToggle=document.querySelector<HTMLButtonElement>('#dm-score-toggle')!
 let scoresOpen=false
 function toggleScores(open:boolean){
  scoresOpen=open
  scoreboard.hidden=!open
  scoreToggle.setAttribute('aria-expanded',String(open))
 }
 scoreToggle.onclick=()=>{if(active&&match?.phase==='playing')toggleScores(!scoresOpen)}
 const scoreboard=document.querySelector<HTMLTableElement>('#dm-scores')!,scoreRows=scoreboard.tBodies[0]!
 const matchEnded=()=>finished(shownOperation)||match?.phase==='results'
 function showMatch(value:DeathmatchView|undefined,me:string){
  const prev=match;match=value
  dmStatus.hidden=!value;dmSpawn.hidden=true
  if(!value){toggleScores(false);lastMatchText='';lastScoreRows='';scoreRows.replaceChildren();return}
  const clock=Math.floor(value.remainingSeconds/60)+':'+String(value.remainingSeconds%60).padStart(2,'0')
  const headline='DEATHMATCH · '+clock+' · FIRST TO '+value.scoreLimit
  if(headline!==lastMatchText){lastMatchText=headline;dmHeadline.textContent=headline}
  const own=value.rows.find(row=>row.id===me)
  const detail=own?.respawnSeconds!=null?'Respawning in '+own.respawnSeconds+' s':own?.protected?'Spawn protection':''
  dmSpawn.hidden=!detail||value.phase!=='playing'
  if(dmSpawn.textContent!==detail)dmSpawn.textContent=detail
  const data=JSON.stringify(value.rows.map(({id,nickname,kills,deaths,connected})=>[id,nickname,kills,deaths,connected]))
  if(data!==lastScoreRows){
   lastScoreRows=data;scoreRows.replaceChildren(...value.rows.map(score=>{
    const tr=document.createElement('tr');if(score.id===me)tr.dataset.own='true'
    for(const v of [score.nickname+(score.connected?'':' (offline)'),score.kills,score.deaths]){
     const td=document.createElement('td');td.textContent=String(v);tr.append(td)
    }
    return tr
   }))
  }
  if(value.phase==='results'&&prev?.phase!=='results'){
   pause()
   const winner=value.rows.find(row=>row.id===value.winnerId)
   resultTitle.textContent=winner?winner.nickname+' wins':'Deathmatch draw'
   resultDetails.textContent=value.rows.map(row=>row.nickname+': '+row.kills+' K / '+row.deaths+' D').join(' · ')
   results.hidden=false;syncMenu();resultButton.focus()
  }
 }
 const markers=new T.Group();s.add(markers);markers.visible=false
 for(const [zone,col] of [[SUPPLY,0xffce78],[EXTRACTION,0x4ce8bf],[RELAY,0x53ffe0]] as const){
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
  const objective=!op?'':prefix+(op.phase==='extracted'?'EXTRACTED':op.phase==='lost'?'MISSION LOST':op.phase==='extracting'?'REACH GREEN EXTRACTION RING · '+op.hold+'%':'RELAY '+op.relay+'% · '+credits+' CREDITS')
  if(operationStatus.textContent!==objective){
   operationStatus.textContent=objective
   operationStatus.style.setProperty('--value',(op?.phase==='extracting'?op.hold:op?.relay??0)+'%')
  }
 }
 const soloButton=document.querySelector<HTMLButtonElement>('#solo-survival')!
 const menuButton=document.querySelector<HTMLButtonElement>('#solo-menu')!
 const navigate=mountNavigation()
 const showGear=mountGear(document.querySelector<HTMLElement>('#gear-status')!)
 const targetMeshes=new Map<string,T.Group>()
 const creatures=new Map<string,T.Group>()
 const creatureMat=new T.MeshStandardMaterial({color:0x6e9669,roughness:.74})
 for(const t of range){
  const accent=new T.MeshBasicMaterial({color:0x67e8cc,toneMapped:false})
  const plate=new T.MeshPhongMaterial({color:0x23333b})
  const g=new T.Group()
  const disc=new T.Mesh(new T.CylinderGeometry(.43,.43,.065,32),plate)
  disc.rotation.x=Math.PI/2
  g.add(disc)
  for(const radius of [.075,.22,.36]){
   const band=new T.Mesh(new T.TorusGeometry(radius,radius<.1?.064:.015,6,32),accent)
   band.position.z=.035;g.add(band)
  }
  g.visible=legacyQa;g.position.set(t.x,t.y,t.z);targetMeshes.set(t.id,g);s.add(g)
 }
 const drawEquipment=createEquipment()
 const vivid=new T.MeshStandardMaterial({color:0xf6a65b,emissive:0x502800})
 function applyGear(g:Gear){
  gear=g
  if(active&&(g.health<lastHealth||g.shield<lastShield)){
   if(g.health<lastHealth)soundscape.cue('hurt')
   feedback.incoming(lastHealth-g.health,lastShield-g.shield)
   hurtTime=.34
  }
  lastHealth=g.health;lastShield=g.shield
  if(g.effect!==ammoEffect){ammoEffect=g.effect;if(active)soundscape.gear(g)
   if(active&&isFire(g)){
    recoil=g.active==='shotgun'||g.active==='marksman'?.052:.028
    shotPending=true;flash=.095
   }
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
  const summary=!w?'':w.phase==='failed'?'SURVIVAL LOST':w.phase==='warden-defeated'?'WARDEN DEFEATED':w.phase==='breather'?'NEXT WAVE · '+w.next+'s':'WAVE '+w.wave+' / 5 · '+w.remaining+' REMAINING'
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
   const m=targetMeshes.get(t.id);if(m){m.visible=t.hp>0;m.rotation.y=Math.atan2(player.position().x-t.x,player.position().z-t.z)}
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
 type Peer={mesh:T.Group;target:T.Vector3;body:T.Mesh;animate?:ReturnType<typeof animatePeer>;shot?:number;weapon?:Gear["active"];fired:boolean}
 const peers=new Map<string,Peer>()
 let avatar:GLTF|undefined,avatarPending=false
 function hydratePeer(peer:Peer){
  if(!avatar||peer.animate)return
  peer.animate=animatePeer(peer.mesh,avatar)
  peer.body.visible=false
 }
 function loadAvatar(){
  if(avatarPending)return;avatarPending=true
  void new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'relay/security-worker.glb').then(g=>{
   avatar=g
   for(const peer of peers.values())hydratePeer(peer)
  }).catch(()=>{})
 }
 const meshGeo=new T.CapsuleGeometry(.29,1,5,10)
 const meshMat=new T.MeshStandardMaterial({color:0xdb9b59,emissive:0x40230c,roughness:.65})
 const online=bindOnline(()=>{
  if(online.isLive()){
   if(session.mode!=='online')resetSession({mode:'online',entered:false})
  }else if(session.mode==='online'||(online.isSeated()&&session.mode!=='menu')){
   resetSession({mode:'menu'})
  }
  syncMenu()
 },legacyQa)
 online.onSnapshot(v=>{
  if(online.resetSequence()||inputEpoch!==v.you.inputEpoch){
   resetNetworkInput(v.you.inputEpoch);security.show(undefined,false)
  }
  pendingActions=pendingActions.filter(a=>a.id>v.you.actionAck)
  security.show(v.security,active)
  applyGear(v.you.gear);showTeam(v.deathmatch?[]:v.team,v.you.id)
  showTargets(v.targets);showWave(v.wave)
  if(v.deathmatch)showMatch(v.deathmatch,v.you.id)
  else showOperation(v.operation,v.you.id,v.you.credits)
  const me=v.players.find(x=>x.id===online.id())
  if(me){
   holding=holding.filter(i=>i.seq>me.seq);player.restore(me.state)
   if(gear.health>0&&!['lost','extracted'].includes(v.operation?.phase??''))for(const i of holding)player.tick(i,SIM_STEP,i.jump)
  }
  if(v.deathmatch)feedback.read(v.deathmatch,v.you.id,peers,avatar,active,preferences.reducedMotion)
  const ids=new Set(v.players.filter(x=>x.id!==online.id()).map(x=>x.id))
  for(const [id,p] of peers)if(!ids.has(id)){if(!feedback.retained(p.mesh))s.remove(p.mesh);peers.delete(id)}
  const remote:Record<string,number>={}
  for(const other of v.players){
   if(other.id===online.id())continue
   const {x,y,z}=other.state
   remote[other.id]=z
   let p=peers.get(other.id)
   if(!p){const mesh=new T.Group(),body=new T.Mesh(meshGeo,meshMat);mesh.add(body);mesh.position.set(x,y,z);s.add(mesh);p={mesh,body,fired:false,shot:other.shot,target:new T.Vector3()};peers.set(other.id,p)}
   if(v.deathmatch){loadAvatar();hydratePeer(p);p.mesh.rotation.y=other.yaw+Math.PI}
   if(other.shot!==undefined&&other.shot!==p.shot)p.fired=true
   p.weapon=other.weapon;p.shot=other.shot
   p.target.set(x,y,z)
  }
  viewport.dataset.peers=JSON.stringify(remote)
 })
 function syncMenu(){
  if(active)return
  overlay.inert=!results.hidden
  overlay.classList.toggle('seated',online.isSeated())
  overlay.classList.toggle('paused',session.mode==='survival'||session.mode==='training')
  soloButton.hidden=!legacyQa||online.isSeated()||session.mode==='survival'
  play.hidden=!legacyQa&&session.mode!=='online'
  soloButton.disabled=online.isSeated()
  soloButton.classList.toggle('primary',session.mode==='menu')
  play.classList.toggle('primary',session.mode!=='menu')
  notice.textContent=session.mode==='online'
   ? matchEnded()?'Match ended.':'Match live. Opening the menu does not pause play.'
   : online.isSeated()?'Ready up to join the match.'
   : session.mode!=='menu'?'Paused':legacyQa?'Defend the relay. Survive five waves. Extract.':'Private free-for-all · Foundry Annex'
  play.disabled=online.isSeated()&&!online.isLive()||session.mode==='online'&&matchEnded()
  playLabel.textContent=session.mode==='online'?(session.entered?'Resume match':'Enter match')
   :online.isSeated()?'Waiting for host'
   :session.mode==='survival'?'Resume survival':session.mode==='training'?'Resume training':'Enter training yard'
  menuButton.hidden=online.isSeated()||session.mode==='menu'||!results.hidden
 }
 function pause(){
  active=false;aiming=false;held=false;drag=false;keys.clear();newActions=[];acc=0
  overlay.hidden=false;hud.hidden=true;viewport.inert=true
  closeTools();toggleScores(false)
  if(document.pointerLockElement===renderer.domElement)document.exitPointerLock()
  syncMenu()
 }
 function resetSession(next:Session){
  session=next;resetNetworkInput()
  soundscape.reset();feedback.reset();nextPreview=0;shotPending=false
  const useAnnex=next.mode==='online'?online.room()?.mode==='deathmatch':!legacyQa
  player=useAnnex?matchPlayer:legacyPlayer??matchPlayer
  annex.visible=useAnnex;yardStage.visible=!useAnnex
  viewport.setAttribute('aria-label',useAnnex?'Foundry Annex arena':'3D training yard')
  renderer.shadowMap.needsUpdate=true
  player.restore({...useAnnex?deathmatchSpawns[0]:spawn,vy:0,grounded:false,jumpWasDown:false})
  yaw=0;pitch=0;eye=.65;range=makeRange()
  gear=defaultGear();lastHealth=gear.health;lastShield=gear.shield;hurtTime=0;ammoEffect=0;recoil=0;flash=0
  for(const p of peers.values())s.remove(p.mesh)
  peers.clear();viewport.dataset.peers='{}';showTeam([],'')
  showTargets(legacyQa&&(next.mode==='menu'||next.mode==='training')?range:[])
  security.show(undefined,false)
  showWave();showOperation(undefined,'');showMatch(undefined,'')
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
 function look(dx:number,dy:number){const ratio=preferences.sensitivity*.00046/camera.zoom;yaw-=dx*ratio;pitch=T.MathUtils.clamp(pitch-dy*ratio,-1.51,1.51)}
 function enterGameplay(){
  if(session.mode==='online')session.entered=true
  void soundscape.unlock()
  closeTools()
  const mode=online.room()?.mode??session.mode
  matchMode.textContent=mode==='deathmatch'?deathmatchMapName:mode==='training'?'Training yard':'Survival'
  active=true;acc=0;overlay.hidden=true;hud.hidden=false;viewport.inert=false;renderer.domElement.focus()
  const dragLook=()=>{hud.dataset.look='drag';document.querySelector('#aim-key')!.textContent='Drag'}
  try{
   const lock=renderer.domElement.requestPointerLock?.()
   if(lock)void lock.catch(dragLook)
   else dragLook()
  }catch{dragLook()}
 }
 play.addEventListener('click',()=>{
  if(play.disabled||(!legacyQa&&session.mode!=='online'))return
  if(session.mode==='menu')resetSession({mode:'training'})
  enterGameplay()
 })
 soloButton.addEventListener('click',()=>{
  if(!legacyQa||online.isSeated())return
  const d=document.querySelector<HTMLSelectElement>('#solo-difficulty')!.value
  resetSession({mode:'survival',wave:createSurvival(),operation:createOperation(),difficulty:d==='recruit'||d==='veteran'?d:'standard'})
  enterGameplay()
 })
 renderer.domElement.tabIndex=0
 renderer.domElement.addEventListener('wheel',e=>{
  if(!active||e.ctrlKey||!e.deltaY||gear.health<=0)return
  e.preventDefault()
  if(newActions.length+pendingActions.length>=MAX_PENDING_ACTIONS)return
  const queued=[...pendingActions,...newActions].reverse().find(action=>action.kind==='equip')
  const current=queued?.kind==='equip'?queued.item:gear.active
  const slot=(agents.indexOf(current)+agents.length+Math.sign(e.deltaY))%agents.length
  newActions.push({kind:'equip',item:agents[slot]})
 },{passive:false})
 renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault())
 // Mouse events report every button transition, including fire while aiming.
 renderer.domElement.addEventListener('mousedown',e=>{
  if(!active)return
  drag=true
  if(e.button===0)held=true
  if(e.button===2)aiming=true
 })
 addEventListener('mouseup',e=>{
  drag=e.buttons!==0
  if(e.button===0)held=false
  if(e.button===2)aiming=false
 })
 document.addEventListener('pointerlockchange',()=>{
  if(document.pointerLockElement===renderer.domElement){
   if(!active){document.exitPointerLock();return}
   hud.dataset.look='locked';document.querySelector('#aim-key')!.textContent='Mouse'
  }else if(hud.dataset.look==='locked'){hud.dataset.look='drag';if(active)pause()}
 })
 addEventListener('keydown',e=>{
  if(e.code==='Escape'&&active){pause();return}
  if(!active)return
  if(e.code==='KeyB'&&match?.phase==='playing'&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
   if(!e.repeat)toggleScores(!scoresOpen)
   return
  }
  if(e.target===scoreToggle)return
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
  keys.add(e.code)
  if(e.repeat||newActions.length+pendingActions.length>=MAX_PENDING_ACTIONS)return
  const slot=Number(e.code.replace(/^Digit/,''))
  if(slot>=1&&slot<=7)newActions.push({kind:'equip',item:agents[slot-1]})
  else if(e.code==='KeyR')newActions.push({kind:'reload'})
  else if(e.code==='Space')newActions.push({kind:'jump'})
  else if(e.code==='KeyE')newActions.push({kind:'interact'})
 })
 addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{drag=aiming=held=false;keys.clear();newActions=[]})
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
     const targets=session.mode==='survival'?survivalTargets(session.wave):range
     if(session.mode==='training')advanceRange(range)
     if(!finished(shownOperation))stepGear(gear,{...input,...combat},player.position(),targets,undefined,(target,power)=>{
      const damage=Math.min(target.hp,power)
      target.hp-=damage
      if(!target.hp)target.reset=75
      feedback.confirm(damage,!target.hp,false)
     })
     if(session.mode==='survival'){
      const {wave,operation,difficulty}=session
      const party=[{id:'solo',...player.position(),gear,interact:combat.interact,interactPressed:action?.kind==='interact'}]
      if(!finished(shownOperation)){tickSurvival(wave,party,difficulty);tickOperation(operation,wave,party)}
      showOperation(operationView(operation),'solo')
      security.show(wave.security?relaySecurityView(wave.security,'solo'):undefined,active)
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
  for(const p of peers.values()){
   const pos=p.mesh.position,{x,z}=pos
   pos.lerp(p.target,Math.min(1,dt*15))
   if(active&&p.fired)soundscape.distantShot(pos.distanceTo(camera.position),p.weapon)
   p.animate?.(Math.hypot(pos.x-x,pos.z-z),dt,p.fired,preferences.reducedMotion)
   p.fired=false
  }
  if(active)for(const m of creatures.values())if(m.visible){
   const phase=preferences.reducedMotion||!graphicsPresets[preferences.quality].decorativeMotion?0:now*.009+(m.position.x*.85)
   const left=m.getObjectByName('LeftStep'),right=m.getObjectByName('RightStep')
   if(left&&right){left.rotation.x=Math.sin(phase)*.36;right.rotation.x=-left.rotation.x}
  }
  const p=player.position()
  const scoped=active&&aiming&&gear.health>0&&gear.active!=='healing'&&gear.active!=='melee'
  const zoom=scoped?(gear.active==='marksman'?4:1.6):1
  if(camera.zoom!==zoom){
   camera.zoom=zoom;camera.updateProjectionMatrix()
   hud.dataset.optic=zoom===4?'scope':scoped?'reflex':'off'
  }
  camera.position.set(p.x,p.y+eye,p.z)
  camera.rotation.set(pitch,yaw,0)
  yard?.sky.position.copy(camera.position)
  annexSky.position.copy(camera.position)
  viewport.dataset.x=p.x.toFixed(3);viewport.dataset.y=p.y.toFixed(3);viewport.dataset.z=p.z.toFixed(3)
  feedback.frame(dt)
  if(active&&shotPending&&!preferences.reducedMotion)feedback.fire(camera,gear.active,!!match,scoped,graphicsPresets[preferences.quality].flash)
  shotPending=false
  showGear(gear)
  if(active){
   navigate(p.x,p.z,yaw,match?'deathmatch':shownOperation?.phase,gear.health>0)
   hurtTime=Math.max(0,hurtTime-dt)
   hud.classList.toggle('hurt',hurtTime>0&&!preferences.reducedMotion)
  }
  if(active){
   security.frame(dt,preferences.reducedMotion)
   renderer.render(s,camera)
   if(!scoped&&gear.health>0)drawEquipment(renderer,camera.aspect,gear,recoil,graphicsPresets[preferences.quality].flash&&flash>0,!preferences.reducedMotion)
  }else if(session.mode==='menu'&&now>=nextPreview){
   camera.position.set(5,4,20)
   camera.lookAt(-6,1.5,-6)
   annexSky.position.copy(camera.position)
   yard?.sky.position.copy(camera.position)
   renderer.render(s,camera)
   nextPreview=now+1000
  }
  flash=Math.max(0,flash-dt);recoil=Math.max(0,recoil-dt*.17)
 })
}
init().catch(err=>{console.error(err);notice.textContent='This prototype needs WebGL 2 and a modern desktop browser.';playLabel.textContent='3D unavailable'})
