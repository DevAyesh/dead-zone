import { type Item,isFire,isReload,type Gear } from '../../shared/src/combat'
type Cue='wave'|'clear'|'extract'|'hurt'|'security-alert'|'security-release'
export function createAudio(){
 let audio:AudioContext|undefined, master:GainNode|undefined, effects:GainNode|undefined, noise:AudioBuffer|undefined
 let masterVolume=1,sfxVolume=1
 const voices=new Map<AudioScheduledSourceNode,()=>void>()
 function track(source:AudioScheduledSourceNode,...nodes:AudioNode[]){
  const dispose=()=>{source.disconnect();for(const node of nodes)node.disconnect();voices.delete(source)}
  voices.set(source,dispose);source.onended=dispose
 }
 function reset(){
  for(const [source,dispose] of voices){source.onended=null;source.stop();dispose()}
 }
 async function unlock(){
  try{
   audio??=new AudioContext()
   if(!master){
    master=audio.createGain();master.gain.value=.22*masterVolume;master.connect(audio.destination)
    effects=audio.createGain();effects.gain.value=sfxVolume;effects.connect(master)
    noise=audio.createBuffer(1,Math.round(audio.sampleRate*.095),audio.sampleRate)
    const channel=noise.getChannelData(0)
    let x=31
    for(let i=0;i<channel.length;i++){x=(Math.imul(x,1664525)+1013904223)>>>0;channel[i]=(x/4294967296*2-1)*(1-i/channel.length)}
   }
   await audio.resume()
  }catch{}
 }
 function note(start:number,end:number,volume:number,duration:number,delay=0,type:OscillatorType='sine'){
  if(!audio||!effects||audio.state!=='running')return
  const osc=audio.createOscillator(),envelope=audio.createGain(),at=audio.currentTime+delay
  osc.type=type;osc.frequency.setValueAtTime(start,at);osc.frequency.exponentialRampToValueAtTime(end,at+duration)
  envelope.gain.setValueAtTime(.0001,at);envelope.gain.exponentialRampToValueAtTime(volume,at+.009);envelope.gain.exponentialRampToValueAtTime(.0001,at+duration)
  osc.connect(envelope);envelope.connect(effects);track(osc,envelope);osc.start(at);osc.stop(at+duration+.02)
 }
 function grit(frequency:number,volume:number){
  if(!audio||!effects||!noise||audio.state!=='running')return
  const sample=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain()
  filter.type='bandpass';filter.frequency.value=frequency;filter.Q.value=.55
  sample.buffer=noise;gain.gain.value=volume
  sample.connect(filter);filter.connect(gain);gain.connect(effects);track(sample,filter,gain);sample.start()
 }
 function shot(item:Item,gain:number){
  switch(item){
   case 'pistol':
    grit(2600,.55*gain);note(390,115,.34*gain,.095,0,'triangle');break
   case 'rifle':
    grit(1250,.63*gain);note(175,52,.44*gain,.19)
    note(810,180,.11*gain,.04,.054,'square');break
   case 'smg':
    grit(4050,.31*gain);note(540,145,.16*gain,.055,0,'sawtooth');break
   case 'shotgun':
    grit(620,.95*gain);grit(1950,.52*gain);note(128,34,.7*gain,.39)
    note(340,110,.13*gain,.095,.28,'sawtooth');note(250,530,.1*gain,.085,.41,'square');break
   case 'marksman':
    grit(3300,.85*gain);note(230,42,.53*gain,.32)
    for(const delay of [.13,.26,.39])note(760,96,.023*gain/delay,.21,delay,'triangle')
    break
   case 'melee':grit(440,.35*gain);note(530,93,.22*gain,.16);break
   case 'healing':break
  }
 }
 function gear(g:Gear){
  if(isFire(g))shot(g.active,1)
  else if(isReload(g)){note(670,530,.16,.062);note(460,330,.13,.056,.095);grit(1450,.13)}
  else note(580,745,.16,.095)
 }
 function cue(c:Cue){
  if(c==='wave'){note(330,227,.16,.29);note(300,203,.15,.31,.23);return}
  if(c==='security-alert'){note(490,719,.20,.13,0,'triangle');note(630,814,.18,.13,.16);return}
  if(c==='security-release'){note(252,85,.28,.16,0,'triangle');grit(1100,.15);return}
  if(c==='hurt'){note(123,64,.20,.16,0,'triangle');return}
  const scores=c==='clear'?[392,494,588]:[440,554,659]
  scores.forEach((n,i)=>note(n,n*1.015,.17,.36,i*.085))
 }
 function distantShot(distance:number,weapon:Item='rifle'){
  shot(weapon,.64/(1+distance/12))
 }
 return {unlock,gear,cue,reset,distantShot,setVolumes(masterLevel:number,sfxLevel:number){
  masterVolume=masterLevel;sfxVolume=sfxLevel
  if(audio&&master&&effects){
   master.gain.setTargetAtTime(.22*masterVolume,audio.currentTime,.012)
   effects.gain.setTargetAtTime(sfxVolume,audio.currentTime,.012)
  }
 }}
}

