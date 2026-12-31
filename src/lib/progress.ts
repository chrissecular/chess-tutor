import { buildInsights, score, type Insights } from './insights'
import { midnight, within, type DateRange } from './range'
import type { Analysis, Game, LeakId, TimeClass } from './types'

/** When a player began, as "YYYY-MM-DD" where they are, and the last weekly update they opened. */
export interface Progress {
  started: string
  seen: number
}

/** Rematches solved, opening lines finished, and games won that had slipped away. */
export interface Practice {
  solved: number
  lines: number
  /** Missing from days saved before you could do this. */
  won?: number
}

/** One line of the log. The numbers are worked out from the games each time, so nothing in it can go stale. */
export interface Entry {
  /** 1 is your first week. 0 is the last games you played before it. */
  week: number
  /** Null for the games before you started, which can be any age. */
  dates: { from: string; to: string } | null
  /** Not over yet. */
  live: boolean
  insights: Insights
  /** Per checked game. */
  blunders: number | null
  /** After the last rated game, at the speed you play most. */
  rating: number | null
  /** Points won or lost since the rated game before it. */
  ratingChange: number | null
  practice: Practice
}

/** Games checked per week without being asked, and how many from before you started to compare with. */
export const SAMPLE = 20
/** Fewer checked games than this say nothing about how you're playing. */
export const ENOUGH = 3
/** Finished weeks that get checked by themselves, for anyone who has been away. */
const CATCH_UP = 4
/** Points of accuracy. One week's games wander by more than one point anyway. */
const CLEAR = 2

export const dayOf = (date: Date) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')

/** Weeks run from the day you started, not from Monday, so the first one is as long as the rest. */
export function weekOf(started: string, day: string): number {
  // Rounded, because the clocks change and some days are 23 or 25 hours long.
  const days = Math.round((midnight(day).getTime() - midnight(started).getTime()) / 86_400_000)
  return Math.floor(days / 7) + 1
}
export const weekDates = (started: string, week: number) => ({
  from: dayOf(midnight(started, (week - 1) * 7)),
  to: dayOf(midnight(started, week * 7 - 1)),
})
/** Weeks that are over. Each one has an update. */
export const finishedWeeks = (started: string, today: string) => Math.max(0, weekOf(started, today) - 1)

const inWeek = (games: Game[], started: string, week: number) => within(games, weekDates(started, week))
/** `games` are newest first everywhere in here. */
const beforeStart = (games: Game[], started: string) => {
  const start = midnight(started).getTime() / 1000
  return games.filter((g) => g.end < start).slice(0, SAMPLE)
}

/** Whether a month could hold games the log needs: a month's worth before you started, and everything since. */
export const logRange = (started: string): DateRange => ({ from: dayOf(midnight(started, -31)), to: null })

/**
 * The order games get checked in. `auto` ones are checked without being asked: your newest, then enough of
 * each recent week to fill in the log, then the games from before you started.
 */
export function checkOrder(games: Game[], library: Game[], started: string, today: string): { auto: Game[]; all: Game[] } {
  const week = weekOf(started, today)
  const recent = Array.from({ length: Math.max(0, Math.min(week, CATCH_UP + 1)) }, (_, i) => week - i)
  const auto = new Set([
    ...games.slice(0, SAMPLE),
    ...recent.flatMap((n) => inWeek(library, started, n).slice(0, SAMPLE)),
    ...beforeStart(library, started),
  ])
  return { auto: [...auto], all: [...new Set([...auto, ...games])] }
}

/** Every week since you started, newest first, then the games from before. */
export function buildLog(
  library: Game[],
  analyses: ReadonlyMap<string, Analysis>,
  practice: Record<string, Practice>,
  started: string,
  today: string,
): Entry[] {
  // Fly west on your first day and today can come before it.
  const now = Math.max(1, weekOf(started, today))
  const before = beforeStart(library, started)
  const start = midnight(started).getTime() / 1000

  const speeds = new Map<TimeClass, number>()
  for (const g of [...library.filter((g) => g.end >= start), ...before]) {
    if (g.rated) speeds.set(g.timeClass, (speeds.get(g.timeClass) ?? 0) + 1)
  }
  const speed = [...speeds].toSorted((a, b) => b[1] - a[1])[0]?.[0]
  const rated = library.filter((g) => g.rated && g.timeClass === speed)
  const ratingIn = (g: Game | undefined) => (g ? (g.me === 'w' ? g.white : g.black).rating : null)

  const practised = new Map<number, Practice>()
  for (const [day, { solved, lines, won = 0 }] of Object.entries(practice)) {
    const week = weekOf(started, day)
    const sum = practised.get(week) ?? { solved: 0, lines: 0 }
    practised.set(week, { solved: sum.solved + solved, lines: sum.lines + lines, ...((sum.won || won) && { won: (sum.won ?? 0) + won }) })
  }

  const entry = (week: number, games: Game[]): Entry => {
    const checked = games.filter((g) => analyses.has(g.id))
    const blunders = checked.reduce(
      (n, g) => n + analyses.get(g.id)!.moves.filter((m) => m.color === g.me && m.cls === 'blunder').length,
      0,
    )
    const last = games.find((g) => g.rated && g.timeClass === speed)
    const first = games.at(-1)
    const rating = ratingIn(last)
    const earlier = week > 0 && first ? ratingIn(rated.find((g) => g.end < first.end)) : null
    return {
      week,
      dates: week ? weekDates(started, week) : null,
      live: week === now,
      insights: buildInsights(games, analyses),
      blunders: checked.length ? blunders / checked.length : null,
      rating,
      ratingChange: rating === null || earlier === null ? null : rating - earlier,
      practice: (week && practised.get(week)) || { solved: 0, lines: 0 },
    }
  }
  const weeks = Array.from({ length: now }, (_, i) => entry(now - i, inWeek(library, started, now - i)))
  return before.length ? [...weeks, entry(0, before)] : weeks
}

