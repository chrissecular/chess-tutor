import { describe, expect, it } from 'vitest'
import {
  buildLog,
  checkOrder,
  finishedWeeks,
  habits,
  habitVerdict,
  headline,
  logRange,
  previous,
  SAMPLE,
  weekDates,
  weekOf,
  whenWas,
} from '../src/lib/progress'
import { monthInRange } from '../src/lib/range'
import type { Analysis, Game, LeakId, MoveReview, Outcome } from '../src/lib/types'

const STARTED = '2026-03-04'

/** Noon on this day on the player's own clock. */
const noon = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12).getTime() / 1000
}
let n = 0
const game = (day: string, { rating = 800, outcome = 'win' as Outcome, timeClass = 'rapid' as Game['timeClass'] } = {}) =>
  ({
    id: `g${n}`,
    url: '',
    user: 'me',
    end: noon(day) + n++,
    timeClass,
    timeControl: '600',
    rated: true,
    me: 'w',
    white: { name: 'Me', rating },
    black: { name: 'Them', rating: 800 },
    outcome,
    how: outcome === 'loss' ? 'resigned' : 'checkmated',
    opening: null,
    sans: [],
    clocks: [],
  }) as Game
const newestFirst = (games: Game[]) => games.toSorted((a, b) => b.end - a.end)

/** A checked game with this many blunders of each kind, plus one by the opponent that must never count. */
const check = (g: Game, slips: Partial<Record<LeakId, number>> = {}, accuracy = 70): [string, Analysis] => {
  const slip = (color: 'w' | 'b', leak: LeakId) =>
    ({ color, cls: 'blunder', phase: 'middlegame', drop: 20, clock: null, spent: null, motif: { kind: 'drift', leak } }) as MoveReview
  const moves = Object.entries(slips).flatMap(([leak, count]) => Array.from({ length: count }, () => slip('w', leak as LeakId)))
  return [g.id, { id: g.id, user: 'me', version: 1, moves: [...moves, slip('b', 'mates')], curve: [], accuracy: { w: accuracy, b: 50 }, bookName: null, bookPly: 0 }]
}

describe('weeks', () => {
  it('run from the day you started', () => {
    expect(['2026-03-04', '2026-03-10', '2026-03-11', '2026-03-03', '2026-02-24'].map((d) => weekOf(STARTED, d))).toEqual([1, 1, 2, 0, -1])
    expect(weekDates(STARTED, 1)).toEqual({ from: '2026-03-04', to: '2026-03-10' })
    expect(weekDates(STARTED, 2)).toEqual({ from: '2026-03-11', to: '2026-03-17' })
  })
  it('keep to seven days when the clocks change', () => {
    for (let week = 1; week <= 60; week++) {
      const { from, to } = weekDates(STARTED, week)
      expect([weekOf(STARTED, from), weekOf(STARTED, to)]).toEqual([week, week])
    }
  })
  it('have an update once they are over, not before', () => {
    expect(['2026-03-04', '2026-03-10', '2026-03-11', '2026-03-25'].map((d) => finishedWeeks(STARTED, d))).toEqual([0, 0, 1, 3])
  })
  it('ask chess.com for the months around them', () => {
    const wanted = ['2025/12', '2026/01', '2026/02', '2026/03', '2026/09'].filter((m) =>
      monthInRange(`https://api.chess.com/pub/player/me/games/${m}`, logRange(STARTED)),
    )
    expect(wanted).toEqual(['2026/01', '2026/02', '2026/03', '2026/09'])
  })
})

