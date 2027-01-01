import { Chess, type Square } from 'chess.js'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from 'react'
import type { PieceKind } from '../../lib/pieceShapes'
import { PIECE_NAME } from '../../lib/explain'
import { sound } from '../../lib/sound'
import type { Color } from '../../lib/types'
import './board.css'
import { Fx, type FxHandle } from './Fx'
import { Piece } from './Piece'
import { follow, placement, type Step, type Tracked } from './track'

export type Tone = 'plain' | 'good' | 'brilliant' | 'great' | 'tricky' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'
export interface Arrow extends Step {
  kind: 'best' | 'danger' | 'hint'
}
export interface BoardMove extends Step {
  promotion?: string
}
export interface BoardHandle {
  shake(strength?: number): void
  burst(square: string, colors: string[], power?: number): void
}

interface Props {
  fen: string
  /** Says what the board shows, for screen readers. */
  label: string
  orientation?: Color
  lastMove?: Step | null
  tone?: Tone
  /** Stamp on the last move's square, like "??". */
  stamp?: string
  arrows?: Arrow[]
  /** Which side the player may move. Leave out for a board you only watch. */
  play?: Color | null
  onMove?: (move: BoardMove) => void
  silent?: boolean
  ref?: Ref<BoardHandle>
}

const FILES = 'abcdefgh'
const squareAt = (col: number, row: number, flip: boolean) =>
  flip ? FILES[7 - col] + (row + 1) : FILES[col] + (8 - row)
const cell = (square: string, flip: boolean) => {
  const file = FILES.indexOf(square[0])
  const rank = +square[1]
  return flip ? { col: 7 - file, row: rank - 1 } : { col: file, row: 8 - rank }
}

