import {mkdir,writeFile} from 'node:fs/promises'
import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'

// Exporter expects browser FileReader; Node Blob supplies the same read semantics.
globalThis.FileReader=class{
 readAsArrayBuffer(blob){void blob.arrayBuffer().then(data=>{this.result=data;this.onloadend?.()})}
}
const mat=(name,color,metalness=.2,roughness=.76,emissive=0)=>{
 const m=new T.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity:.65});m.name=name;return m
}
const hull=mat('Powder-coated petrol steel',0x365e66)
const ribs=mat('Smoked gray rib plates',0x26353a)
const amber=mat('Emergency ceramic amber',0xe9aa60,.02,.43,0xb34a10)
const cream=mat('Weathered warning enamel',0xc2bba0)
const mint=mat('Relay phosphor',0x7fbda9,.0,.52,0x19876d)
const cube=new T.BoxGeometry(1,1,1), cylinder=new T.CylinderGeometry(.5,.5,1,10)
const all=new T.Scene();all.name='Deadzone industrial kit'
function group(name){const g=new T.Group();g.name=name;all.add(g);return g}
function shape(g,name,x,y,z,a,h,d,m,geo=cube){
 const o=new T.Mesh(geo,m);o.name=name;o.position.set(x,y,z);o.scale.set(a,h,d);g.add(o);return o
}
const portal=group('LoadingPortal')
for(const p of [-1,1]){
 shape(portal,'Door post',p*2.88,1.64,0,.40,3.27,.58,hull)
 shape(portal,'Post plinth',p*2.88,.18,0,.59,.34,.75,ribs)
 shape(portal,'Front stripe',p*2.88,1.22,.31,.22,.98,.021,amber)
 for(const h of [.73,1.68,2.6])shape(portal,'Steel clip',p*2.88,h,.326,.28,.064,.022,ribs)
 shape(portal,'Frosted emergency lamp',p*2.59,2.91,.34,.14,.41,.14,amber)
}
shape(portal,'Lintel',0,3.34,0,6.22,.36,.67,hull)
shape(portal,'Strip light',0,3.28,.382,1.83,.104,.05,amber)
for(const z of [-.42,.42])shape(portal,'Upper trim',0,3.51,z,5.9,.062,.05,cream)
const supply=group('FieldSupply')
shape(supply,'Supply shell',0,.43,0,1,.86,.64,hull)
shape(supply,'Shock lid',0,.89,0,1.06,.13,.69,ribs)
shape(supply,'Control plate',0,.61,.329,.64,.19,.04,ribs)
shape(supply,'Ready diode',0,.61,.358,.38,.09,.03,mint)
for(const x of [-.36,.36]){
 shape(supply,'Aluminum band',x,.44,.344,.068,.869,.052,cream)
 shape(supply,'Side clip',x,.75,.386,.14,.092,.052,amber)
}
const relay=group('SignalRelay')
shape(relay,'Raised base',0,.14,0,.84,.28,.75,ribs)
shape(relay,'Relief tower',0,.79,0,.54,1.3,.48,hull)
shape(relay,'Processor panel',0,1.08,.256,.44,.31,.07,ribs)
shape(relay,'Phosphor panel',0,1.08,.302,.31,.17,.035,mint)
shape(relay,'Aerial',0,1.68,0,.054,.67,.054,cream,cylinder)
shape(relay,'Aerial cap',0,2.02,0,.093,.093,.093,mint)
for(const x of [-.19,.19])shape(relay,'Cable shroud',x,.46,.282,.07,.71,.068,ribs)
const asset=await new GLTFExporter().parseAsync(all,{binary:true})
const dest=new URL('../client/public/models/',import.meta.url)
await mkdir(dest,{recursive:true})
await writeFile(new URL('deadzone-industrial.glb',dest),Buffer.from(asset))
console.log('Wrote Deadzone industrial kit ('+asset.byteLength+' bytes)')

