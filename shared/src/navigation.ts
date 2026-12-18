import { facility,type Box } from './facility'

type Point = {x:number;z:number}
/** Build a cached walkable grid for one arena and capsule clearance. */
export function createNavigation(geometry:readonly Box[],bounds:{x:number;z:number},clearance=.39){
const walls = geometry.filter(b=>b.y+b.h/2>.25&&b.y-b.h/2<2)
const inside = (x:number,z:number) => Math.abs(x)<bounds.x&&Math.abs(z)<bounds.z
const walkable = (x:number,z:number,r=clearance) =>
 inside(x,z)&&!walls.some(b=>Math.abs(x-b.x)<b.w/2+r&&Math.abs(z-b.z)<b.d/2+r)

// Swept segment against the exact same expanded boxes used for occupancy.
// Point-only probes let a route see around a corner that movement cannot clear.
function clearSegment(x:number,z:number,gx:number,gz:number,r=clearance) {
 if(!inside(x,z)||!inside(gx,gz))return false
 const dx=gx-x,dz=gz-z
 for(const b of walls){
  const left=b.x-b.w/2-r,right=b.x+b.w/2+r,near=b.z-b.d/2-r,far=b.z+b.d/2+r
  if((x<=left&&gx<=left)||(x>=right&&gx>=right)||(z<=near&&gz<=near)||(z>=far&&gz>=far))continue
  const a=dx?(left-x)/dx:-Infinity,c=dx?(right-x)/dx:Infinity
  const d=dz?(near-z)/dz:-Infinity,f=dz?(far-z)/dz:Infinity
  if(Math.max(0,Math.min(a,c),Math.min(d,f))<Math.min(1,Math.max(a,c),Math.max(d,f)))return false
 }
 return true
}

const mx=Math.ceil(bounds.x),mz=Math.ceil(bounds.z),sizeX=2*mx+1,sizeZ=2*mz+1
const points=Array.from({length:sizeX*sizeZ},(_,i)=>({x:i%sizeX-mx,z:Math.floor(i/sizeX)-mz}))
const mask=points.map(p=>walkable(p.x,p.z))
const neighbors=points.map((p,i)=>{
 if(!mask[i])return []
 return [p.x===-mx?-1:i-1,p.x===mx?-1:i+1,i-sizeX,i+sizeX].filter(j=>
  mask[j]&&clearSegment(p.x,p.z,points[j].x,points[j].z))
})

function anchor(x:number,z:number,connect:(p:Point)=>boolean){
 let best=Infinity,at=-1
 const cx=Math.round(x),cz=Math.round(z)
 for(let iz=Math.max(-mz,cz-3);iz<=Math.min(mz,cz+3);iz++){
  for(let ix=Math.max(-mx,cx-3);ix<=Math.min(mx,cx+3);ix++){
   const i=(iz+mz)*sizeX+ix+mx,d=(ix-x)**2+(iz-z)**2
   if(mask[i]&&d<best&&connect(points[i])){best=d;at=i}
  }
 }
 return at
}

function route(x:number,z:number,gx:number,gz:number):Point[]{
 const start=anchor(x,z,p=>clearSegment(x,z,p.x,p.z))
 const reachableGoal=walkable(gx,gz)?anchor(gx,gz,p=>clearSegment(p.x,p.z,gx,gz)):-1
 // The player capsule can fit slightly closer to objects than an enemy.
 // Reach a nearby visible cell; if the target is truly inaccessible, wait
 // on reachable ground and retry instead of walking into the obstacle.
 const visibleGoal=reachableGoal>=0?reachableGoal:walkable(gx,gz,0)?anchor(gx,gz,p=>clearSegment(p.x,p.z,gx,gz,0)):-1
 const goal=visibleGoal>=0?visibleGoal:anchor(gx,gz,()=>true)
 if(start<0||goal<0)return []

 const seen=new Int32Array(points.length).fill(-1),queue=[start]
 seen[start]=start
 for(let i=0;i<queue.length&&seen[goal]<0;i++){
  const n=queue[i]
  for(const m of neighbors[n]){
   if(seen[m]>=0)continue
   seen[m]=n;queue.push(m)
  }
 }
 if(seen[goal]<0)return []
 const path=[points[goal]]
 for(let n=goal;n!==start;){n=seen[n];path.push(points[n])}
 path.reverse()
 if(path[0].x===x&&path[0].z===z)path.shift()
 if(reachableGoal>=0&&(points[goal].x!==gx||points[goal].z!==gz))path.push({x:gx,z:gz})
 return path
}

return {walkable,clearSegment,route}
}

export const {walkable,clearSegment,route}=createNavigation(facility,{x:17.2,z:19.2})
