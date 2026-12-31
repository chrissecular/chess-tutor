import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OPENINGS } from '../src/data/openings'
import { toGame, type RawGame } from '../src/lib/chesscom'
import { collect, nearly, progress, SHELVES, standings, TROPHIES, type Evidence, type Training } from '../src/lib/trophies'
import type { Analysis, Game, MoveReview } from '../src/lib/types'

const STARTED = '2026-03-04'
const TODAY = '2026-03-20'

/** An hour of a day on the player's own clock, in Unix seconds. */
const at = (day: string, hour = 12) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, hour).getTime() / 1000
}
let n = 0
const shuffle = (moves: number) => Array.from({ length: moves }, (_, i) => (i % 2 ? ['Ng1', 'Ng8'] : ['Nf3', 'Nf6'])).flat()
interface Told extends Partial<Game> {
  day?: string
  hour?: number
  rating?: number
  rival?: number
}
const game = ({ day = '2026-03-05', hour, rating = 800, rival = 800, me = 'w', ...rest }: Told = {}): Game => {
  const [mine, theirs] = [{ name: 'Me', rating }, { name: 'Them', rating: rival }]
  return {
    id: `g${++n}`,
    url: '',
    user: 'me',
    end: at(day, hour) + (hour === undefined ? n : 0),
    timeClass: 'rapid',
    timeControl: '600',
    rated: true,
    me,
    white: me === 'w' ? mine : theirs,
    black: me === 'w' ? theirs : mine,
    outcome: 'win',
    how: 'resigned',
    opening: null,
    sans: shuffle(30),
    clocks: [],
    ...rest,
  }
}
const many = (count: number, told: Told = {}) => Array.from({ length: count }, () => game(told))

const check = (g: Game, { blunders = 0, accuracy = 70, curve = [50], bookPly = 0 } = {}): [string, Analysis] => {
  const blunder = (color: 'w' | 'b') =>
    ({ color, cls: 'blunder', phase: 'middlegame', drop: 20, clock: null, spent: null, motif: { kind: 'drift', leak: 'plan' } }) as MoveReview
  // The other side always blunders and always plays at 99%. Neither must ever count.
  const [mine, theirs] = g.me === 'w' ? (['w', 'b'] as const) : (['b', 'w'] as const)
  const moves = [...Array.from({ length: blunders }, () => blunder(mine)), blunder(theirs)]
  return [g.id, { id: g.id, user: 'me', version: 1, moves, curve, accuracy: { [mine]: accuracy, [theirs]: 99 } as Analysis['accuracy'], bookName: null, bookPly }]
}

const NOTHING: Training = { drills: {}, learned: {}, bestStreak: 0, practice: {}, beaten: [] }
const evidence = (games: Game[] = [], checks: [string, Analysis][] = [], training: Partial<Training> = {}): Evidence => ({
  library: games.toSorted((a, b) => b.end - a.end),
  analyses: new Map(checks),
  training: { ...NOTHING, ...training },
  started: STARTED,
  today: TODAY,
})
const stand = (id: string, e: Evidence) => standings(e).find((s) => s.trophy.id === id)!
const wins = (id: string, ...games: Game[]) => stand(id, evidence(games)).won !== null

describe('the trophies', () => {
  it('all have a name, a picture and something to say of their own', () => {
    expect(TROPHIES).toHaveLength(50)
    for (const key of ['id', 'name', 'cheer'] as const) expect(new Set(TROPHIES.map((t) => t[key])).size).toBe(50)
    const looks = TROPHIES.map((t) => `${t.form} ${t.emblem}`)
    expect(looks.filter((l, i) => looks.indexOf(l) !== i)).toEqual([])
    for (const t of TROPHIES) expect(t.how).toMatch(/\.$/)
  })
  it('fill every shelf', () => {
    for (const { id } of SHELVES) expect(TROPHIES.filter((t) => t.shelf === id).length).toBeGreaterThan(0)
  })
  it('are none of them won by doing nothing', () => {
    expect(standings(evidence()).filter((s) => s.won || s.have > 0)).toEqual([])
  })
  it('can be worked out from real chess.com games', () => {
    const { games } = JSON.parse(readFileSync(new URL('./fixtures/archive.json', import.meta.url), 'utf8')) as { games: RawGame[] }
    const library = games.flatMap((g) => toGame(g, 'SamplePlayer') ?? [])
    const won = standings(evidence(library)).filter((s) => s.won)
    expect(won.map((s) => s.trophy.id)).toEqual(expect.arrayContaining(['new-challenger', 'beginners-pluck', 'finish-them']))
    for (const { won: moment } of won) expect(library.find((g) => g.id === moment!.game)?.end).toBe(moment!.at)
  })
})

