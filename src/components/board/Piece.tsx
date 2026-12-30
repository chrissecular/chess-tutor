import { memo } from 'react'
import { PIECES, type PieceKind } from '../../lib/pieceShapes'
import type { Color } from '../../lib/types'

const INK = {
  w: { fill: '#fff8e6', shade: '#d9c193', line: '#17120f', detail: '#17120f' },
  b: { fill: '#3a322e', shade: '#17120f', line: '#0b0908', detail: '#9c8f84' },
}
const KINDS = Object.keys(PIECES) as PieceKind[]

/** Clip paths shared by every piece on the page. Mounted once, at the root. */
export function PieceDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        {KINDS.map((k) => (
          <clipPath id={`clip-${k}`} key={k}>
            <path d={PIECES[k].body} />
          </clipPath>
        ))}
      </defs>
    </svg>
  )
}

/** Cel-shaded: a shade copy of the silhouette with the lit copy slid off it. */
export const Piece = memo(function Piece({ kind, color }: { kind: PieceKind; color: Color }) {
  const { body, detail, dots } = PIECES[kind]
  const ink = INK[color]
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <path d={body} fill={ink.shade} stroke={ink.line} strokeWidth="7" strokeLinejoin="round" />
      <g clipPath={`url(#clip-${kind})`}>
        <path d={body} fill={ink.shade} />
        <path d={body} fill={ink.fill} transform="translate(-9 -2)" />
        <path d={detail} stroke={ink.detail} strokeWidth="3.2" strokeLinecap="round" fill="none" />
        {dots?.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={ink.detail} />)}
      </g>
    </svg>
  )
})
