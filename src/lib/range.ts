import type { Game } from './types'

/** The dates a player wants counted, as "YYYY-MM-DD" in their own time zone. Both ends included; null is open. */
export interface DateRange {
  from: string | null
  to: string | null
}

export const ALL_TIME: DateRange = { from: null, to: null }
export const isAllTime = (r: DateRange) => !r.from && !r.to
export const onwards = (year: number): DateRange => ({ from: `${year}-01-01`, to: null })

/** Local midnight at the start of a day, `plus` days on. */
export const midnight = (day: string, plus = 0) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d + plus)
}

/** Unix seconds: first moment counted, and the first moment after it stops. */
const bounds = ({ from, to }: DateRange, slack = 0) => [
  from ? midnight(from, -slack).getTime() / 1000 : -Infinity,
  to ? midnight(to, 1 + slack).getTime() / 1000 : Infinity,
]

export function within(games: Game[], range: DateRange): Game[] {
  if (isAllTime(range)) return games
  const [start, stop] = bounds(range)
  return games.filter((g) => g.end >= start && g.end < stop)
}

/**
 * Whether a chess.com archive (".../games/2026/01") could hold a game in range. A day's slack at each
 * end, because their months and your days don't start at the same moment.
 */
export function monthInRange(url: string, range: DateRange): boolean {
  const [, y, m] = /\/(\d{4})\/(\d{2})$/.exec(url) ?? []
  if (!y) return true
  const [start, stop] = bounds(range, 1)
  return Date.UTC(+y, +m, 1) / 1000 > start && Date.UTC(+y, +m - 1, 1) / 1000 < stop
}

const dates = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const written = (day: string) => dates.format(midnight(day))

/** "2026 onwards", "2025", "Since 5 Mar 2026", "5 – 28 Mar 2026". */
export function rangeLabel({ from, to }: DateRange): string {
  if (!from && !to) return 'All games'
  const year = from?.endsWith('-01-01') ? from.slice(0, 4) : null
  if (year && !to) return `${year} onwards`
  if (year && to === `${year}-12-31`) return year
  if (!to) return `Since ${written(from!)}`
  return from ? dates.formatRange(midnight(from), midnight(to)) : `Up to ${written(to)}`
}
