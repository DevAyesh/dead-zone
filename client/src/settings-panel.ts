import { createSettings, graphicsPresets, settingRanges, type Quality, type Settings } from './settings'

export function mountSettings(sensitivity:HTMLInputElement,onChange:(settings:Settings)=>void){
 const store=createSettings(()=>window.localStorage,window.matchMedia('(prefers-reduced-motion: reduce)').matches)
 const details=document.createElement('details')
 details.className='game-settings'
 const summary=document.createElement('summary')
 summary.textContent='Settings'
 const panel=document.createElement('fieldset')
 const legend=document.createElement('legend')
 legend.textContent='Game preferences'
 panel.append(legend)
 details.append(summary,panel)
 sensitivity.closest('label')!.replaceWith(details)

 const sync:Array<(settings:Settings)=>void>=[]
 function refresh(){
  const current=store.get()
  for(const apply of sync)apply(current)
  onChange(current)
 }
 function update(patch:Partial<Settings>){store.update(patch);refresh()}
 function labelled(text:string,control:HTMLElement){
  const label=document.createElement('label')
  label.append(text,control)
  panel.append(label)
  return label
 }
 function slider(key:keyof typeof settingRanges,text:string,unit:string,input=document.createElement('input')){
  const [min,max]=settingRanges[key]
  input.type='range';input.min=String(min);input.max=String(max);input.step='1'
  const output=document.createElement('span')
  output.className='setting-value'
  output.setAttribute('aria-hidden','true')
  labelled(text,input).append(output)
  input.addEventListener('input',()=>update({[key]:input.valueAsNumber}))
  sync.push(s=>{
   input.value=String(s[key]);output.textContent=s[key]+unit
   input.setAttribute('aria-valuetext',output.textContent)
  })
 }
 slider('sensitivity','Mouse sensitivity','',sensitivity)
 slider('fov','Field of view','°')
 slider('masterVolume','Master volume','%')
 slider('sfxVolume','Sound effects volume','%')
 const quality=document.createElement('select')
 for(const key of Object.keys(graphicsPresets)){
  const option=document.createElement('option')
  option.value=key;option.textContent=key[0].toUpperCase()+key.slice(1)
  quality.append(option)
 }
 labelled('Graphics quality',quality)
 quality.addEventListener('change',()=>update({quality:quality.value as Quality}))
 sync.push(s=>{quality.value=s.quality})

 function checkbox(key:'crosshair'|'reducedMotion',name:string){
  const input=document.createElement('input')
  input.type='checkbox'
  labelled(name,input).className='setting-toggle'
  input.addEventListener('change',()=>update({[key]:input.checked}))
  sync.push(s=>{input.checked=s[key]})
 }
 checkbox('crosshair','Show crosshair')
 checkbox('reducedMotion','Reduce motion')

 const actions=document.createElement('div')
 actions.className='actions'
 const fullscreen=document.createElement('button'),reset=document.createElement('button'),status=document.createElement('small')
 fullscreen.type=reset.type='button'
 fullscreen.textContent='Fullscreen';reset.textContent='Reset settings'
 status.setAttribute('role','status')
 fullscreen.disabled=!document.fullscreenEnabled
 if(fullscreen.disabled)status.textContent='Fullscreen is unavailable in this browser context.'
 const syncFullscreen=()=>fullscreen.setAttribute('aria-pressed',String(Boolean(document.fullscreenElement)))
 syncFullscreen()
 document.addEventListener('fullscreenchange',syncFullscreen)
 fullscreen.addEventListener('click',async()=>{
  try{
   if(document.fullscreenElement)await document.exitFullscreen()
   else await document.documentElement.requestFullscreen()
   status.textContent=''
  }catch{status.textContent='Could not change fullscreen. Try opening the game in its own tab.'}
 })
 reset.addEventListener('click',()=>{store.reset();refresh();status.textContent='Settings reset.'})
 actions.append(fullscreen,reset);panel.append(actions,status)
 refresh()
}
