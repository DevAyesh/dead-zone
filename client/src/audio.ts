import { agents,isFire,isReload,type Gear } from '../../shared/src/combat'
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
 function gear(g:Gear){
  if(isFire(g)){const i=agents.indexOf(g.active)
   note([255,203,291,146,340,560,380][i],[112,78,140,50,128,223,210][i],.38,.10,0,'triangle')
   if(i<5)grit([1200,900,1510,680,1770][i],.34)
  }else if(isReload(g)){note(670,530,.16,.062);note(460,330,.13,.056,.095);grit(1450,.13)}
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
 function distantShot(distance:number){
  const volume=.24/(1+distance/12)
  note(184,64,volume,.12,0,'triangle')
  grit(840,volume)
 }
 return {unlock,gear,cue,reset,distantShot,setVolumes(masterLevel:number,sfxLevel:number){
  masterVolume=masterLevel;sfxVolume=sfxLevel
  if(audio&&master&&effects){
   master.gain.setTargetAtTime(.22*masterVolume,audio.currentTime,.012)
   effects.gain.setTargetAtTime(sfxVolume,audio.currentTime,.012)
  }
 }}
}