describe('the log', () => {
  const old = [game('2026-02-01', { rating: 700, outcome: 'loss' }), game('2026-03-03', { rating: 710 })]
  const one = [game('2026-03-04', { rating: 720 }), game('2026-03-10', { rating: 715, outcome: 'loss' })]
  const three = [game('2026-03-18', { rating: 730 }), game('2026-03-19', { rating: 1200, timeClass: 'blitz' })]
  const library = newestFirst([...old, ...one, ...three])
  const practice = { '2026-03-05': { solved: 3, lines: 1 }, '2026-03-09': { solved: 2, lines: 0 }, '2026-03-01': { solved: 9, lines: 9 } }
  const analyses = new Map([check(old[0], { hanging: 3 }, 60), check(one[0], { hanging: 1 }, 70)])
  const log = buildLog(library, analyses, practice, STARTED, '2026-03-20')
  const [thisWeek, second, first, before] = log

  it('has every week, newest first, then the games from before', () => {
    expect(log.map((e) => [e.week, e.live, e.insights.total.games])).toEqual([
      [3, true, 2],
      [2, false, 0],
      [1, false, 2],
      [0, false, 2],
    ])
  })
  it('follows the rating at the speed you play most', () => {
    expect([thisWeek, second, first, before].map((e) => [e.rating, e.ratingChange])).toEqual([
      [730, 15],
      [null, null],
      [715, 5],
      [710, null],
    ])
  })
  it('counts your own blunders, in checked games only', () => {
    expect(log.map((e) => e.blunders)).toEqual([null, null, 1, 3])
  })
  it('adds up what you practised that week', () => {
    expect(log.map((e) => e.practice)).toEqual([
      { solved: 0, lines: 0 },
      { solved: 0, lines: 0 },
      { solved: 5, lines: 1 },
      { solved: 0, lines: 0 },
    ])
  })
  it('counts games won back, and copes with days saved before there were any', () => {
    const days = { '2026-03-05': { solved: 1, lines: 0 }, '2026-03-06': { solved: 0, lines: 0, won: 2 }, '2026-03-09': { solved: 0, lines: 1, won: 1 } }
    expect(buildLog(library, analyses, days, STARTED, '2026-03-20')[2].practice).toEqual({ solved: 1, lines: 1, won: 3 })
  })
  it('compares with the last week you played', () => {
    expect(previous(log, thisWeek)).toBe(first)
    expect(whenWas(thisWeek, first)).toBe('in week 1')
    expect(whenWas(first, before)).toBe('before you started')
    expect(whenWas(first, { ...before, week: 0 })).toBe('before you started')
    expect(previous(log, before)).toBeNull()
  })
  it('starts empty, and copes with a day that hasn’t begun yet', () => {
    expect(buildLog([], new Map(), {}, STARTED, STARTED)).toMatchObject([{ week: 1, live: true, rating: null, blunders: null }])
    expect(buildLog([], new Map(), {}, STARTED, '2026-03-03')).toHaveLength(1)
  })
})

/** Weeks of checked games: [games, hanging per game, missed per game, accuracy]. The first is from before. */
const season = (...weeks: [number, number, number, number][]) => {
  const analyses = new Map<string, Analysis>()
  const games = weeks.flatMap(([count, hanging, missed, accuracy], week) =>
    Array.from({ length: count }, () => {
      const g = game(week ? weekDates(STARTED, week).from : '2026-03-01')
      analyses.set(...check(g, { hanging, missed }, accuracy))
      return g
    }),
  )
  // The day after the last of them ends.
  return buildLog(newestFirst(games), analyses, {}, STARTED, weekDates(STARTED, weeks.length).from)
}
const NAMES = { hanging: 'Hanging pieces', missed: 'Missed chances' } as Record<LeakId, string>
const say = (log: ReturnType<typeof season>) => habitVerdict(habits(log)!.habits, (id) => NAMES[id])

describe('the weekly update', () => {
  const title = (log: ReturnType<typeof season>) => headline(log[1], previous(log, log[1])).title
  it('says how you played against the week before', () => {
    expect(title(season([5, 1, 1, 70], [5, 1, 1, 75]))).toBe('Getting sharper')
    expect(title(season([5, 1, 1, 70], [5, 1, 1, 65]))).toBe('Tough week')
    expect(title(season([5, 1, 1, 70], [5, 1, 1, 71]))).toBe('Holding steady')
  })
  it('does not judge a week on a game or two', () => {
    expect(title(season([5, 1, 1, 70], [2, 1, 1, 95]))).toBe('Week 1 is in')
    expect(title(season([5, 1, 1, 70], [0, 0, 0, 0]))).toBe('Quiet week')
  })
})

