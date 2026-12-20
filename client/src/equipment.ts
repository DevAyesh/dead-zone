import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tuning, type Item, type Gear } from '../../shared/src/combat'

// The equipment pass uses a fixed lens. Changes to world FOV or nearby cover
// cannot hide the sights or clip the player's arms.
export function createEquipment() {
  const stage = new T.Scene()
  const camera = new T.PerspectiveCamera(58, 1, .02, 3)
  const sun = new T.DirectionalLight(0xffdeb2, 2.7)
  sun.position.set(-3,5,-4)
  const edge = new T.DirectionalLight(0xb6e7ff, 1.7)
  edge.position.set(-2,2,4)
  stage.add(sun,edge,new T.HemisphereLight(0xe7f0ff,0x826045,1.36))

  const metal = (color: number, shininess=26) =>
    new T.MeshPhongMaterial({ color, specular:0x59636a, shininess, flatShading:true })
  const graphite=metal(0x384145), black=metal(0x182123), rail=metal(0x586066)
  const gold=metal(0xce791e), paint=metal(0x9b4223), glass=metal(0x164555,70)
  const fabric=new T.MeshLambertMaterial({color:0x4c4942})
  const rubber=new T.MeshLambertMaterial({color:0x141a1b})
  const sleeve=new T.MeshLambertMaterial({color:0x896036})
  const sight=new T.MeshBasicMaterial({color:0x8affdd,toneMapped:false})
  const ivory=new T.MeshLambertMaterial({color:0xddd6bb})
  const models=new Map<Item,T.Group>()

  function model(item:Item) {
    const group=new T.Group()
    const parts=new Map<T.Material,T.BufferGeometry[]>()
    function put(geo:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,tilt=0,roll=0) {
      geo.rotateX(tilt).rotateZ(roll).translate(x,y,z)
      if(!parts.has(m))parts.set(m,[])
      parts.get(m)!.push(geo.index ? geo.toNonIndexed() : geo)
    }
    // Model coordinates in millimetres, looking along negative Z.
    function block(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=0,tilt=0,roll=0) {
      put(r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d),m,x,y,z,tilt,roll)
    }
    function tube(m:T.Material,y:number,z:number,r:number,length:number) {
      put(new T.CylinderGeometry(r,r,length,16),m,0,y,z,Math.PI/2)
    }
    function hand(side:number, x:number,y:number,z:number) {
      block(fabric,x,y,z,86,92,96,28,.32)
      block(rubber,x,y+8,z+32,83,64,53,20,.22)
      for(let j=0;j<4;j++) {
        block(rubber,x-side*24,y+24-j*19,z-23,51,19,56,9,.03,-side*.15)
        block(fabric,x-side*41,y+25-j*19,z-18,27,15,37,6,0,-side*.15)
      }
      block(fabric,x-side*32,y+28,z+15,37,35,82,14,.24,side*.35)
      block(rubber,x-side*38,y+40,z+9,23,12,49,5,.24,side*.15)
      block(rubber,x+side*8,y-30,z+64,105,93,58,20,.55)
      block(sleeve,x+side*18,y-82,z+123,126,114,138,32,.64)
      block(graphite,x+side*14,y-51,z+86,123,110,22,12,.63)
    }
    hand(1,18,-75,30)
    const pistol=item==='pistol'
    if (item==='healing') {
      block(paint,0,0,0,184,99,147,16)
      block(black,0,0,0,188,13,154,5)
      for(const side of [-1,1])block(graphite,side*67,0,0,21,109,156,6)
      block(ivory,0,51,0,82,3,23)
      block(ivory,0,51,0,23,3,82)
    } else if (item==='melee') {
      block(black,0,25,0,39,350,43,8,-.23)
      for(let i=0;i<5;i++)block(gold,0,35+i*22,-8-i*5,43,10,47,3,-.23)
      block(graphite,0,170,-52,60,86,133,14,-.23)
      block(gold,0,158,-120,65,95,28,4,-.23)
      for(const x of [-18,0,18])block(sight,x,181,16,8,26,5,2,-.23)
    } else {
      const length={pistol:212, rifle:412, smg:288, shotgun:466, marksman:520}[item]
      const accent=item==='shotgun'?paint:gold
      block(black,0,-65,16,52,128,81,10,-.23)
      block(graphite,0,-19,-55,66,48,218,10)
      block(black,0,7,-55,69,53,224,8)
      block(rail,0,13,-55,71,36,212,7)
      block(graphite,0,13,-52,73,28,148,4)
      block(black,0,11,56,56,43,12,7)
      block(rail,0,11,63,38,28,5,4)
      block(black,0,13,66,28,19,4,3)
      block(accent,0,13,69,14,4,2)
      for(const side of [-1,1]) {
        for(let i=0;i<6;i++)block(black,side*37,14,34-i*9,4,26,5,1,.17)
        block(accent,side*37,7,-83,3,6,65)
        for(let i=0;i<3;i++)block(ivory,side*37,18,-101+i*8,3,8,4,0,.25)
        block(rail,side*34,-12,4,7,9,34,2)
      }
      tube(black,6,-length+5,20,55)
      tube(rail,6,-length-19,21,10)
      if(pistol) {
        block(accent,0,9,-148,74,46,49,8)
        for(let i=0;i<3;i++)block(black,0,30,-135-i*10,47,6,5)
        block(black,0,-11,-168,57,29,77,7)
        block(graphite,0,32,-46,44,6,159,2)
        block(black,0,35,33,58,12,32,3)
        for(const side of [-1,1]){
          block(graphite,side*19,45,32,15,18,30,3)
          block(sight,side*19,46,48,7,6,2,1)
        }
        block(black,0,38,-137,12,21,16,2)
        block(sight,0,44,-128,6,8,3)
      } else {
        block(black,0,-4,123,70,83,175,15)
        block(graphite,0,10,155,75,68,99,10)
        block(accent,0,5,112,76,75,12,5)
        block(black,0,-73,-121,46,119,80,6,.18)
        tube(graphite,6,-length/2,26,length-52)
        const grip=length-234
        block(item==='smg'?graphite:accent,0,0,-152-grip/2,64,74,grip,9)
        for(let i=0;i<grip/24-1;i++)block(black,0,11,-168-i*24,66,14,14,3)
        const reach=item==='smg'?188:252
        hand(-1,-19,-63,-reach)
        if(item==='shotgun')tube(black,-26,-286,17,311)
        block(black,0,38,-112,45,12,311)
        for(let i=0;i<21;i++)block(rail,0,46,31-14*i,49,6,9,1)
        if(item==='marksman'){
          block(black,0,56,-48,39,25,91)
          tube(graphite,87,-53,34,216)
          for(const z of [-157,-91,31,62])tube(black,87,z,40,22)
          tube(glass,87,74,31,3)
          tube(black,87,76,18,1)
          block(rail,0,131,-43,42,31,42,8)
        }else{
          block(black,0,54,-64,67,22,86,6)
          for(const side of [-1,1]) {
            block(graphite,side*29,83,-59,10,50,41,4,0,side*.11)
            block(sight,side*20,56,-20,7,4,2)
          }
          block(graphite,0,106,-59,58,10,41,3)
          block(sight,0,83,-57,4,4,3,1)
        }
      }
    }
    for(const [mat,list] of parts) group.add(new T.Mesh(mergeGeometries(list),mat))
    group.scale.setScalar(.001)
    stage.add(group)
    models.set(item,group)
    return group
  }

  const flash=new T.Group()
  const core=new T.MeshBasicMaterial({color:0xfff6c9,toneMapped:false})
  const flame=new T.MeshBasicMaterial({color:0xffa12b,toneMapped:false,transparent:true,opacity:.78,blending:T.AdditiveBlending})
  const flare=new T.OctahedronGeometry(.042)
  flash.add(new T.Mesh(flare,core))
  for(let i=0;i<5;i++){
    const ray=new T.Mesh(flare,flame)
    ray.rotation.z=i*Math.PI/5
    ray.scale.set(.32,1.8+(i%2)*.6,1.4)
    flash.add(ray)
  }
  stage.add(flash)
  let previous:T.Group|undefined
  return (renderer:T.WebGLRenderer,aspect:number,gear:Gear,recoil:number,firing:boolean,motion:boolean) => {
    const item=gear.active
    const rig=models.get(item)??model(item)
    if(previous)previous.visible=false
    previous=rig
    rig.visible=true
    const reload=gear.reloadTicks ? Math.sin(Math.PI*gear.reloadTicks/tuning[item].reload) : 0
    const kick=motion ? recoil : 0
    const compact=item==='pistol'||!tuning[item].capacity
    rig.rotation.set(.04+kick*3-(motion?reload*.42:0),.22,motion?reload*.48:0)
    rig.position.set(.16*Math.min(1,aspect/1.4), compact?-.117:-.16, (compact?-.43:-.53)+kick)
    flash.visible=firing && motion && !!tuning[item].capacity
    if(flash.visible){
      flash.rotation.z=Math.random()*Math.PI
      flash.scale.setScalar(item==='shotgun'?1.45:item==='smg'?.7:1)
      const muzzle={pistol:260,rifle:455,smg:330,shotgun:510,marksman:565,melee:0,healing:0}
      flash.position.set(0,.006,-muzzle[item]/1000).applyQuaternion(rig.quaternion).add(rig.position)
    }
    if(camera.aspect!==aspect){camera.aspect=aspect;camera.updateProjectionMatrix()}
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.render(stage,camera)
    renderer.autoClear=true
  }
}
