import { Chess } from 'chess.js'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Arrow, BoardHandle, BoardMove, Tone } from '../components/board/Board'
import { Fit, type SlamMessage } from '../components/ui'
import { CLASS_LABEL, PIECE_NAME } from '../lib/explain'
import { judge, lesson } from '../lib/judge'
import { sound } from '../lib/sound'
import { parseUci } from '../lib/tactics'
import type { Color, Game, MoveReview } from '../lib/types'
import { liveEngine } from '../store'
import { isDue, useTraining } from '../training'

type Stage = 'oops' | 'ask' | 'checking' | 'wrong' | 'right' | 'shown'
interface Step {
  from: string
  to: string
}
interface State {
  move: MoveReview
  /** What the opponent had just played. */
  previous: Step | null
  stage: Stage
  trial?: { fen: string; last: Step; san: string }
  chance?: number
  note?: string
  reply?: string
  hint?: boolean
}

/** What the board shows while you work it out. Null leaves the game's own position up. */
export interface WorkoutView {
  fen: string
  last: Step | null
  tone: Tone
  arrows: Arrow[]
  play: Color | null
  chance: number
}

/** How long the blunder stays on the board before it rewinds. */
const OOPS = 1400

/** Stops the replay on your blunder, takes the move back, and asks you for a better one. */
export function useWorkout(
  game: Game,
  board: RefObject<BoardHandle | null>,
  hit: (m: Omit<SlamMessage, 'id'>, hold?: number) => void,
) {
  const [state, setState] = useState<State | null>(null)
  /** Goes up whenever the question changes, so a late engine answer can't land on the wrong one. */
  const turn = useRef(0)
  const missed = useRef(false)
  const done = useRef(new Set<number>())

  const start = useCallback((move: MoveReview, before: MoveReview | null) => {
    turn.current++
    missed.current = false
    setState({ move, previous: before && parseUci(before.uci), stage: 'oops' })
  }, [])
  const close = useCallback(() => {
    turn.current++
    setState(null)
  }, [])

  const stage = state?.stage
  useEffect(() => {
    if (stage !== 'oops') return
    const timer = setTimeout(() => setState((s) => s && { ...s, stage: 'ask' }), OOPS)
    return () => clearTimeout(timer)
  }, [stage])

  /** Rematch deals the same positions, so what happens here counts there too. */
  const record = (move: MoveReview, right: boolean) => {
    const key = `${game.id}:${move.ply}`
    const { rematches, answer } = useTraining.getState()
    if (isDue(rematches[key])) answer(key, right, 0)
  }
  const miss = (move: MoveReview) => {
    if (!missed.current) record(move, false)
    missed.current = true
  }

  const tryMove = async (m: BoardMove) => {
    if (!state) return
    const { move } = state
    const chess = new Chess(move.fen)
    const { san } = chess.move(m)
    const mine = ++turn.current
    setState({ ...state, stage: 'checking', trial: { fen: chess.fen(), last: m, san } })
    const verdict = await judge(move, m, liveEngine())
    if (turn.current !== mine) return
    setState((s) => s && { ...s, stage: verdict.right ? 'right' : 'wrong', chance: verdict.chance, note: verdict.note, reply: verdict.reply })
    if (verdict.right) {
      done.current.add(move.ply)
      if (!missed.current) record(move, true)
      hit({ text: missed.current ? 'Got there' : 'Found it', sub: san, tone: 'good' }, 900)
      sound.right(missed.current ? 1 : 3)
      board.current?.burst(m.to, ['#00b871', '#ffc800', '#fff8e6'], missed.current ? 1.5 : 2.5)
    } else {
      miss(move)
      sound.wrong()
      board.current?.shake(0.7)
    }
  }

  const retry = () => {
    turn.current++
    setState((s) => s && { ...s, stage: 'ask', trial: undefined, chance: undefined, note: undefined, reply: undefined })
  }
  const hint = () => {
    if (!state) return
    miss(state.move)
    setState({ ...state, hint: true })
  }
  const reveal = () => {
    if (!state) return
    const { move } = state
    turn.current++
    miss(move)
    done.current.add(move.ply)
    const chess = new Chess(move.fen)
    const m = chess.move(parseUci(move.bestUci!))
    setState({ ...state, stage: 'shown', trial: { fen: chess.fen(), last: { from: m.from, to: m.to }, san: m.san }, chance: move.before })
  }

  /** Your own blunders, until you've solved them. Replaying the game doesn't ask twice. */
  const wants = useCallback(
    (move: MoveReview | undefined) =>
      !!move && move.color === game.me && move.cls === 'blunder' && !!move.bestUci && !done.current.has(move.ply),
    [game.me],
  )

  let view: WorkoutView | null = null
  if (state && state.stage !== 'oops') {
    const { move, trial, reply } = state
    view = {
      fen: trial?.fen ?? move.fen,
      last: trial?.last ?? state.previous,
      tone: stage === 'right' || stage === 'shown' ? 'good' : stage === 'wrong' ? 'blunder' : 'plain',
      arrows: stage === 'wrong' && reply ? [{ ...parseUci(reply), kind: 'danger' }] : [],
      play: stage === 'ask' ? move.color : null,
      chance: state.chance ?? move.before,
    }
  }
  return { state, view, wants, start, close, tryMove, retry, hint, reveal }
}

