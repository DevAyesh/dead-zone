import { deathmatchFacility,deathmatchBounds } from '../../shared/src/deathmatch-map'
import { agents, itemLabels, tuning, type Gear, type Item } from '../../shared/src/combat'
import { facility, bounds } from '../../shared/src/facility'
import { EXTRACTION, SUPPLY, SUPPLY_COST, RELAY } from '../../shared/src/operation'

const silhouettes: Record<Item, string> = {
  pistol: 'M10 8h4V6h3v2h26v9H26l-4 7h-4l-2 8H6l5-16H8ZM19 17l-1 5h3l3-5Z',
  rifle: 'M1 12h10l3-3h6V6h9v3h16v4h10v3H37v3h-5l3 9-6 2-4-11h-4l-3 9h-6l4-10h-6l-9 6Z',
  smg: 'M4 11h8l3-3h23v3h12v6H38v3h-8l-1 11h-6l1-11h-6l-3 8H8l4-12H5v5H2V11Z',
  shotgun: 'M1 20l15-9h35V9h3v6H44v5H27v-3H17l-4 4-3-1-8 8Z',
  marksman: 'M1 14h17v-3h-4V6h5v1h10V5h5v6h-9v3h26v-2h4v5H38l-5 3h-6v6h-5v-6h-5l-3 8H9l3-9-11 5Z',
  melee: 'M14 28 33 9l-4-4 5-4 12 12-5 5-4-5-19 20-6-1Z',
  healing: 'M14 7h6V4h16v3h6l2 3v19H12V10ZM22 7h12V6H22Zm4 4v5h-5v4h5v5h4v-5h5v-4h-5v-5Z',
}
const svgNS='http://www.w3.org/2000/svg'
const byId=(id:string)=>document.getElementById(id)!

export function mountGear(status: HTMLElement) {
  const slots=agents.map((id,i)=>{
    const slot=document.createElement('li')
    slot.setAttribute('aria-label', (i+1)+' '+itemLabels[id])
    const svg=document.createElementNS(svgNS,'svg')
    svg.setAttribute('viewBox','0 0 56 34')
    const path=document.createElementNS(svgNS,'path')
    path.setAttribute('d',silhouettes[id])
    path.setAttribute('fill-rule','evenodd')
    svg.append(path)
    slot.append(String(i+1),svg)
    document.querySelector('#controls ol')!.append(slot)
    return slot
  })
  const find=(selector:string)=>status.querySelector<HTMLElement>(selector)!
  const item=find('.weapon-name'), ammo=find('.rounds'), reload=find('.reload')
  const health=find('.health'), armor=find('.armor'), magazine=find('.magazine')
  const remaining=document.createElement('small')
  const count=document.createElement('span')
  ammo.append(count,remaining)
  let previous:Item|undefined
  let previousRounds=-1
  function vital(element:HTMLElement, label:string, value:number){
    const text=element.querySelector('span:last-child')!
    if(text.textContent===label+value)return
    text.textContent=label+value
    element.style.setProperty('--value',value+'%')
  }
  return (gear:Gear)=>{
    const active=gear.active
    const rounds=gear.rounds[active]
    const capacity=tuning[active].capacity
    if(previous!==active){
      slots.forEach((slot,i)=>slot.setAttribute('aria-current',String(agents[i]===active)))
      item.textContent=itemLabels[active]
      status.dataset.active=active
      magazine.hidden=!capacity
      magazine.style.setProperty('--capacity', String(capacity))
      previous=active
      previousRounds=-1
    }
    const quantity=capacity?String(rounds):active==='healing'?gear.kits+' PATCHES':'MELEE'
    if(count.textContent!==quantity)count.textContent=quantity
    const reserve=capacity?' / '+gear.reserve[active]:''
    if(remaining.textContent!==reserve)remaining.textContent=reserve
    if(previousRounds!==rounds){
      previousRounds=rounds
      status.dataset.ammo=String(rounds)
      magazine.style.setProperty('--value', (capacity?rounds/capacity*100:0)+'%')
      ammo.classList.toggle('critical',!!capacity && rounds<=capacity*.2)
    }
    vital(health,'HP ',gear.health)
    vital(armor,'ARMOR ',gear.shield)
    health.classList.toggle('critical',gear.health<=25)
    const state=gear.reloadTicks?' · RELOADING':''
    if(reload.textContent!==state)reload.textContent=state
  }
}

export function mountNavigation(){
  const map=byId('plan') as HTMLCanvasElement
  const c=map.getContext('2d')!
  function background(annex:boolean) {
    const size=annex?deathmatchBounds:bounds
    const boxes=annex?deathmatchFacility:facility
    const scale=map.width/(size.z*2+4)
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,map.width,map.height)
    c.translate(map.width/2,map.height/2);c.scale(scale,scale)
    c.fillStyle='#a6dce320'
    for(let i=-size.z;i<=size.z;i+=5){
      c.fillRect(-size.x,i,size.x*2,.1)
      c.fillRect(i,-size.z,.1,size.z*2)
    }
    for(const b of boxes){
      if(b.y<0)continue
      c.fillStyle=b.material==='crate'?'#a69a7d':'#9caeaf'
      c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
    }
    return {scale,image:c.getImageData(0,0,map.width,map.height)}
  }
  let {scale,image:base}=background(false),isAnnex=false
  const arrow=byId('map-player'), heading=byId('heading'), bearings=byId('bearings')
  const cardinal=['N','NE','E','SE','S','SW','W','NW']
  for(let i=-3;i<=11;i++){
    const marker=document.createElement('span')
    marker.style.left=i*6+'em'
    marker.textContent=cardinal[(i+8)%8]
    bearings.append(marker)
  }
  const hint=byId('interaction'),sector=document.querySelector<HTMLElement>('#hud .sector')!
  let lastHeading=-1, lastPhase=''
  return (x:number,z:number,yaw:number,phase='training',living=true)=>{
    if((phase==='deathmatch')!==isAnnex){
      isAnnex=phase==='deathmatch';({scale,image:base}=background(isAnnex));lastPhase=''
      map.setAttribute('aria-label',isAnnex?'Foundry Annex floor plan':'Foundry 07 floor plan')
      sector.textContent=isAnnex?'Foundry Annex':'Foundry 07'
    }
    const atSupply=phase!=='training'&&phase!=='deathmatch' && living && Math.hypot(x-SUPPLY.x,z-SUPPLY.z)<=SUPPLY.radius
    const action=atSupply?'[E] Resupply · '+SUPPLY_COST+' credits':''
    if(hint.textContent!==action)hint.textContent=action
    if(lastPhase!==phase){
      c.putImageData(base,0,0)
      if(phase!=='training'&&phase!=='deathmatch'){
        for(const zone of [SUPPLY,phase==='extracting'?EXTRACTION:RELAY]){
          c.fillStyle=zone===SUPPLY?'#ffc259':'#6afadf'
          c.beginPath();c.arc(zone.x,zone.z,1.25,0,2*Math.PI);c.fill()
        }
      }
      lastPhase=phase
    }
    arrow.style.left=(50+x*scale/map.width*100)+'%'
    arrow.style.top=(50+z*scale/map.width*100)+'%'
    const angle=(Math.round(-yaw*180/Math.PI)%360+360)%360
    if(lastHeading===angle)return
    heading.textContent=String(angle).padStart(3,'0')+'°'
    arrow.style.transform='translate(-50%,-50%) rotate('+angle+'deg)'
    bearings.style.transform='translateX('+(-angle/45*6)+'em)'
    lastHeading=angle
  }
}
