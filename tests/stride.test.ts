import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'
import {Group,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {animatePeer} from '../client/src/stride'

it('moves each worker independently and returns the feet to rest',async()=>{
 const bytes=readFileSync(new URL('../client/public/relay/security-worker.glb',import.meta.url))
 const asset=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')
 const moving=new Group(),idle=new Group()
 const walk=animatePeer(moving,asset),stand=animatePeer(idle,asset)
 const foot=(root:Group)=>root.getObjectByName('FootL')!.getWorldPosition(new Vector3())
 const advance=(distance:number)=>{
  walk(distance,1/60,false,false)
  stand(0,1/60,false,false)
 }
 for(let i=0;i<12;i++)advance(.04)
 expect(foot(moving).distanceTo(foot(idle))).toBeGreaterThan(.1)
 for(let i=0;i<60;i++)advance(0)
 expect(foot(moving).distanceTo(foot(idle))).toBeLessThan(.001)
})
