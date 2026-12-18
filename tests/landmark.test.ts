import { readFileSync } from 'node:fs'
import { expect,it } from 'vitest'
it('ships an original compact GLB with three named industrial landmarks',()=>{
 const bytes=readFileSync(new URL('../client/public/models/deadzone-industrial.glb',import.meta.url))
 expect(bytes.subarray(0,4).toString()).toBe('glTF')
 expect(bytes.readUInt32LE(4)).toBe(2)
 expect(bytes.readUInt32LE(8)).toBe(bytes.length)
 expect(bytes.length).toBeLessThan(150_000)
 const m=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
 const names=m.nodes.map((n:{name?:string})=>n.name)
 expect(names).toEqual(expect.arrayContaining(['LoadingPortal','FieldSupply','SignalRelay']))
 expect(m.images??[]).toHaveLength(0)
})