export type Workout = ReturnType<typeof useWorkout>

export function WorkoutCard({ workout, onContinue, onStay, atEnd }: { workout: Workout; onContinue: () => void; onStay: () => void; atEnd: boolean }) {
  const [tip, setTip] = useState(false)
  const { state } = workout
  if (!state) return null
  const { move, stage, trial } = state
  const settled = stage === 'right' || stage === 'shown'
  const side = move.color === 'w' ? 'White' : 'Black'
  const from = move.bestUci!.slice(0, 2)
  const piece = PIECE_NAME[new Chess(move.fen).get(from as 'a1')!.type]
  const { body, habit } = lesson(move, trial?.san, stage === 'right')

  return (
    <Fit className="coach workout" key={stage}>
      <section aria-live="polite" data-tip={tip || undefined}>
        <p className="coach-move">
          <strong>
            {Math.floor(move.ply / 2) + 1}
            {move.color === 'w' ? '.' : '...'} {move.san}
          </strong>
          <span>{CLASS_LABEL[move.cls]}</span>
        </p>
        {settled ? (
          <>
            <h1 className="display san">{trial!.san}</h1>
            <p className="say">{body}</p>
            <p className="habit slab">{habit}</p>
            <div className="coach-actions">
              <button type="button" className="btn small yellow" onClick={atEnd ? onStay : onContinue} autoFocus>
                {atEnd ? 'Back to the game' : 'Keep watching'}
              </button>
              {!atEnd && (
                <button type="button" className="btn small ghost" onClick={onStay}>
                  Look closer
                </button>
              )}
              <button type="button" className="btn small ghost tip-toggle" aria-pressed={tip} onClick={() => setTip(!tip)}>
                {tip ? 'Back' : 'Tip'}
              </button>
            </div>
          </>
        ) : stage === 'wrong' ? (
          <>
            <h1 className="display">Not that</h1>
            <p>{state.note}</p>
            <div className="coach-actions">
              <button type="button" className="btn small yellow" onClick={workout.retry} autoFocus>
                Try again
              </button>
              <button type="button" className="btn small ghost" onClick={workout.reveal}>
                Show me
              </button>
            </div>
          </>
        ) : stage === 'ask' ? (
          <>
            <h1 className="display">Find a better move</h1>
            <p>
              You played {move.san} and your win chance fell from {move.before.toFixed(0)}% to {move.after.toFixed(0)}%. You’re {side}.{' '}
              {state.hint ? <strong className="hint">Look at your {piece} on {from}.</strong> : 'What should you have played?'}
            </p>
            <div className="coach-actions">
              {!state.hint && (
                <button type="button" className="btn small yellow" onClick={workout.hint}>
                  Hint
                </button>
              )}
              <button type="button" className="btn small ghost" onClick={workout.reveal}>
                Show me
              </button>
              <button type="button" className="btn small ghost" onClick={atEnd ? onStay : onContinue}>
                Skip
              </button>
            </div>
          </>
        ) : (
          <>
            <h1 className="display">{stage === 'oops' ? 'Hold it' : 'Hmm'}</h1>
            <p>{stage === 'oops' ? 'Let’s take that one back.' : `Checking ${trial?.san}.`}</p>
          </>
        )}
      </section>
    </Fit>
  )
}
