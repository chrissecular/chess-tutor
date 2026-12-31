import { describe, expect, it } from 'vitest'
import type { Spot } from '../src/lib/spots'
import { dealHand, departure, lastMoment, pickLine } from '../src/lib/today'
import type { Analysis, Game, LeakId, MoveReview } from '../src/lib/types'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 31)
const game = (id: string, over: Partial<Game> = {}) =>
  ({ id, me: 'w', end: (NOW - DAY) / 1000, opening: null, sans: [], outcome: 'loss', ...over }) as Game
const spot = (id: string, ply: number, drop: number, leak: LeakId): Spot => ({
  key: `${id}:${ply}`,
  game: game(id),
  move: { ply, drop, motif: { kind: 'drift', leak } } as MoveReview,
  previous: null,
})

describe('your last game', () => {
  const analysis = (moves: Partial<MoveReview>[]) => ({ moves }) as Analysis
  it('is the newest one that has been checked, at your costliest move', () => {
    const moves = [
      { color: 'w', cls: 'mistake', drop: 12, ply: 10 },
      { color: 'w', cls: 'blunder', drop: 40, ply: 20 },
      { color: 'b', cls: 'blunder', drop: 60, ply: 21 },
    ] as Partial<MoveReview>[]
    const found = lastMoment([game('new'), game('old')], new Map([['old', analysis(moves)]]))
    expect(found?.game.id).toBe('old')
    expect(found?.move?.ply).toBe(20)
  })
  it('copes with a clean game, and with nothing checked yet', () => {
    expect(lastMoment([game('a')], new Map([['a', analysis([{ color: 'w', cls: 'best', drop: 0 }])]]))?.move).toBeNull()
    expect(lastMoment([game('a')], new Map())).toBeNull()
  })
})

describe('the day’s rematches', () => {
  const spots = [
    spot('a', 1, 50, 'hanging'), spot('a', 2, 45, 'hanging'), spot('b', 3, 30, 'hanging'), spot('c', 4, 20, 'hanging'),
    spot('d', 5, 60, 'tactics'), spot('e', 6, 25, 'plan'), spot('f', 7, 15, 'plan'),
  ]
  it('starts with the costliest habit, one from each game first', () => {
    const hand = dealHand(spots, {}, NOW)
    expect(hand.spots.map((s) => s.key)).toEqual(['a:1', 'b:3', 'c:4', 'a:2', 'd:5'])
    expect(hand.habit).toEqual({ id: 'hanging', count: 4 })
    expect(hand.reviews).toBe(0)
  })
  it('brings back two that are due, longest overdue first, and leaves out the rest', () => {
    const seen = { 'b:3': { due: NOW - DAY }, 'c:4': { due: NOW - 3 * DAY }, 'e:6': { due: NOW - 2 * DAY }, 'd:5': { due: NOW + DAY } }
    const hand = dealHand(spots, seen, NOW)
    expect(hand.spots.slice(-2).map((s) => s.key)).toEqual(['c:4', 'e:6'])
    expect(hand.reviews).toBe(2)
    expect(hand.spots.map((s) => s.key)).not.toContain('d:5')
  })
  it('fills up with old ones when there is nothing new', () => {
    const seen = Object.fromEntries(spots.map((s) => [s.key, { due: NOW - DAY }]))
    expect(dealHand(spots, seen, NOW).spots).toHaveLength(5)
    expect(dealHand(spots, seen, NOW).habit).toBeNull()
    expect(dealHand([], {}, NOW).spots).toEqual([])
  })
})

describe('the day’s opening line', () => {
  const nothing = { drills: {}, learned: {}, seen: {} }
  const strayed = game('strayed', { sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'Ng5'] })
  it('sees who left the line first, and where', () => {
    const left = departure(strayed)
    expect([left?.opening.id, left?.line.id, left?.at, left?.you, left?.played]).toEqual(['italian', 'pianissimo', 6, true, 'Ng5'])
    expect(departure(game('theirs', { sans: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'h6'] }))?.you).toBe(false)
    expect(departure(game('other', { sans: ['a4', 'e5'] }))).toBeNull()
  })
  it('picks the line you strayed from, until you have played it through', () => {
    const pick = pickLine([strayed], nothing, NOW)
    expect([pick.key, pick.why.kind]).toEqual(['italian/pianissimo', 'left'])
    const after = pickLine([strayed], { ...nothing, seen: { 'italian/pianissimo': NOW } }, NOW)
    expect(after.key).not.toBe('italian/pianissimo')
  })
  it('then one that is due, waiting longer each time you get it right', () => {
    const studied = (times: number, ago: number) => ({ drills: { 'london/pyramid': times }, learned: {}, seen: { 'london/pyramid': NOW - ago * DAY } })
    expect(pickLine([], studied(1, 2), NOW)).toMatchObject({ key: 'london/pyramid', why: { kind: 'due' } })
    expect(pickLine([], studied(3, 2), NOW).why.kind).toBe('new')
    expect(pickLine([], studied(3, 8), NOW).key).toBe('london/pyramid')
  })
  it('then a new one from the opening you play most', () => {
    const games = [game('1', { opening: 'London System' }), game('2', { opening: 'London System' }), game('3', { opening: 'Italian Game' })]
    expect(pickLine(games, nothing, NOW)).toMatchObject({ opening: { id: 'london' }, why: { kind: 'new' } })
  })
})