/** The last entry before this one with any games in it. */
export const previous = (log: Entry[], entry: Entry) =>
  log.slice(log.indexOf(entry) + 1).find((e) => e.insights.total.games > 0) ?? null

/** "the week before", "in week 2", "before you started". */
export const whenWas = (entry: Entry, than: Entry) =>
  than.week === 0 ? 'before you started' : than.week === entry.week - 1 ? 'the week before' : `in week ${than.week}`

const games = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`

/** The weekly update in a headline and a sentence or two. */
export function headline(entry: Entry, than: Entry | null): { title: string; body: string } {
  const { total, accuracy, checked } = entry.insights
  if (!total.games) {
    const { solved, lines } = entry.practice
    return {
      title: 'Quiet week',
      body: `You didn’t play in week ${entry.week}${solved || lines ? ', but you kept practising here' : ''}. Play a few games and they’ll be in your next update.`,
    }
  }
  const played = `You played ${games(total.games)} in week ${entry.week} and scored ${score(total).toFixed(0)}%.`
  const old = than?.insights
  if (accuracy === null || checked < ENOUGH || !than || old!.accuracy === null || old!.checked < ENOUGH) {
    return { title: `Week ${entry.week} is in`, body: played }
  }
  const change = Math.round(accuracy) - Math.round(old!.accuracy)
  const when = whenWas(entry, than)
  if (change >= CLEAR) return { title: 'Getting sharper', body: `${played} Your moves were more accurate than ${when}.` }
  if (change <= -CLEAR) return { title: 'Tough week', body: `${played} Your moves were less accurate than ${when}.` }
  return { title: 'Holding steady', body: `${played} Your moves were about as accurate as ${when}.` }
}

export interface Habit {
  id: LeakId
  /** Times per checked game, oldest first. Null where nothing was checked. */
  points: { entry: Entry; rate: number | null }[]
  /** Before you started, or in your first week if there's nothing from before. */
  then: number
  /** Over your last two finished weeks. */
  now: number
  trend: 'dropping' | 'rising' | 'same'
  /** Win chance lost per game, for ordering. */
  costThen: number
  costNow: number
}

/**
 * Whether each kind of mistake is going away. It's counted per checked game, so a busy week doesn't look like
 * a bad one. Null until there are enough checked games on both sides to compare.
 */
export function habits(log: Entry[]): { habits: Habit[]; now: Entry[]; then: Entry } | null {
  const checked = log.filter((e) => e.insights.checked > 0)
  const finished = checked.filter((e) => e.week > 0 && !e.live)
  const now = (finished.length ? finished : checked.filter((e) => e.live)).slice(0, 2)
  const then = checked.at(-1)
  if (!then || now.includes(then)) {
    // Two weeks and nothing from before: one against the other.
    if (then && now.length === 2) now.pop()
    else return null
  }
  const sizeNow = now.reduce((n, e) => n + e.insights.checked, 0)
  const sizeThen = then.insights.checked
  if (sizeNow < ENOUGH || sizeThen < ENOUGH) return null

  const leak = (e: Entry, id: LeakId) => e.insights.leaks.find((l) => l.id === id)
  const ids = new Set([...now, then].flatMap((e) => e.insights.leaks.map((l) => l.id)))
  const list = [...ids].map((id): Habit => {
    const countNow = now.reduce((n, e) => n + (leak(e, id)?.count ?? 0), 0)
    const countThen = leak(then, id)?.count ?? 0
    const [a, b] = [countNow / sizeNow, countThen / sizeThen]
    // How far apart two rates like these land by luck alone. Smaller changes don't count as a trend.
    const luck = Math.sqrt(countNow / sizeNow ** 2 + countThen / sizeThen ** 2)
    const real = Math.abs(a - b) > luck && Math.abs(a - b) >= 0.15 * Math.max(a, b)
    return {
      id,
      points: log.toReversed().map((entry) => ({
        entry,
        rate: entry.insights.checked ? (leak(entry, id)?.count ?? 0) / entry.insights.checked : null,
      })),
      then: b,
      now: a,
      trend: !real ? 'same' : a < b ? 'dropping' : 'rising',
      costThen: leak(then, id)?.costPerGame ?? 0,
      costNow: now.reduce((n, e) => n + (leak(e, id)?.cost ?? 0), 0) / sizeNow,
    }
  })
  return { habits: list.toSorted((a, b) => b.costNow - a.costNow || b.costThen - a.costThen), now, then }
}

/** Answers "is it still the same thing?" */
export function habitVerdict(list: Habit[], name: (id: LeakId) => string): { title: string; body: string } {
  const top = list[0]
  const was = list.toSorted((a, b) => b.costThen - a.costThen)[0]
  const move = ({ now, then, trend }: Habit) =>
    trend === 'dropping'
      ? `is dropping, from ${then.toFixed(1)} a game to ${now.toFixed(1)}`
      : trend === 'rising'
        ? `is rising, from ${then.toFixed(1)} a game to ${now.toFixed(1)}`
        : `hasn’t really changed, at ${now.toFixed(1)} a game`
  if (top === was) {
    return {
      title: { dropping: 'Same habit, less often', rising: 'Same habit, more often', same: 'Same old habit' }[top.trend],
      body: `Your costliest habit is the one you started with: ${name(top.id).toLowerCase()}. It ${move(top)}.`,
    }
  }
  return {
    title: 'A new weak spot',
    body: `Your costliest habit was ${name(was.id).toLowerCase()}, which ${move(was)}. Now it’s ${name(top.id).toLowerCase()}, which ${move(top)}.`,
  }
}