describe('in the ring', () => {
  it('dates a milestone by the game that reached it', () => {
    const games = many(60)
    expect(stand('board-already', evidence(games)).won).toEqual({ at: games[49].end, game: games[49].id })
    expect(stand('pawn-to-be-wild', evidence(games)).won?.game).toBe(games[24].id)
    expect(stand('rook-n-roll', evidence(games))).toMatchObject({ have: 60, won: null })
  })
  it('counts wins in a row, and starts again after a draw', () => {
    const [a, b, draw, c, d, e] = [game(), game(), game({ outcome: 'draw' }), game(), game(), game()]
    expect(stand('hat-trick', evidence([a, b, draw, c, d]))).toMatchObject({ have: 2, won: null })
    expect(stand('hat-trick', evidence([a, b, draw, c, d, e])).won?.game).toBe(e.id)
  })
  it('counts games in one day', () => {
    const [before, on] = [many(9, { day: '2026-03-05' }), many(10, { day: '2026-03-06' })]
    expect(stand('just-one-more', evidence(before))).toMatchObject({ have: 9, won: null })
    expect(stand('just-one-more', evidence([...before, ...on])).won?.game).toBe(on[9].id)
  })
})

describe('finishing moves', () => {
  const ends = (san: string, told: Told = {}, moves = 30) => game({ how: 'checkmated', sans: [...shuffle(moves - 1), 'e4', san].slice(told.me === 'b' ? 0 : 1), ...told })
  it('know which piece gave mate', () => {
    expect(wins('finish-them', ends('Qh7#', { me: 'b' }))).toBe(true)
    expect(wins('finish-them', game())).toBe(false)
    expect(wins('horsing-around', ends('Nf7#', { me: 'b' }))).toBe(true)
    expect(wins('horsing-around', ends('Nf7#', { me: 'b', outcome: 'loss' }))).toBe(false)
    expect(wins('small-but-deadly', ends('exf7#', { me: 'b' }))).toBe(true)
    expect(wins('small-but-deadly', ends('e8=Q#', { me: 'b' }))).toBe(false)
    expect(wins('small-but-deadly', ends('Bb5#', { me: 'b' }))).toBe(false)
  })
  it('know how long it took', () => {
    expect(wins('gone-in-20', game({ how: 'checkmated', sans: shuffle(20) }))).toBe(true)
    expect(wins('gone-in-20', game({ how: 'checkmated', sans: shuffle(21) }))).toBe(false)
    expect(wins('gone-in-20', game({ how: 'resigned', sans: shuffle(20) }))).toBe(false)
    expect(wins('long-haul-brawl', game({ sans: shuffle(60) }))).toBe(true)
    expect(wins('long-haul-brawl', game({ sans: shuffle(59) }))).toBe(false)
  })
  it('know who was favourite, from either side of the board', () => {
    expect(wins('giant-slayer', game({ rating: 800, rival: 900, me: 'b' }))).toBe(true)
    expect(wins('giant-slayer', game({ rating: 800, rival: 899 }))).toBe(false)
    expect(wins('giant-slayer', game({ rating: 900, rival: 800 }))).toBe(false)
    expect(wins('giant-slayer', game({ rating: 800, rival: 1200, rated: false }))).toBe(false)
    expect(wins('goliath-who', game({ rating: 800, rival: 1000 }))).toBe(true)
  })
  it('look at your clock, not theirs', () => {
    const clocks = [600, 600, 9.5, 300]
    expect(wins('buzzer-beater', game({ clocks }))).toBe(true)
    expect(wins('buzzer-beater', game({ clocks, me: 'b' }))).toBe(false)
    expect(wins('buzzer-beater', game({ clocks: [] }))).toBe(false)
    expect(wins('buzzer-beater', game({ clocks, timeClass: 'daily' }))).toBe(false)
  })
  it('spot an underpromotion of yours', () => {
    expect(wins('identity-crisis', game({ sans: ['e8=N', 'e5'] }))).toBe(true)
    expect(wins('identity-crisis', game({ sans: ['e8=Q', 'e1=N'] }))).toBe(false)
  })
  it('spot en passant, and nothing that only looks like it', () => {
    const line = 'e4 a6 e5 d5 exd6'.split(' ')
    expect(wins('pardon-my-french', game({ sans: line }))).toBe(true)
    expect(wins('pardon-my-french', game({ sans: line, me: 'b' }))).toBe(false)
    expect(wins('pardon-my-french', game({ sans: 'e4 a6 a3 a5 a4 d5 e5 f5+ exf6+'.split(' ') }))).toBe(true)
    // A capture on the sixth rank that isn't the pawn that just moved.
    expect(wins('pardon-my-french', game({ sans: 'e4 d6 e5 a5 exd6'.split(' ') }))).toBe(false)
    expect(wins('pardon-my-french', game({ sans: 'a3 d5 a4 d4 e4 dxe3'.split(' '), me: 'b' }))).toBe(true)
  })
  it('go by the time where you are', () => {
    expect(wins('knight-owl', game({ hour: 0 }))).toBe(true)
    expect(wins('knight-owl', game({ hour: 4 }))).toBe(true)
    expect(wins('knight-owl', game({ hour: 5 }))).toBe(false)
    expect(wins('knight-owl', game({ hour: 23 }))).toBe(false)
  })
  it('want a stalemate, not any old draw', () => {
    expect(wins('stale-bread', game({ outcome: 'draw', how: 'stalemate' }))).toBe(true)
    expect(wins('stale-bread', game({ outcome: 'draw', how: 'agreed' }))).toBe(false)
  })
})