describe('habits', () => {
  it('are counted per game, so a busy week is not a bad one', () => {
    const { habits: list } = habits(season([5, 2, 1, 70], [20, 2, 1, 70]))!
    expect(list.map((h) => [h.id, h.then, h.now, h.trend])).toEqual([
      ['hanging', 2, 2, 'same'],
      ['missed', 1, 1, 'same'],
    ])
  })
  it('say when the same thing still costs you, but less', () => {
    const log = season([10, 4, 1, 60], [10, 3, 1, 65], [10, 2, 1, 70])
    expect(say(log).title).toBe('Same habit, less often')
    expect(say(log).body).toContain('from 4.0 a game to 2.5')
    expect(habits(log)!.habits[0].points.map((p) => p.rate)).toEqual([4, 3, 2, null])
    expect(say(season([10, 2, 1, 60], [10, 4, 1, 60])).title).toBe('Same habit, more often')
    expect(say(season([10, 2, 1, 60], [10, 2, 1, 60])).title).toBe('Same old habit')
  })
  it('say when something else has taken over', () => {
    const { title, body } = say(season([10, 4, 1, 60], [10, 1, 3, 60]))
    expect(title).toBe('A new weak spot')
    expect(body).toMatch(/hanging pieces, which is dropping.*missed chances, which is rising/)
  })
  it('keep a habit you have beaten, at zero', () => {
    expect(habits(season([10, 4, 1, 60], [10, 0, 1, 60]))!.habits.at(-1)).toMatchObject({ id: 'hanging', now: 0, trend: 'dropping' })
  })
  it('do not call luck a trend', () => {
    // One a game, then four in three games.
    const before = Array.from({ length: 3 }, () => game('2026-03-01'))
    const after = Array.from({ length: 3 }, () => game('2026-03-05'))
    const analyses = new Map([...before.map((g) => check(g, { hanging: 1 })), ...after.map((g, i) => check(g, { hanging: i ? 1 : 2 }))])
    expect(habits(buildLog(newestFirst([...before, ...after]), analyses, {}, STARTED, '2026-03-12'))!.habits[0].trend).toBe('same')
  })
  it('wait until there is something to compare', () => {
    expect(habits(season([10, 1, 1, 60]))).toBeNull()
    expect(habits(season([0, 0, 0, 0], [10, 1, 1, 60]))).toBeNull()
    expect(habits(season([10, 1, 1, 60], [2, 1, 1, 60]))).toBeNull()
    expect(habits([])).toBeNull()
  })
  it('compare weeks with each other when there is nothing from before', () => {
    const found = habits(season([0, 0, 0, 0], [10, 4, 1, 60], [10, 2, 1, 60]))!
    expect([found.then.week, found.now.map((e) => e.week)]).toEqual([1, [2]])
    expect(found.habits[0]).toMatchObject({ then: 4, now: 2, trend: 'dropping' })
  })
})

describe('which games get checked', () => {
  const on = (day: string, count: number) => Array.from({ length: count }, () => game(day))
  it('covers new games, last week and the games from before, without being asked', () => {
    const before = on('2026-02-20', 30)
    const last = on('2026-03-05', 30)
    const now = on('2026-03-12', 25)
    const library = newestFirst([...before, ...last, ...now])
    const { auto, all } = checkOrder(library, library, STARTED, '2026-03-12')
    const from = (games: Game[]) => auto.filter((g) => games.includes(g)).length
    expect([from(now), from(last), from(before)]).toEqual([SAMPLE, SAMPLE, SAMPLE])
    expect(auto[0]).toBe(library[0])
    expect(new Set(all).size).toBe(library.length)
    expect(all.slice(0, auto.length)).toEqual(auto)
  })
  it('still fills in the log when you only count older dates', () => {
    const last = on('2026-03-05', 2)
    const { auto } = checkOrder([], last, STARTED, '2026-03-12')
    expect(auto).toEqual(last)
  })
  it('leaves weeks from long ago until you ask', () => {
    const early = on('2026-03-05', 2)
    const recent = on('2026-08-05', SAMPLE)
    const library = newestFirst([...early, ...recent])
    const { auto, all } = checkOrder(library, library, STARTED, '2026-08-06')
    expect(auto).toHaveLength(SAMPLE)
    expect(all).toHaveLength(SAMPLE + 2)
  })
})
