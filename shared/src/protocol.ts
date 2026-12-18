import type { OperationView } from './operation'
import type { WaveView } from './survival'
import { z } from 'zod'
import { agents, type Gear, type Target } from './combat'
export const SIM_STEP = 1/30
export const CAPACITY = 4
export const codeSchema = z.string().trim().toUpperCase().regex(/^[A-F0-9]{10}$/)
export const nicknameSchema = z.string().trim().min(1).max(22).regex(/^[\p{L}\p{N} _.-]+$/u)
export const modeSchema=z.enum(['training','survival'])
export type Mode=z.infer<typeof modeSchema>
export const difficultySchema = z.enum(['recruit','standard','veteran'])
export const controlsSchema = z.object({
 strafe:z.number().int().min(-1).max(1), forward:z.number().int().min(-1).max(1),
 sprint:z.boolean(), crouch:z.boolean(), jump:z.boolean(), yaw:z.number().finite().min(-Math.PI).max(Math.PI),
 pitch:z.number().finite().min(-1.52).max(1.52), fire:z.boolean(), reload:z.boolean(), interact:z.boolean(), equip:z.enum(agents).optional(),
 seq:z.number().int().min(0).max(2_000_000_000),
}).strict()
export type Controls = z.infer<typeof controlsSchema>
export type Difficulty = z.infer<typeof difficultySchema>
export type PhysicsState = {x:number;y:number;z:number;vy:number;grounded:boolean;jumpWasDown:boolean}
export type PlayerSummary = {id:string;nickname:string;connected:boolean;ready:boolean}
export type Room = {code:string;phase:'lobby'|'playing';host:string;difficulty:Difficulty;mode:Mode;players:PlayerSummary[]}
export type PublicOperation = Omit<OperationView,'seats'> & { seats: Record<string,{down:number;dead:boolean}> }
export type Snapshot = {frame:number; targets:Target[];wave?:WaveView;operation?:PublicOperation; you:{id:string;gear:Gear;credits:number}; players:Array<{id:string;state:PhysicsState;yaw:number;seq:number}>}
export type Admission = {id:string;token:string;room:Room}
export type Reply<T=undefined> = {ok:true;data:T}|{ok:false;error:string}
export const idle = (seq=0,yaw=0):Controls=>({strafe:0,forward:0,sprint:false,crouch:false,jump:false,yaw,seq,pitch:0,fire:false,reload:false,interact:false})