describe('clean fighting', () => {
  it('uses your accuracy, in games long enough to mean something', () => {
    const [short, fair, good] = [game({ sans: shuffle(19) }), game({ me: 'b' }), game()]
    const e = evidence([short, fair, good], [check(short, { accuracy: 95 }), check(fair, { accuracy: 79.9 }), check(good, { accuracy: 90 })])
    expect(stand('sharp-cookie', e).won?.game).toBe(good.id)
    expect(stand('stockfishs-cousin', e).won?.game).toBe(good.id)
    expect(stand('sharp-cookie', evidence([fair], [check(fair, { accuracy: 79.9 })]))).toMatchObject({ have: 79, won: null })
  })
  it('counts your blunders and not theirs', () => {
    const [lost, slip, clean] = [game({ outcome: 'loss' }), game(), game()]
    const e = evidence([lost, slip, clean], [check(lost), check(slip, { blunders: 1 }), check(clean)])
    expect(stand('squeaky-clean', e).won?.game).toBe(clean.id)
    expect(stand('safe-pair-of-hooves', e).have).toBe(2)
    expect(stand('instant-replay', e).have).toBe(3)
  })
  it('sees a comeback from your side of the board', () => {
    const [asWhite, asBlack] = [game(), game({ me: 'b' })]
    expect(stand('back-from-the-dead', evidence([asWhite], [check(asWhite, { curve: [50, 10, 100] })])).won).not.toBeNull()
    expect(stand('back-from-the-dead', evidence([asBlack], [check(asBlack, { curve: [50, 10, 0] })])).won).toBeNull()
    expect(stand('back-from-the-dead', evidence([asBlack], [check(asBlack, { curve: [50, 91, 0] })])).won).not.toBeNull()
  })
  it('counts whole moves of theory', () => {
    const g = game()
    expect(stand('bookworm', evidence([g], [check(g, { bookPly: 11 })]))).toMatchObject({ have: 5, won: null })
    expect(stand('bookworm', evidence([g], [check(g, { bookPly: 12 })])).won?.game).toBe(g.id)
  })
})

