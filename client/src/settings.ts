export const SETTINGS_KEY='deadzone.settings'
const VERSION=1

export const graphicsPresets={
 low:{pixelRatio:.75,ambient:2.35,key:1.33,decorativeMotion:false,flash:false},
 medium:{pixelRatio:1.5,ambient:2.05,key:1.63,decorativeMotion:true,flash:true},
 high:{pixelRatio:2,ambient:1.9,key:1.85,decorativeMotion:true,flash:true},
} as const

export type Quality=keyof typeof graphicsPresets
export type Settings={
 sensitivity:number
 fov:number
 masterVolume:number
 sfxVolume:number
 quality:Quality
 crosshair:boolean
 reducedMotion:boolean
}
export const settingRanges={sensitivity:[1,10],fov:[55,105],masterVolume:[0,100],sfxVolume:[0,100]} as const
type StorageAccessor=()=>Pick<Storage,'getItem'|'setItem'>
type RecordFields=Record<string,unknown>
const fields=(value:unknown):RecordFields=>value&&typeof value==='object'&&!Array.isArray(value)?value as RecordFields:{}
const isQuality=(value:unknown):value is Quality=>value==='low'||value==='medium'||value==='high'
const validInteger=(value:unknown,[min,max]:readonly[number,number],fallback:number)=>
 typeof value==='number'&&Number.isInteger(value)&&value>=min&&value<=max?value:fallback

export function defaultSettings(reducedMotion=false):Settings {
 return {sensitivity:4,fov:70,masterVolume:100,sfxVolume:100,quality:'medium',crosshair:true,reducedMotion}
}

function validate(input:unknown,fallback:Settings):Settings {
 const s=fields(input)
 return {
  sensitivity:validInteger(s.sensitivity,settingRanges.sensitivity,fallback.sensitivity),
  fov:validInteger(s.fov,settingRanges.fov,fallback.fov),
  masterVolume:validInteger(s.masterVolume,settingRanges.masterVolume,fallback.masterVolume),
  sfxVolume:validInteger(s.sfxVolume,settingRanges.sfxVolume,fallback.sfxVolume),
  quality:isQuality(s.quality)?s.quality:fallback.quality,
  crosshair:typeof s.crosshair==='boolean'?s.crosshair:fallback.crosshair,
  reducedMotion:typeof s.reducedMotion==='boolean'?s.reducedMotion:fallback.reducedMotion,
 }
}

export function createSettings(storage:StorageAccessor,reducedMotion=false){
 const defaults=defaultSettings(reducedMotion)
 let current=defaults
 try{
  const saved=fields(JSON.parse(storage().getItem(SETTINGS_KEY)??'null'))
  if(saved.version===VERSION)current=validate(saved.settings,defaults)
 }catch{/* Storage may be disabled or the saved record may be corrupt. */}
 function store(next:Settings){
  current=next
  try{storage().setItem(SETTINGS_KEY,JSON.stringify({version:VERSION,settings:current}))}
  catch{/* Settings still apply for this visit. */}
 }
 return {
  get:()=>({...current}),
  update(patch:Partial<Settings>){store(validate({...current,...patch},current))},
  reset(){store(defaults)},
 }
}
