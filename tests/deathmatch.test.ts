import { describe, expect, it } from 'vitest'
import {
  addSeat, createDeathmatch, deathmatchView, markElimination, seatCanAct, seatCanTakeDamage,
  setSeatConnected, tickDeathmatch, DEATHMATCH_PROTECTION_TICKS, DEATHMATCH_RESPAWN_TICKS,
  DEATHMATCH_SCORE_LIMIT, DEATHMATCH_SECONDS, DEATHMATCH_TICK_RATE,
  type DeathmatchState,
} from '../shared/src/deathmatch'

function advance(state: DeathmatchState, ticks: number): string[] {
  const respawns: string[] = []
  for (let i = 0; i < ticks; i++) respawns.push(...tickDeathmatch(state))
  return respawns
}

function room() {
  const state = createDeathmatch()
  addSeat(state, 'a', 'Amber')
  addSeat(state, 'b', 'Blue')
  return state
}

describe('free-for-all score, respawn, and clock', () => {
  it('counts one elimination per life and respawns exactly once behind fresh protection', () => {
    const state = room()
    expect(markElimination(state, 'a', 'b')).toBe(false)
    advance(state, DEATHMATCH_PROTECTION_TICKS)
    expect(markElimination(state, 'a', 'a')).toBe(false)
    expect(markElimination(state, 'a', 'b')).toBe(true)
    expect(markElimination(state, 'a', 'b')).toBe(false)
    expect(seatCanAct(state, 'b')).toBe(false)
    expect(deathmatchView(state).rows).toEqual([
      expect.objectContaining({ id: 'a', kills: 1, deaths: 0, respawnSeconds: null }),
      expect.objectContaining({ id: 'b', kills: 0, deaths: 1, respawnSeconds: 2 }),
    ])
    expect(advance(state, DEATHMATCH_RESPAWN_TICKS - 1)).toEqual([])
    expect(tickDeathmatch(state)).toEqual(['b'])
    expect(seatCanAct(state, 'b')).toBe(true)
    expect(seatCanTakeDamage(state, 'b')).toBe(false)
    expect(advance(state, DEATHMATCH_PROTECTION_TICKS)).toEqual([])
    expect(seatCanTakeDamage(state, 'b')).toBe(true)
  })

  it('preserves a disconnected seat and resumes its overdue spawn once', () => {
    const state = room()
    advance(state, DEATHMATCH_PROTECTION_TICKS)
    markElimination(state, 'a', 'b')
    setSeatConnected(state, 'b', false)
    expect(advance(state, DEATHMATCH_RESPAWN_TICKS + 10)).toEqual([])
    expect(state.phase).toBe('playing')
    expect(deathmatchView(state).rows[1]).toMatchObject({ connected: false, deaths: 1 })
    addSeat(state, 'b', 'Changed')
    setSeatConnected(state, 'b', true)
    expect(tickDeathmatch(state)).toEqual(['b'])
    expect(deathmatchView(state).rows[1]).toMatchObject({ nickname: 'Blue', deaths: 1, protected: true })
  })

  it('locks scoring when a player reaches the score limit', () => {
    const state = room()
    advance(state, DEATHMATCH_PROTECTION_TICKS)
    for (let i = 0; i < DEATHMATCH_SCORE_LIMIT; i++) {
      expect(markElimination(state, 'a', 'b')).toBe(true)
      advance(state, DEATHMATCH_RESPAWN_TICKS + DEATHMATCH_PROTECTION_TICKS)
    }
    expect(deathmatchView(state)).toMatchObject({ phase: 'results', winnerId: 'a', endReason: 'scoreLimit' })
    expect(markElimination(state, 'a', 'b')).toBe(false)
    expect(tickDeathmatch(state)).toEqual([])
  })

  it('declares a draw at the timer on a tie and a winner with a unique lead', () => {
    const allTicks = DEATHMATCH_SECONDS * DEATHMATCH_TICK_RATE
    const tied = room()
    advance(tied, allTicks)
    expect(deathmatchView(tied)).toMatchObject({ phase: 'results', endReason: 'timeLimit', remainingSeconds: 0 })
    expect(tied.winnerId).toBeUndefined()
    const leading = room()
    advance(leading, DEATHMATCH_PROTECTION_TICKS)
    markElimination(leading, 'b', 'a')
    advance(leading, allTicks - leading.tick)
    expect(deathmatchView(leading)).toMatchObject({ phase: 'results', winnerId: 'b', endReason: 'timeLimit' })
  })
})