describe('up the ladder', () => {
  it('measures a climb from your lowest point, one speed at a time', () => {
    const games = [game({ rating: 900 }), game({ rating: 760 }), game({ rating: 1000, timeClass: 'blitz' }), game({ rating: 859 })]
    expect(stand('elo-there', evidence(games))).toMatchObject({ have: 99, won: null })
    const there = game({ rating: 860 })
    expect(stand('elo-there', evidence([...games, there])).won?.game).toBe(there.id)
  })
  it('takes rated games only', () => {
    expect(wins('four-figures', game({ rating: 1000 }))).toBe(true)
    expect(wins('four-figures', game({ rating: 1000, rated: false }))).toBe(false)
    expect(wins('nosebleed-seats', game({ rating: 1499 }))).toBe(false)
  })
})

describe('training montage', () => {
  const beaten = Array.from({ length: 25 }, (_, i) => ({ times: i === 7 ? 3 : 1, at: 2000 - i }))
  const lines = OPENINGS.flatMap((o) => o.lines.map((l) => `${o.id}/${l.id}`))
  const all = <T,>(keys: string[], value: T) => Object.fromEntries(keys.map((k) => [k, value]))
  it('dates rematches by when you beat them', () => {
    const e = evidence([], [], { beaten })
    expect(stand('take-two', e).won?.at).toBe(1976)
    expect(stand('sweet-revenge', e).won?.at).toBe(2000)
    expect(stand('elephants-memory', e).won?.at).toBe(1993)
    expect(stand('grudge-holder', e)).toMatchObject({ have: 25, won: null })
  })
  it('goes by your best streak', () => {
    const e = evidence([], [], { bestStreak: 14 })
    expect(stand('combo-meal', e).won).toEqual({ at: null, value: 14 })
    expect(stand('flawless-victory', e)).toMatchObject({ have: 14, won: null })
  })
  it('wants every line of an opening, or of all of them', () => {
    const [first] = OPENINGS
    const own = lines.filter((l) => l.startsWith(`${first.id}/`))
    const drilled = (keys: string[]) => stand('signature-move', evidence([], [], { drills: all(keys, 1) })).won
    expect(drilled(own)).not.toBeNull()
    expect(drilled(own.slice(1))).toBeNull()
    expect(stand('know-it-all', evidence([], [], { learned: all(lines, true) })).won).not.toBeNull()
    expect(stand('know-it-all', evidence([], [], { learned: all([...lines.slice(1), 'gone/line'], true) })).won).toBeNull()
  })
})

