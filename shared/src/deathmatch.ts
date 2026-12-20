import type { Item } from './combat'

export type Hit = {
  id:number; tick:number; attacker:string; victim:string; weapon:Item
  damage:number; blood:boolean; lethal:boolean
}

export const DEATHMATCH_TICK_RATE = 30
export const DEATHMATCH_SECONDS = 5 * 60
export const DEATHMATCH_SCORE_LIMIT = 10
export const DEATHMATCH_RESPAWN_TICKS = 2 * DEATHMATCH_TICK_RATE
export const DEATHMATCH_PROTECTION_TICKS = DEATHMATCH_TICK_RATE

type Seat = {
  id: string
  nickname: string
  kills: number
  deaths: number
  connected: boolean
  respawnAt: number | null
  protectedUntil: number
}

export type DeathmatchState = {
  phase: 'playing' | 'results'
  hits: Hit[]
  nextHit: number
  tick: number
  seats: Map<string, Seat>
  winnerId?: string
  endReason?: 'scoreLimit' | 'timeLimit'
}

export type DeathmatchView = {
  phase: DeathmatchState['phase']
  hits: Hit[]
  remainingSeconds: number
  scoreLimit: number
  winnerId?: string
  endReason?: DeathmatchState['endReason']
  rows: Array<{
    id: string
    nickname: string
    kills: number
    deaths: number
    connected: boolean
    respawnSeconds: number | null
    protected: boolean
  }>
}

const matchTicks = DEATHMATCH_SECONDS * DEATHMATCH_TICK_RATE

export function createDeathmatch(): DeathmatchState {
  return { phase: 'playing', tick: 0, hits: [], nextHit: 1, seats: new Map() }
}

export function addSeat(state: DeathmatchState, id: string, nickname = id): void {
  if (state.seats.has(id)) return
  state.seats.set(id, {
    id, nickname, kills: 0, deaths: 0, connected: true,
    respawnAt: null, protectedUntil: state.tick + DEATHMATCH_PROTECTION_TICKS,
  })
}

export function setSeatConnected(state: DeathmatchState, id: string, connected: boolean): void {
  const seat = state.seats.get(id)
  if (seat) seat.connected = connected
}

export function removeSeat(state: DeathmatchState, id: string): void {
  state.seats.delete(id)
}

export function seatCanAct(state: DeathmatchState, id: string): boolean {
  const seat = state.seats.get(id)
  return state.phase === 'playing' && !!seat?.connected && seat.respawnAt === null
}

export function seatCanTakeDamage(state: DeathmatchState, id: string): boolean {
  const seat = state.seats.get(id)
  return !!seat && seatCanAct(state, id) && state.tick >= seat.protectedUntil
}

export function markElimination(state: DeathmatchState, killerId: string, victimId: string): boolean {
  if (killerId === victimId || !seatCanAct(state, killerId) || !seatCanTakeDamage(state, victimId)) return false
  const killer = state.seats.get(killerId)!
  const victim = state.seats.get(victimId)!
  killer.kills++
  victim.deaths++
  victim.respawnAt = state.tick + DEATHMATCH_RESPAWN_TICKS
  if (killer.kills >= DEATHMATCH_SCORE_LIMIT) {
    state.phase = 'results'
    state.endReason = 'scoreLimit'
    state.winnerId = killerId
  }
  return true
}

export function tickDeathmatch(state: DeathmatchState): string[] {
  if (state.phase !== 'playing') return []
  state.tick++
  // Repeat recent hits across volatile snapshots. IDs prevent duplicate playback.
  while(state.hits.length&&state.hits[0].tick<=state.tick-15)state.hits.shift()
  if (state.tick >= matchTicks) {
    state.phase = 'results'
    state.endReason = 'timeLimit'
    const ranked = [...state.seats.values()].sort((a, b) => b.kills - a.kills)
    if (ranked[0] && ranked[0].kills > (ranked[1]?.kills ?? 0)) state.winnerId = ranked[0].id
    return []
  }
  const due: string[] = []
  for (const seat of state.seats.values()) {
    if (seat.connected && seat.respawnAt !== null && seat.respawnAt <= state.tick) {
      seat.respawnAt = null
      seat.protectedUntil = state.tick + DEATHMATCH_PROTECTION_TICKS
      due.push(seat.id)
    }
  }
  return due
}

export function deathmatchView(state: DeathmatchState): DeathmatchView {
  const rows = [...state.seats.values()]
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id.localeCompare(b.id))
    .map(seat => ({
      id: seat.id, nickname: seat.nickname, kills: seat.kills, deaths: seat.deaths,
      connected: seat.connected,
      respawnSeconds: seat.respawnAt === null ? null :
        Math.ceil(Math.max(0, seat.respawnAt - state.tick) / DEATHMATCH_TICK_RATE),
      protected: state.phase === 'playing' && seat.connected && seat.respawnAt === null && state.tick < seat.protectedUntil,
    }))
  return {
    phase: state.phase,
    hits: state.hits.slice(),
    remainingSeconds: Math.ceil(Math.max(0, matchTicks - state.tick) / DEATHMATCH_TICK_RATE),
    scoreLimit: DEATHMATCH_SCORE_LIMIT, winnerId: state.winnerId, endReason: state.endReason, rows,
  }
}
