import { describe, expect, it } from 'vitest'
import { createSettings, defaultSettings, SETTINGS_KEY } from '../client/src/settings'

function store(initial?:string) {
 const entries=new Map<string,string>(initial===undefined?[]:[[SETTINGS_KEY,initial]])
 return {getItem:(key:string)=>entries.get(key)??null,setItem:(key:string,value:string)=>{entries.set(key,value)}}
}

describe('gameplay preferences',()=>{
 it('round-trips only supported fields in a versioned record',()=>{
  const storage=store()
  const first=createSettings(()=>storage)
  first.update({sensitivity:9,fov:96,masterVolume:0,sfxVolume:52,quality:'high',crosshair:false,reducedMotion:true})
  expect(createSettings(()=>storage).get()).toEqual({
   sensitivity:9,fov:96,masterVolume:0,sfxVolume:52,quality:'high',crosshair:false,reducedMotion:true
  })
  expect(JSON.parse(storage.getItem(SETTINGS_KEY)!)).toMatchObject({version:1})
  storage.setItem(SETTINGS_KEY,JSON.stringify({version:1,settings:{...first.get(),sessionToken:'not-a-setting'}}))
  const loaded=createSettings(()=>storage)
  loaded.update({sensitivity:8})
  expect(storage.getItem(SETTINGS_KEY)).not.toContain('sessionToken')
 })
 it('defaults individual invalid fields while preserving valid false/zero',()=>{
  const storage=store(JSON.stringify({version:1,settings:{sensitivity:99,fov:'80',masterVolume:0,sfxVolume:-1,quality:'ultra',crosshair:false,reducedMotion:'true'}}))
  expect(createSettings(()=>storage,true).get()).toEqual({...defaultSettings(true),masterVolume:0,crosshair:false})
 })
 it('recovers from corrupted JSON and unknown versions',()=>{
  for(const value of ['{', 'null', '{"version":2,"settings":{"sensitivity":9}}']){
   expect(createSettings(()=>store(value)).get()).toEqual(defaultSettings())
  }
 })
 it('resets and persists defaults with system motion preference',()=>{
  const storage=store()
  const settings=createSettings(()=>storage,true)
  settings.update({quality:'low',reducedMotion:false})
  settings.reset()
  expect(settings.get()).toEqual(defaultSettings(true))
  expect(createSettings(()=>storage,true).get()).toEqual(defaultSettings(true))
 })
 it('retains in-memory changes even if accessing or writing storage fails',()=>{
  const denied=()=>{throw Error('storage disabled')}
  for(const storage of [denied,()=>({getItem:()=>null,setItem:denied})]){
   const settings=createSettings(storage)
   expect(()=>settings.update({sensitivity:7})).not.toThrow()
   expect(settings.get().sensitivity).toBe(7)
  }
 })
})
