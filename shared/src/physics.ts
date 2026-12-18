import RAPIER from '@dimforge/rapier3d-compat'
import { facility, spawn, movementVector, type MovementInput,type Box } from './facility'
import type { PhysicsState } from './protocol'
let ready: Promise<void> | undefined
export async function createPlayer(start=spawn,geometry:readonly Box[]=facility) {
 await (ready ??= RAPIER.init())
 const world = new RAPIER.World({x:0,y:-18,z:0})
 for (const box of geometry) world.createCollider(RAPIER.ColliderDesc.cuboid(box.w/2,box.h/2,box.d/2).setTranslation(box.x,box.y,box.z))
 const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x,start.y,start.z))
 const collider = world.createCollider(RAPIER.ColliderDesc.capsule(.51,.31),body)
 const controller = world.createCharacterController(.025)
 controller.enableSnapToGround(.15)
 let vy = 0, grounded = false, jumpWasDown = false
 world.step()
 return {
  position: () => body.translation(),
  state():PhysicsState { const p=body.translation();return {x:p.x,y:p.y,z:p.z,vy,grounded,jumpWasDown} },
  restore(p:PhysicsState) { body.setTranslation(p,true);body.setNextKinematicTranslation(p);vy=p.vy;grounded=p.grounded;jumpWasDown=p.jumpWasDown;world.step() },
  grounded: () => grounded,
  tick(i: MovementInput, dt: number, jumpPressed?:boolean) {
   if ((jumpPressed??(i.jump && !jumpWasDown)) && grounded && !i.crouch) vy=6.1
   jumpWasDown=i.jump
   vy=Math.max(-20,vy-18*dt)
   const m=movementVector(i)
   controller.computeColliderMovement(collider,{x:m.x*dt,y:vy*dt,z:m.z*dt})
   const v=controller.computedMovement(), p=body.translation()
   grounded=controller.computedGrounded()
   if(grounded && vy<0) vy=0
   if(vy>0 && v.y<vy*dt*.15) vy=0
   body.setNextKinematicTranslation({x:p.x+v.x,y:p.y+v.y,z:p.z+v.z})
   world.timestep=dt
   world.step()
  },
  dispose() { world.free() }
 }
}
