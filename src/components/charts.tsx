import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { Bucket } from '../lib/insights'
import './charts.css'

const dateLabel = (t: number, long = false) =>
  new Date(t * 1000).toLocaleDateString(undefined, long ? { day: 'numeric', month: 'short', year: 'numeric' } : { month: 'short', year: '2-digit' })

/** Rating over time: one line, a crosshair that finds the nearest game, and a table behind it. */
export function RatingChart({ points }: { points: { t: number; rating: number }[] }) {
  const [at, setAt] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const W = 1000
  const H = 300
  const ratings = points.map((p) => p.rating)
  const step = niceStep(Math.max(...ratings) - Math.min(...ratings))
  const low = Math.floor(Math.min(...ratings) / step) * step
  const high = Math.max(low + step, Math.ceil(Math.max(...ratings) / step) * step)
  const x = (i: number) => (points.length < 2 ? W / 2 : (i / (points.length - 1)) * W)
  const y = (r: number) => H - ((r - low) / (high - low)) * H
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.rating).toFixed(1)}`).join('')
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  const peak = ratings.indexOf(Math.max(...ratings))
  const shown = at === null ? null : points[at]

  const find = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    setAt(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (points.length - 1)))
  }
  const keys = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!d) return
    e.preventDefault()
    setAt((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + d)))
  }

  return (
    <figure className="rating-chart">
      <div className="rc-body">
        <div className="rc-axis" aria-hidden>
          {ticks.map((t) => (
            <span key={t} style={{ bottom: `${((t - low) / (high - low)) * 100}%` }}>
              {t}
            </span>
          ))}
        </div>
        <div
          ref={box}
          className="rc-plot"
          tabIndex={0}
          role="img"
          aria-label={`Rating from ${ratings[0]} to ${ratings.at(-1)} over ${points.length} games, best ${ratings[peak]}. Use the arrow keys to read each game.`}
          onPointerMove={find}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={keys}
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            {ticks.map((t) => (
              <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} className="grid" />
            ))}
            <path d={`${path}L${W} ${H}L0 ${H}Z`} className="wash" />
            <path d={path} className="line" pathLength="1" />
          </svg>
          <Dot x={x(peak) / W} y={y(ratings[peak]) / H} label={`Best ${ratings[peak]}`} />
          {peak !== points.length - 1 && <Dot x={1} y={y(ratings.at(-1)!) / H} label={`${ratings.at(-1)}`} end below={ratings.at(-2)! > ratings.at(-1)!} />}
          {shown && at !== null && (
            <>
              <i className="hair" style={{ left: `${(x(at) / W) * 100}%` }} />
              <i className="dot live" style={{ left: `${(x(at) / W) * 100}%`, top: `${(y(shown.rating) / H) * 100}%` }} />
              <div className="tip" style={{ left: `${Math.min(88, Math.max(12, (x(at) / W) * 100))}%` }}>
                <strong>{shown.rating}</strong>
                {dateLabel(shown.t, true)}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="rc-dates" aria-hidden>
        <span>{dateLabel(points[0].t)}</span>
        <span>{dateLabel(points.at(-1)!.t)}</span>
      </div>
      <details>
        <summary>See it as a table</summary>
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Rating at month end</th>
              <th>Games</th>
            </tr>
          </thead>
          <tbody>
            {byMonth(points).map((m) => (
              <tr key={m.month}>
                <td>{m.month}</td>
                <td>{m.rating}</td>
                <td>{m.games}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

function Dot({ x, y, label, end, below }: { x: number; y: number; label: string; end?: boolean; below?: boolean }) {
  return (
    <i className="dot" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} data-end={end || x > 0.9 || undefined} data-below={below || undefined}>
      <span>{label}</span>
    </i>
  )
}

function niceStep(range: number) {
  const raw = Math.max(range, 20) / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
}

function byMonth(points: { t: number; rating: number }[]) {
  const months = new Map<string, { month: string; rating: number; games: number }>()
  for (const p of points) {
    const month = new Date(p.t * 1000).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    const row = months.get(month) ?? { month, rating: 0, games: 0 }
    months.set(month, { month, rating: p.rating, games: row.games + 1 })
  }
  return [...months.values()].toReversed()
}

/** Mistake rate per bucket. The worst reliable bucket is the story, so it gets the colour. */
export function RateBars({ buckets, title }: { buckets: Bucket[]; title: string }) {
  const id = useId()
  const solid = buckets.filter((b) => b.moves >= 10)
  const worst = Math.max(...solid.map((b) => b.rate), 0)
  const scale = Math.max(...buckets.map((b) => b.rate), 1)
  return (
    <div className="rate-bars" role="table" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {buckets.map((b) => (
        <div key={b.label} role="row" className="rate-row" data-worst={(b.rate === worst && worst > 0 && b.moves >= 10) || undefined}>
          <span role="rowheader">{b.label}</span>
          <span className="track" aria-hidden>
            <i style={{ width: `${(b.rate / scale) * 100}%` }} />
          </span>
          <strong role="cell">{b.moves ? `${b.rate.toFixed(0)}%` : 'None'}</strong>
          <small role="cell">
            {b.mistakes} of {b.moves}
          </small>
        </div>
      ))}
    </div>
  )
}

export interface WeekBar {
  key: number
  name: string
  /** What fits under a bar. */
  short: string
  /** Null where there's nothing to count. */
  value: number | null
  kind: 'before' | 'week' | 'live'
}

/** One small column per week, each with its number on top. Give a set of these the same `max` and they compare. */
export function WeekBars({ bars, max, label }: { bars: WeekBar[]; max: number; label: string }) {
  const read = bars.map((b) => `${b.name}: ${b.value === null ? 'nothing checked' : b.value.toFixed(1)}`).join('. ')
  return (
    <div className="week-bars" role="img" aria-label={`${label}. ${read}.`}>
      {bars.map((b) => (
        <div key={b.key} data-kind={b.kind} title={b.value === null ? `${b.name}: nothing checked` : `${b.name}: ${b.value.toFixed(1)} a game`}>
          <span>
            <b>{b.value === null ? '' : b.value.toFixed(1)}</b>
            {b.value !== null && <i style={{ height: `${(b.value / max) * 100}%` }} />}
          </span>
          <small>{b.short}</small>
        </div>
      ))}
    </div>
  )
}