export function Board({
  fen,
  label,
  orientation = 'w',
  lastMove,
  tone = 'plain',
  stamp,
  arrows = [],
  play = null,
  onMove,
  silent,
  ref,
}: Props) {
  const flip = orientation === 'b'
  const fx = useRef<FxHandle>(null)
  const [scope, animate] = useAnimate<HTMLDivElement>()

  // Pieces keep their identity between positions; `gone` remembers what was just taken.
  const [track, setTrack] = useState(() => ({ fen, pieces: follow([], fen), gone: [] as Tracked[] }))
  let { pieces } = track
  if (track.fen !== fen) {
    pieces = follow(track.pieces, fen, lastMove)
    const alive = new Set(pieces.map((p) => p.id))
    setTrack({ fen, pieces, gone: track.pieces.filter((p) => !alive.has(p.id)) })
  }

  const [selected, setSelected] = useState<Square | null>(null)
  const [cursor, setCursor] = useState('e2')
  const [drag, setDrag] = useState<{ id: number; x: number; y: number } | null>(null)
  const [dropped, setDropped] = useState<number | null>(null)
  const [promoting, setPromoting] = useState<BoardMove | null>(null)

  const [seenFen, setSeenFen] = useState(fen)
  if (seenFen !== fen) {
    setSeenFen(fen)
    setSelected(null)
    setPromoting(null)
    setDrag(null)
  }

  const position = useMemo(() => new Chess(fen, { skipValidation: true }), [fen])
  const canPlay = play !== null && position.turn() === play && !!onMove
  const targets = useMemo(
    () => (selected && canPlay ? position.moves({ square: selected, verbose: true }) : []),
    [position, selected, canPlay],
  )
  const checked = position.inCheck()
    ? pieces.find((p) => p.kind === 'k' && p.color === position.turn())?.square
    : undefined

  // Sounds and shards belong to the position arriving, not to rendering.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const victim = track.gone.length === 1 ? track.gone[0] : null
    if (victim) {
      const { col, row } = cell(victim.square, flip)
      fx.current?.burst(
        (col + 0.5) / 8,
        (row + 0.5) / 8,
        victim.color === 'w' ? ['#fff8e6', '#d9c193', '#ffc800'] : ['#3a322e', '#17120f', '#ffc800'],
      )
    }
    if (!silent) {
      if (victim) sound.capture()
      else sound.move()
    }
    const clear = setTimeout(() => setDropped(null), 60)
    return () => clearTimeout(clear)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track])

  useImperativeHandle(ref, () => ({
    shake(strength = 1) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const d = 14 * strength
      void animate(
        scope.current,
        { x: [0, -d, d * 0.8, -d * 0.5, d * 0.3, 0], rotate: [0, -0.9 * strength, 0.7 * strength, -0.3, 0, 0] },
        { duration: 0.42, ease: 'easeOut' },
      )
    },
    burst(square, colors, power) {
      const { col, row } = cell(square, flip)
      fx.current?.burst((col + 0.5) / 8, (row + 0.5) / 8, colors, power)
    },
  }))

  const attempt = (from: string, to: string) => {
    const options = position.moves({ square: from as Square, verbose: true }).filter((m) => m.to === to)
    if (!options.length) return false
    if (options[0].promotion) setPromoting({ from, to })
    else onMove?.({ from, to })
    return true
  }

  const press = (square: string) => {
    const mine = position.get(square as Square)?.color === play
    if (selected && square !== selected && attempt(selected, square)) return setSelected(null)
    setSelected(mine && square !== selected ? (square as Square) : null)
  }

  const pointerSquare = (e: PointerEvent) => {
    const box = scope.current.getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width
    const y = (e.clientY - box.top) / box.height
    return { x, y, square: x < 0 || y < 0 || x >= 1 || y >= 1 ? null : squareAt(Math.floor(x * 8), Math.floor(y * 8), flip) }
  }

  const held = useRef<{ square: string; id: number; wasSelected: boolean; moved: boolean } | null>(null)

  const down = (e: PointerEvent) => {
    if (!canPlay || promoting || e.button !== 0) return
    const { square } = pointerSquare(e)
    if (!square) return
    setCursor(square)
    const piece = pieces.find((p) => p.square === square)
    if (piece?.color === play) {
      held.current = { square, id: piece.id, wasSelected: selected === square, moved: false }
      setSelected(square as Square)
      e.currentTarget.setPointerCapture(e.pointerId)
    } else press(square)
  }
  const moveOver = (e: PointerEvent) => {
    if (!held.current) return
    const { x, y } = pointerSquare(e)
    held.current.moved ||= Math.hypot(e.movementX, e.movementY) > 0
    if (held.current.moved) setDrag({ id: held.current.id, x, y })
  }
  const up = (e: PointerEvent) => {
    const grip = held.current
    held.current = null
    setDrag(null)
    if (!grip) return
    const { square } = pointerSquare(e)
    if (square && square !== grip.square) {
      setDropped(grip.id)
      if (attempt(grip.square, square)) setSelected(null)
      else setDropped(null)
    } else if (grip.wasSelected && square === grip.square) setSelected(null)
  }

  const keys = (e: KeyboardEvent) => {
    if (!canPlay) return
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (step) {
      const { col, row } = cell(cursor, flip)
      const next = squareAt(Math.min(7, Math.max(0, col + step[0])), Math.min(7, Math.max(0, row + step[1])), flip)
      setCursor(next)
      scope.current.querySelector<HTMLElement>(`[data-square="${next}"]`)?.focus()
    } else if (e.key === 'Enter' || e.key === ' ') press(cursor)
    else if (e.key === 'Escape') setSelected(null)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const targetSquares = new Map(targets.map((t) => [t.to as string, !!t.captured]))

  return (
    <div className="board-frame">
      <div
        ref={scope}
        className="board"
        data-tone={tone}
        data-play={canPlay || undefined}
        role={play ? 'group' : 'img'}
        aria-label={label}
        onPointerDown={down}
        onPointerMove={moveOver}
        onPointerUp={up}
        onPointerCancel={() => ((held.current = null), setDrag(null))}
        onKeyDown={keys}
      >
        <div className="squares">
          {Array.from({ length: 64 }, (_, i) => {
            const col = i % 8
            const row = Math.floor(i / 8)
            const square = squareAt(col, row, flip)
            const piece = play ? pieces.find((p) => p.square === square) : undefined
            const props = {
              key: square,
              'data-square': square,
              'data-dark': (col + row) % 2 === 1 || undefined,
              'data-last': square === lastMove?.from || square === lastMove?.to || undefined,
              'data-selected': square === selected || undefined,
              'data-check': square === checked || undefined,
              'data-target': targetSquares.has(square) ? (targetSquares.get(square) ? 'take' : 'go') : undefined,
            }
            const { key, ...rest } = props
            const coords = (
              <>
                {col === 0 && <span className="rank">{square[1]}</span>}
                {row === 7 && <span className="file">{square[0]}</span>}
              </>
            )
            return play ? (
              <button
                key={key}
                {...rest}
                type="button"
                tabIndex={square === cursor ? 0 : -1}
                aria-label={`${square}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAME[piece.kind]}` : ''}`}
              >
                {coords}
              </button>
            ) : (
              <div key={key} {...rest}>
                {coords}
              </div>
            )
          })}
        </div>

        <div className="pieces" aria-hidden>
          <AnimatePresence initial={false}>
            {pieces.map((p) => {
              const { col, row } = cell(p.square, flip)
              const dragging = drag?.id === p.id
              const x = dragging ? `${(drag.x * 8 - 0.5) * 100}%` : `${col * 100}%`
              const y = dragging ? `${(drag.y * 8 - 0.62) * 100}%` : `${row * 100}%`
              const instant = dragging || dropped === p.id
              const arriving = p.square === lastMove?.to
              return (
                <motion.div
                  key={p.id}
                  className="piece"
                  data-dragging={dragging || undefined}
                  style={{ zIndex: dragging ? 5 : arriving ? 3 : 1 }}
                  initial={{ x, y, scale: 0.4, opacity: 0 }}
                  animate={{ x, y, scale: dragging ? 1.22 : 1, opacity: 1, rotate: 0 }}
                  exit={{
                    scale: [1, 1.35, 0.5],
                    rotate: col > 3 ? 260 : -260,
                    x: `${(col + (col > 3 ? 1.6 : -1.6)) * 100}%`,
                    y: [`${row * 100}%`, `${(row - 0.9) * 100}%`, `${(row + 1.2) * 100}%`],
                    opacity: [1, 1, 0],
                    zIndex: 4,
                    transition: { duration: 0.5, ease: 'easeOut' },
                  }}
                  transition={
                    instant
                      ? { duration: 0 }
                      : { type: 'spring', stiffness: 520, damping: 34, mass: 0.8, scale: { duration: 0.18 } }
                  }
                >
                  <Piece kind={p.kind} color={p.color} />
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>

        <Arrows arrows={arrows} flip={flip} />

        <AnimatePresence>
          {stamp && lastMove && (
            <motion.div
              key={lastMove.to + stamp}
              className="stamp display"
              data-tone={tone}
              style={{
                left: `${(cell(lastMove.to, flip).col + 0.86) * 12.5}%`,
                top: `${(cell(lastMove.to, flip).row + 0.14) * 12.5}%`,
              }}
              initial={{ scale: 3.2, opacity: 0, rotate: -30 }}
              animate={{ scale: 1, opacity: 1, rotate: -8 }}
              exit={{ scale: 0, opacity: 0, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 700, damping: 24, delay: 0.12 }}
            >
              {stamp}
            </motion.div>
          )}
        </AnimatePresence>

        {promoting && (
          <div className="promote" role="group" aria-label="Promote to">
            {(['q', 'n', 'r', 'b'] as PieceKind[]).map((kind) => (
              <button
                key={kind}
                type="button"
                autoFocus={kind === 'q'}
                aria-label={PIECE_NAME[kind]}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  setPromoting(null)
                  onMove?.({ ...promoting, promotion: kind })
                }}
              >
                <Piece kind={kind} color={play!} />
              </button>
            ))}
          </div>
        )}
        <Fx ref={fx} />
      </div>
    </div>
  )
}

function Arrows({ arrows, flip }: { arrows: Arrow[]; flip: boolean }) {
  return (
    <svg className="arrows" viewBox="0 0 8 8" aria-hidden>
      <AnimatePresence>
        {arrows.map((a) => {
          const from = cell(a.from, flip)
          const to = cell(a.to, flip)
          const dx = to.col - from.col
          const dy = to.row - from.row
          const length = Math.hypot(dx, dy)
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI
          const tip = length - 0.18
          return (
            <motion.g
              key={a.kind + a.from + a.to}
              data-kind={a.kind}
              transform={`translate(${from.col + 0.5} ${from.row + 0.5}) rotate(${angle})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
            >
              <motion.path
                d={`M0.3 -0.085 L${tip - 0.38} -0.085 L${tip - 0.44} -0.27 L${tip} 0 L${tip - 0.44} 0.27 L${tip - 0.38} 0.085 L0.3 0.085 Z`}
                initial={{ scaleX: 0.2 }}
                animate={{ scaleX: 1 }}
                style={{ originX: 0, originY: 0.5 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.1 }}
              />
            </motion.g>
          )
        })}
      </AnimatePresence>
    </svg>
  )
}

/** A still board with no identity tracking, for thumbnails. */
export function MiniBoard({ fen, orientation = 'w', label }: { fen: string; orientation?: Color; label: string }) {
  const flip = orientation === 'b'
  return (
    <div className="board mini" role="img" aria-label={label}>
      <div className="checker" />
      <div className="pieces" aria-hidden>
        {placement(fen).map((p) => {
          const { col, row } = cell(p.square, flip)
          return (
            <div key={p.square} className="piece" style={{ transform: `translate(${col * 100}%, ${row * 100}%)` }}>
              <Piece kind={p.kind} color={p.color} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
