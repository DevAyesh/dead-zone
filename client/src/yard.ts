import * as T from 'three'
import { facility, landmarks, type Box } from '../../shared/src/facility'

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// The panorama moves with the eye. Only the playable geometry has parallax.
export function createFoundrySky(scene: T.Object3D) {
  const clouds = new T.TextureLoader().load('/refinery.webp')
  clouds.colorSpace = T.SRGBColorSpace
  clouds.wrapS = T.MirroredRepeatWrapping
  clouds.repeat.set(2, 1)
  clouds.offset.set(-1.1, 0)
  const sky = new T.Mesh(new T.SphereGeometry(78, 64, 48), new T.MeshBasicMaterial({
    map: clouds, fog: false, toneMapped: false, depthWrite: false,
  }))
  const uv = sky.geometry.attributes.uv
  for (let i=0; i<uv.count; i++) {
    const v=uv.getY(i)*2.65-1.13
    uv.setY(i,v>.78 ? 1-.22*Math.exp(-4.54*(v-.78)) : v)
  }
  sky.geometry.scale(-1, 1, 1)
  sky.renderOrder = -5
  scene.add(sky)
  return sky
}

export function createYard(scene: T.Object3D) {
  const sky=createFoundrySky(scene)
  const loader=new T.TextureLoader()
  const concrete = loader.load('/concrete.webp')
  concrete.colorSpace = T.SRGBColorSpace
  concrete.wrapS = concrete.wrapT = T.RepeatWrapping
  concrete.anisotropy = 4
  const floor = new T.MeshPhongMaterial({ map: concrete, color: 0xadbcc3, specular: 0x50616a, shininess: 22 })
  const wall = new T.MeshPhongMaterial({ map: concrete, color: 0x8499a1 })
  const panels = paint(512, 512, c => {
    c.fillStyle = '#486169'
    c.fillRect(0,0,512,512)
    for (let x=0; x<512; x+=32) {
      c.fillStyle = '#2f424a'
      c.fillRect(x,0,9,512)
      c.fillStyle = '#63787b'
      c.fillRect(x+9,0,3,512)
    }
    for (let i=0; i<3800; i++) {
      c.fillStyle = i%2 ? '#160f0b09' : '#fff4dc06'
      c.fillRect((i*377)%512, (i*157.23)%512, 1+(i%4), i%73)
    }
    const shade = c.createLinearGradient(0,0,0,512)
    shade.addColorStop(0,'#020911a0')
    shade.addColorStop(.3,'#111b2100')
    shade.addColorStop(.8,'#111b2100')
    shade.addColorStop(1,'#070909ca')
    c.fillStyle=shade
    c.fillRect(0,0,512,512)
  })
  panels.wrapS = panels.wrapT = T.RepeatWrapping
  const steel = new T.MeshPhongMaterial({map: panels})
  const crate = new T.MeshPhongMaterial({color:0xb67932, map:concrete})

  function structure(b: Box) {
    const geo = new T.BoxGeometry(b.w,b.h,b.d)
    const mat = b.y < 0 ? floor : b.material==='steel' ? steel : b.material==='crate' ? crate : wall
    // Use world-space tiling even on long narrow walls.
    const { position, normal, uv } = geo.attributes
    for (let i=0; i<position.count; i++) {
      const u = normal.getX(i) ? position.getZ(i) : position.getX(i)
      const v = normal.getY(i) ? position.getZ(i) : position.getY(i)
      uv.setXY(i, u/5, mat===steel ? v/b.h+.5 : v/5)
    }
    const mesh = new T.Mesh(geo,mat)
    mesh.position.set(b.x,b.y,b.z)
    mesh.castShadow = b.y >= 0
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const props = facility.filter(b =>
    (b.z===landmarks.portal.z && Math.abs(b.x)===2.88) ||
    (b.z===landmarks.supply.z && b.x===landmarks.supply.x) ||
    (b.z===landmarks.relay.z && b.x===landmarks.relay.x))
  for (const b of facility) if (!props.includes(b)) structure(b)

  const relayConcrete=loader.load(import.meta.env.BASE_URL+'relay/concrete047b.webp')
  relayConcrete.colorSpace=T.SRGBColorSpace;relayConcrete.anisotropy=4
  const relayPanel=new T.Mesh(new T.PlaneGeometry(5,4.8),new T.MeshPhongMaterial({map:relayConcrete,color:0xa4a9a4,shininess:11}))
  relayPanel.name='Relay apron · Concrete 047 B';relayPanel.rotation.x=-Math.PI/2
  relayPanel.position.set(0,.002,1);relayPanel.receiveShadow=true;scene.add(relayPanel)
  // One transparent ground decal for the whole site, including contact shadows.
  const markings = paint(1800,2000,c => {
    c.translate(900,1000)
    c.scale(50,50)
    c.fillStyle='#d99737aa'
    for (const side of [-1,1]) {
      c.fillRect(side*3-.05,-18,.1,37)
      c.fillRect(side*3.23-.02,-18,.04,37)
      for (let i=0; i<12; i++) c.fillRect(side*6, -18+i*3, .14, 1.6)
      for (const z of [4.25,-3,16]) {
        c.save()
        c.translate(side*3.34,z)
        c.transform(side,0,.55*side,1,0,0)
        for (let x=0; x<3; x+=.52) c.fillRect(x,0,.26,.67)
        c.restore()
      }
    }
    for (let z=-18; z<19; z+=2.6) c.fillRect(-.06,z,.12,1.14)
    c.fillStyle='#e4d5ae66'
    for (const x of [-1.6,1.6]) {
      c.beginPath()
      c.moveTo(x,6.8); c.lineTo(x+.5,7.55); c.lineTo(x+.17,7.55)
      c.lineTo(x+.17,8.4); c.lineTo(x-.17,8.4); c.lineTo(x-.17,7.55)
      c.lineTo(x-.5,7.55); c.fill()
    }
    // Scuffed bay edges and short caution stripes guide the eye without
    // duplicating the bright gameplay ring at the relay.
    c.strokeStyle='#172023b8';c.lineWidth=.035;c.strokeRect(-2.5,-1.4,5,4.8)
    c.strokeStyle='#d5ac69a3';c.lineWidth=.045
    for(const x of [-2.34,2.34]){
      c.beginPath();c.moveTo(x,-1.21);c.lineTo(x,3.18);c.stroke()
      c.save();c.translate(x,3.07);c.fillStyle='#d5ac697b'
      for(let i=0;i<4;i++){c.fillRect(-.19,-i*.19,.39,.065)}
      c.restore()
    }
    c.globalCompositeOperation='destination-out'
    for(let i=0; i<20000; i++) c.fillRect(((i*973)%1000-500)*.014, ((i*i*13+i)%1999-1000)*.02, .013*(1+i%5), .02)
    c.globalCompositeOperation='source-over'
    c.fillStyle='#03080888'
    for (const b of facility) {
      if (b.y<0) continue
      c.shadowColor='#020606e0'
      c.shadowBlur=35
      c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
      c.shadowBlur=9
      c.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d)
    }
  })
  const ground = new T.Mesh(new T.PlaneGeometry(36,40),new T.MeshBasicMaterial({
    map:markings, transparent:true, depthWrite:false,
  }))
  ground.rotation.x=-Math.PI/2
  ground.position.y=.006
  scene.add(ground)
  return { sky, fallback: () => props.forEach(structure) }
}