describe('the long game', () => {
  const week = (day: string, blunders: number, size = 3) => many(size, { day }).map((g) => [g, check(g, { blunders })] as const)
  const from = (...weeks: ReturnType<typeof week>[]) => evidence(weeks.flat().map(([g]) => g), weeks.flat().map(([, c]) => c))
  it('gives the blunder diet at the end of a better week', () => {
    const won = stand('blunder-diet', from(week('2026-03-05', 3), week('2026-03-12', 1))).won
    expect(won?.at).toBe(at('2026-03-18', 0) - 1)
    expect(stand('blunder-diet', from(week('2026-03-05', 1), week('2026-03-12', 1))).won).toBeNull()
  })
  it('waits for the week to finish, and for enough of it to be checked', () => {
    expect(stand('blunder-diet', from(week('2026-03-12', 3), week('2026-03-19', 1))).won).toBeNull()
    const e = from(week('2026-03-05', 3), week('2026-03-12', 1))
    const unchecked = many(4, { day: '2026-03-13' })
    expect(stand('blunder-diet', { ...e, library: [...unchecked, ...e.library] }).won).toBeNull()
  })
  it('gives the boot to a habit that is dropping', () => {
    expect(stand('kicked-the-habit', from(week('2026-03-01', 4, 10), week('2026-03-12', 1, 10))).won?.at).toBe(at('2026-03-18', 0) - 1)
    expect(stand('kicked-the-habit', from(week('2026-03-01', 1, 10), week('2026-03-12', 4, 10))).won).toBeNull()
  })
  it('counts weeks in a row, from before you started too', () => {
    // Wednesdays, ten of them, ending in the week you started.
    const days = ['2025-12-31', '2026-01-07', '2026-01-14', '2026-01-21', '2026-01-28', '2026-02-04', '2026-02-11', '2026-02-18', '2026-02-25', '2026-03-04']
    const games = days.map((day) => game({ day }))
    expect(stand('part-of-the-furniture', evidence(games)).won?.game).toBe(games[9].id)
    expect(stand('part-of-the-furniture', evidence(games.filter((_, i) => i !== 4)))).toMatchObject({ have: 5, won: null })
  })
  it('counts days you practised, not how much', () => {
    const practice = Object.fromEntries(['01', '02', '03', '05', '08', '09', '11'].map((d) => [`2026-03-${d}`, { solved: 1, lines: 2 }]))
    expect(stand('montage-material', evidence([], [], { practice })).won?.at).toBe(at('2026-03-11'))
    practice['2026-03-02'] = { solved: 0, lines: 0 }
    expect(stand('montage-material', evidence([], [], { practice }))).toMatchObject({ have: 6, won: null })
  })
})

describe('the cabinet', () => {
  const NOW = at(TODAY)
  const first = game({ day: '2026-03-05' })
  it('dates what it can, and says so when it can’t', () => {
    const e = evidence([first], [], { learned: { 'italian/x': true } })
    const { cabinet, fresh } = collect(null, standings(e), NOW)
    expect(cabinet['new-challenger']).toEqual({ at: first.end, game: first.id })
    expect(cabinet['opening-act']).toEqual({ at: NOW, by: true })
    expect(fresh).toEqual(expect.arrayContaining(['new-challenger', 'opening-act']))
  })
  it('dates anything won from then on by the day it happened', () => {
    const e = evidence([], [], { learned: { 'italian/x': true } })
    expect(collect({}, standings(e), NOW).cabinet['opening-act']).toEqual({ at: NOW })
  })
  it('never takes one back, and only tells you once', () => {
    const { cabinet } = collect(null, standings(evidence([first])), NOW)
    const again = collect(cabinet, standings(evidence()), NOW + 100)
    expect(again).toEqual({ cabinet, fresh: [] })
  })
  it('moves a date back when an older game turns up, and never forward', () => {
    const { cabinet } = collect(null, standings(evidence([first])), NOW)
    const older = game({ day: '2025-06-01' })
    const moved = collect(cabinet, standings(evidence([older, first])), NOW)
    expect(moved.cabinet['new-challenger']).toEqual({ at: older.end, game: older.id })
    expect(moved.fresh).toEqual([])
    expect(collect(moved.cabinet, standings(evidence([first])), NOW).cabinet).toEqual(moved.cabinet)
  })
  it('points out the ones you are closest to', () => {
    const found = standings(evidence(many(40, { outcome: 'loss', rating: 950 })))
    const { cabinet } = collect(null, found, NOW)
    expect(cabinet['just-one-more']).toBeDefined()
    expect(nearly(found, cabinet).map((s) => s.trophy.id)).toEqual(['four-figures', 'board-already'])
    expect(progress(found.find((s) => s.trophy.id === 'four-figures')!)).toBeCloseTo(550 / 600)
    // Nobody is halfway to 1,500 at 950.
    expect(progress(found.find((s) => s.trophy.id === 'nosebleed-seats')!)).toBeLessThan(0.1)
  })
})
