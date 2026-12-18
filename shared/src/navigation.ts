import { facility } from './facility'

type Point = {x:number;z:number}
const clearance = .39
const walls = facility.filter(b=>b.y+b.h/2>.25&&b.y-b.h/2<2)
const inside = (x:number,z:number) => Math.abs(x)<17.2&&Math.abs(z)<19.2
export const walkable = (x:number,z:number,r=clearance) =>
 inside(x,z)&&!walls.some(b=>Math.abs(x-b.x)<b.w/2+r&&Math.abs(z-b.z)<b.d/2+r)

// Swept segment against the exact same expanded boxes used for occupancy.
// Point-only probes let a route see around a corner that movement cannot clear.
export function clearSegment(x:number,z:number,gx:number,gz:number,r=clearance) {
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

const sizeX=37,sizeZ=39
const points=Array.from({length:sizeX*sizeZ},(_,i)=>({x:i%sizeX-18,z:Math.floor(i/sizeX)-19}))
const mask=points.map(p=>walkable(p.x,p.z))
const neighbors=points.map((p,i)=>{
 if(!mask[i])return []
 return [p.x===-18?-1:i-1,p.x===18?-1:i+1,i-sizeX,i+sizeX].filter(j=>
  mask[j]&&clearSegment(p.x,p.z,points[j].x,points[j].z))
})

function anchor(x:number,z:number,connect:(p:Point)=>boolean){
 let best=Infinity,at=-1
 const cx=Math.round(x),cz=Math.round(z)
 for(let iz=Math.max(-19,cz-3);iz<=Math.min(19,cz+3);iz++){
  for(let ix=Math.max(-18,cx-3);ix<=Math.min(18,cx+3);ix++){
   const i=(iz+19)*sizeX+ix+18,d=(ix-x)**2+(iz-z)**2
   if(mask[i]&&d<best&&connect(points[i])){best=d;at=i}
  }
 }
 return at
}

export function route(x:number,z:number,gx:number,gz:number):Point[]{
 const start=anchor(x,z,p=>clearSegment(x,z,p.x,p.z))
 const reachableGoal=walkable(gx,gz)?anchor(gx,gz,p=>clearSegment(p.x,p.z,gx,gz)):-1
 // The player capsule can fit slightly closer to objects than an enemy.
 // Reach a nearby visible cell; if the target is truly inaccessible, wait
 // on reachable ground and retry instead of walking into the obstacle.
 const visibleGoal=reachableGoal>=0?reachableGoal:walkable(gx,gz,0)?anchor(gx,gz,p=>clearSegment(p.x,p.z,gx,gz,0)):-1
 const goal=visibleGoal>=0?visibleGoal:anchor(gx,gz,()=>true)
 if(start<0||goal<0)return []

 const seen=new Int16Array(points.length).fill(-1),queue=[start]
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
