import * as T from 'three'
import { deathmatchFacility,deathmatchSpawns } from '../../shared/src/deathmatch-map'

/** Shared geometry is the single source of collision and visible wall dimensions. */
export function createDeathmatchArena(){
 const group=new T.Group()
 const unit=new T.BoxGeometry(1,1,1)
 const loader=new T.TextureLoader()
 const ground=loader.load(import.meta.env.BASE_URL+'relay/concrete047b.webp')
 ground.colorSpace=T.SRGBColorSpace;ground.wrapS=ground.wrapT=T.RepeatWrapping;ground.repeat.set(14,15)
 // Preserve a consistent texture scale on the long perimeter walls and low cover.
 const aggregate=ground.clone()
 aggregate.repeat.set(1,1)
 const panel=document.createElement('canvas')
 panel.width=panel.height=512
 const ctx=panel.getContext('2d')!
 const finish={plate:'#c1c9cb',rail:'#869197',seam:'#48545a',highlight:'#e1e5e5'}
 ctx.fillStyle=finish.plate;ctx.fillRect(0,0,512,512)
 for(let x=0;x<512;x+=64){
  ctx.fillStyle=finish.rail;ctx.fillRect(x,0,16,512)
  ctx.fillStyle=finish.seam;ctx.fillRect(x,0,3,512)
  ctx.fillStyle=finish.highlight;ctx.fillRect(x+16,0,4,512)
 }
 for(const y of [0,482]){
  ctx.fillStyle=finish.rail;ctx.fillRect(0,y,512,30)
  ctx.fillStyle=finish.seam;ctx.fillRect(0,y,512,4)
  for(let x=16;x<512;x+=64)ctx.fillRect(x,y+12,6,6)
 }
 const ribs=new T.CanvasTexture(panel)
 ribs.colorSpace=T.SRGBColorSpace;ribs.wrapS=ribs.wrapT=T.RepeatWrapping
 const floor=new T.MeshStandardMaterial({map:ground,color:0xa4bec6,roughness:.95})
 const concrete=new T.MeshStandardMaterial({map:aggregate,vertexColors:true,color:0xd2d9d7,roughness:.92})
 const steel=new T.MeshStandardMaterial({map:ribs,vertexColors:true,color:0x7795a1,roughness:.74})
 const crate=new T.MeshStandardMaterial({map:ribs,vertexColors:true,color:0xc28059,roughness:.85})
 const edge=new T.MeshStandardMaterial({color:0x222f34,roughness:.82})
 const amber=new T.MeshBasicMaterial({color:0xc49b4b})
 const teal=new T.MeshBasicMaterial({color:0x729c9c})
 const paint=new T.MeshBasicMaterial({color:0x9e8560})
 const surface=(mat:T.Material,w:number,h:number,d:number)=>{
  if(mat!==steel&&mat!==concrete&&mat!==crate)return unit
  const geo=unit.clone(),{normal,position,uv}=geo.attributes
  const colors:number[]=[]
  for(let i=0;i<position.count;i++){
   const horizontal=normal.getX(i)?d:w
   const vertical=normal.getY(i)?d:h
   uv.setXY(i,uv.getX(i)*horizontal/3,uv.getY(i)*Math.max(1,Math.round(vertical/3)))
   const value=position.getY(i)>0?1:.48
   colors.push(value,value,value)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geo
 }
 const box=(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>{
  const mesh=new T.Mesh(surface(mat,w,h,d),mat);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);mesh.receiveShadow=true;group.add(mesh);return mesh
 }
 for(const [i,b] of deathmatchFacility.entries()){
  const wall=box(b.y<0?floor:b.material==='steel'?steel:b.material==='crate'?crate:concrete,b.x,b.y,b.z,b.w,b.h,b.d)
  wall.castShadow=b.y>=0
  if(i===0)continue
  if(i<=4){
   box(edge,b.x,b.h,b.z,b.w+.08,.16,b.d+.08)
   box(amber,b.x,.85,b.z,b.w+.025,.10,b.d+.025)
  }
  if(i>=5){
   box(edge,b.x,b.y+b.h/2+.055,b.z,b.w+.06,.12,b.d+.06)
   box(b.material==='steel'?teal:amber,b.x,b.y-b.h/2+.26,b.z,b.w+.018,.07,b.d+.018)
  }
  if(b.material==='steel'&&b.w>2.5&&b.d<1)for(let x=-b.w/2+.38;x<b.w/2-.2;x+=.6)
   box(edge,b.x+x,b.y,b.z,.052,b.h-.2,b.d+.04)
  if(b.material==='steel'&&b.d>2.5&&b.w<1)for(let z=-b.d/2+.38;z<b.d/2-.2;z+=.6)
   box(edge,b.x,b.y,b.z+z,b.w+.04,b.h-.2,.052)
 }
 // Walk-through halls have visibly distinct interiors; decorative lintels
 // stay above player height and never shrink a shared door opening.
 for(const [x,z,w,h,d] of [[-15,-7,14,5,14],[16,8,15,4.6,13]]){
  box(edge,x,h+.19,z,w+.55,.27,d+.55)
  for(let dx=-w/2+.45;dx<w/2;dx+=1.1)box(steel,x+dx,h+.35,z,.082,.11,d+.5)
  for(const side of [-1,1]){
   box(edge,x,h-.2,z+side*d/2,3.83,.44,.65)
   box(amber,x,h-.19,z+side*(d/2+.34),1.5,.11,.06)
   box(edge,x+side*w/2,h-.2,z,.65,.44,3.83)
   box(teal,x+side*(w/2+.34),h-.19,z,.06,.11,1.5)
  }
 }
 for(let i=-10;i<=10;i++)box(paint,0,.006,i*2.65,.074,.012,1.3)
 for(const p of deathmatchSpawns){
  for(const dx of [-.74,.74])box(amber,p.x+dx,.009,p.z,.045,.018,1.55)
 }
 function sign(name:string,x:number,y:number,z:number){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128
  const ctx=canvas.getContext('2d')!;ctx.fillStyle='#142125';ctx.fillRect(0,0,512,128)
  ctx.strokeStyle='#bba36e';ctx.lineWidth=6;ctx.strokeRect(6,6,500,116)
  ctx.fillStyle='#d7c89e';ctx.font='bold 53px sans-serif';ctx.textAlign='center';ctx.fillText(name,256,84)
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(3.4,.85),new T.MeshBasicMaterial({map:t}))
  mesh.position.set(x,y,z);group.add(mesh)
 }
 sign('FABRICATION',-15,3.75,.32)
 sign('STORES',16,3.55,14.84)
 sign('FOUNDRY ANNEX',0,3.2,-31.63)
 return group
}
