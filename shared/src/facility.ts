export type Box = { x: number; y: number; z: number; w: number; h: number; d: number; material: 'concrete' | 'steel' | 'crate' }
export const spawn = { x: 0, y: 1, z: 13 }
export const bounds = { x: 18, z: 20 }
export const landmarks = {
 portal:{asset:'LoadingPortal',x:0,z:3.4},
 supply:{asset:'FieldSupply',x:1.22,z:9.78},
 relay:{asset:'SignalRelay',x:-.92,z:1.0},
} as const
export const facility: Box[] = [
 { x:0,y:-.25,z:0,w:36,h:.5,d:40,material:'concrete' },
 { x:-18,y:2,z:0,w:.6,h:4,d:40,material:'concrete' }, { x:18,y:2,z:0,w:.6,h:4,d:40,material:'concrete' },
 { x:0,y:2,z:-20,w:36,h:4,d:.6,material:'concrete' }, { x:0,y:2,z:20,w:36,h:4,d:.6,material:'concrete' },
 { x:-12,y:1.7,z:2,w:12,h:3.4,d:.5,material:'steel' }, { x:11,y:1.7,z:2,w:12,h:3.4,d:.5,material:'steel' },
 { x:-8,y:1.7,z:-9,w:.5,h:3.4,d:10,material:'steel' }, { x:8,y:1.7,z:-11,w:.5,h:3.4,d:13,material:'steel' },
 ...[-1,1].map((side):Box=>({x:landmarks.portal.x+side*2.88,y:1.64,z:landmarks.portal.z,w:.48,h:3.27,d:.61,material:'steel'})),
 {x:landmarks.supply.x,y:.43,z:landmarks.supply.z,w:.99,h:.86,d:.64,material:'crate'},
 {x:landmarks.relay.x,y:.79,z:landmarks.relay.z,w:.54,h:1.34,d:.48,material:'steel'},
 ...[[-8,9],[7,10],[-6,-5],[3,-13],[11,-6],[-11,-13]].map(([x,z]): Box => ({x,y:.65,z,w:2.3,h:1.3,d:2.1,material:'crate'})),
]
export type MovementInput = { strafe: number; forward: number; sprint: boolean; crouch: boolean; jump: boolean; yaw: number }
export function movementVector(i: MovementInput) {
 const length = Math.max(1, Math.hypot(i.strafe, i.forward))
 const speed = i.crouch ? 2.1 : i.sprint ? 6.6 : 4.2
 const x = i.strafe / length * speed, z = -i.forward / length * speed
 return { x: x * Math.cos(i.yaw) + z * Math.sin(i.yaw), z: -x * Math.sin(i.yaw) + z * Math.cos(i.yaw) }
}
