import type { DeathmatchView } from './deathmatch'
import type { OperationView } from './operation'
import type { RelaySecurityView } from './relay-security'
import type { WaveView } from './survival'
import { z } from 'zod'
import { agents, type Item, type Gear, type Target } from './combat'
export const SIM_STEP = 1/30
export const CAPACITY = 4
export const botCountSchema=z.number().int().min(0).max(CAPACITY-1)
export const botsForSeats=(requested:number,humans:number)=>Math.min(requested,Math.max(0,CAPACITY-humans))
export const codeSchema = z.string().trim().toUpperCase().regex(/^[A-F0-9]{10}$/)
export const nicknameSchema = z.string().trim().min(1).max(22).regex(/^[\p{L}\p{N} _.-]+$/u)
export const modeSchema=z.enum(['training','survival','deathmatch'])
export type Mode=z.infer<typeof modeSchema>
export const difficultySchema = z.enum(['recruit','standard','veteran'])
export const controlsSchema = z.object({
 strafe:z.number().int().min(-1).max(1), forward:z.number().int().min(-1).max(1),
 sprint:z.boolean(), crouch:z.boolean(), jump:z.boolean(), yaw:z.number().finite().min(-Math.PI).max(Math.PI),
 pitch:z.number().finite().min(-1.52).max(1.52), fire:z.boolean(), reload:z.boolean(), interact:z.boolean(), equip:z.enum(agents).optional(),
 seq:z.number().int().min(0).max(2_000_000_000),
}).strict()
export type Controls = z.infer<typeof controlsSchema>
export const MAX_PENDING_ACTIONS=16
const actionId=z.number().int().min(1).max(2_000_000_000)
const actionSchema=z.discriminatedUnion('kind',[
 z.object({id:actionId,kind:z.literal('equip'),item:z.enum(agents)}).strict(),
 z.object({id:actionId,kind:z.enum(['jump','reload','interact'])}).strict(),
])
export type PlayerAction=z.infer<typeof actionSchema>
export type ActionPress=Omit<Extract<PlayerAction,{kind:'equip'}>,'id'>|{kind:'jump'|'reload'|'interact'}
export const inputPacketSchema=controlsSchema.extend({
 epoch:z.string().regex(/^[a-f0-9]{16}$/),
 actions:z.array(actionSchema).max(MAX_PENDING_ACTIONS).optional(),
})
export type InputPacket=z.infer<typeof inputPacketSchema>
export type Difficulty = z.infer<typeof difficultySchema>
export type PhysicsState = {x:number;y:number;z:number;vy:number;grounded:boolean;jumpWasDown:boolean}
export type PlayerSummary = {id:string;nickname:string;connected:boolean;ready:boolean;bot?:boolean}
export type Room = {code:string;phase:'lobby'|'playing';host:string;difficulty:Difficulty;mode:Mode;botCount:number;players:PlayerSummary[]}
export type PublicOperation = Omit<OperationView,'seats'> & { seats: Record<string,{down:number;dead:boolean}> }
export type Teammate = Pick<PlayerSummary,'id'|'nickname'|'connected'> & {health:number;armor:number;downed:boolean;revive:number;eliminated:boolean}
export type Snapshot = {frame:number; team:Teammate[]; targets:Target[];wave?:WaveView;security?:RelaySecurityView;deathmatch?:DeathmatchView;operation?:PublicOperation; you:{id:string;gear:Gear;credits:number;inputEpoch:string;actionAck:number}; players:Array<{id:string;state:PhysicsState;yaw:number;seq:number;shot?:number;weapon?:Item}>}
export type Admission = {id:string;token:string;room:Room}
export type Reply<T=undefined> = {ok:true;data:T}|{ok:false;error:string}
export const idle = (seq=0,yaw=0):Controls=>({strafe:0,forward:0,sprint:false,crouch:false,jump:false,yaw,seq,pitch:0,fire:false,reload:false,interact:false})
