import { useId, useRef, useState, type PointerEvent } from 'react'
import { isBad } from '../lib/explain'
import type { Analysis, Color } from '../lib/types'

/** Your win chance over the game. Above the middle line you're winning. Click or drag to jump. */
export function WinGraph({ analysis, me, ply, onSeek }: { analysis: Analysis; me: Color; ply: number; onSeek: (ply: number) => void }) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const { curve, moves } = analysis
  const last = curve.length - 1
  const mine = (i: number) => (me === 'w' ? curve[i] : 100 - curve[i])
  const x = (i: number) => (i / last) * 1000
  const y = (i: number) => 200 - mine(i) * 2
  const line = curve.map((_, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(i).toFixed(1)}`).join('')
  const area = `${line}L1000 100L0 100Z`

  const find = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * last)
  }
  const at = hover ?? ply
  const move = moves[at - 1]

  return (
    <div
      ref={box}
      className="win-graph"
      role="slider"
      aria-label="Your win chance across the game"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={ply}
      aria-valuetext={`Move ${Math.ceil(ply / 2)}, win chance ${mine(ply).toFixed(0)}%`}
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        onSeek(find(e))
      }}
      onPointerMove={(e) => {
        setHover(find(e))
        if (e.buttons) onSeek(find(e))
      }}
      onPointerLeave={() => setHover(null)}
    >
      <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden>
        <clipPath id={`${id}a`}>
          <rect width="1000" height="100" />
        </clipPath>
        <clipPath id={`${id}b`}>
          <rect y="100" width="1000" height="100" />
        </clipPath>
        <path d={area} className="ahead" clipPath={`url(#${id}a)`} />
        <path d={area} className="behind" clipPath={`url(#${id}b)`} />
        <line x1="0" x2="1000" y1="100" y2="100" />
        <path d={line} className="curve" />
      </svg>
      {moves.map(
        (m) =>
          m.color === me &&
          isBad(m.cls) &&
          m.cls !== 'inaccuracy' && (
            <i
              key={m.ply}
              className="oops"
              data-cls={m.cls}
              style={{ left: `${x(m.ply + 1) / 10}%`, top: `${y(m.ply + 1) / 2}%` }}
            />
          ),
      )}
      <i className="needle" style={{ left: `${x(ply) / 10}%` }} />
      {hover !== null && (
        <div className="graph-tip" style={{ left: `${Math.min(86, Math.max(14, x(at) / 10))}%` }}>
          <strong>{mine(at).toFixed(0)}%</strong>
          {move ? `${Math.floor(move.ply / 2) + 1}${move.color === 'w' ? '.' : '...'} ${move.san}` : 'Start'}
        </div>
      )}
    </div>
  )
}
