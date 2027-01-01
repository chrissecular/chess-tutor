import { useMemo, useRef, type CSSProperties } from 'react'
import { howLabel } from '../lib/chesscom'
import { GRADE, GRADES, gradesOf, tally, type Grade } from '../lib/grade'
import { timeControlLabel } from '../lib/pgn'
import type { Analysis, Color, Game } from '../lib/types'
import { lastHold } from '../lib/won'
import { href } from '../router'
import { Count, Punch } from './ui'
import { WinGraph } from './WinGraph'
import './tape.css'

export const RESULT = { win: 'You won', loss: 'You lost', draw: 'You drew' }

/** These three wait for the engine to look at each best move's nearest rival. */
const PENDING: Grade[] = ['brilliant', 'great', 'best']

/**
 * The tale of the tape: you on the left and them on the right, as in the health bars,
 * with every kind of move counted in between. Tap a number to see those moves on the board.
 */
export function Tape({ game, analysis, mistakes, onSeek, onWatch, onFix }: {
  game: Game
  analysis: Analysis
  mistakes: number
  onSeek: (ply: number) => void
  onWatch: () => void
  onFix?: () => void
}) {
  const me = game.me
  const them: Color = me === 'w' ? 'b' : 'w'
  const you = me === 'w' ? game.white : game.black
  const rival = me === 'w' ? game.black : game.white
  const counts = useMemo(() => ({ w: tally(analysis, 'w'), b: tally(analysis, 'b') }), [analysis])
  const rows = GRADES.filter((g) => g !== 'forced' || counts.w.forced || counts.b.forced)
  const most = Math.max(...rows.flatMap((g) => [counts.w[g], counts.b[g]]), 1)
  const waiting = (g: Grade) => !analysis.others && PENDING.includes(g)
  const hold = game.outcome === 'win' ? null : lastHold(game, analysis)

  // Tapping the same number again goes on to the next of those moves.
  const shown = useRef<Record<string, number>>({})
  const visit = (color: Color, grade: Grade) => {
    const grades = gradesOf(analysis)
    const plies = analysis.moves.filter((m) => m.color === color && grades[m.ply] === grade).map((m) => m.ply + 1)
    const at = shown.current[color + grade] ?? 0
    onSeek((shown.current[color + grade] = plies.find((p) => p > at) ?? plies[0]))
  }

  const cell = (color: Color, g: Grade) => {
    const n = counts[color][g]
    const whose = color === me ? 'your' : `${rival.name}’s`
    return (
      <td data-side={color === me ? 'you' : 'them'} style={{ '--n': n / most } as CSSProperties}>
        {waiting(g) ? (
          <span className="waiting" role="img" aria-label="Still checking" />
        ) : n ? (
          <button type="button" onClick={() => visit(color, g)} aria-label={`${n}. Show ${whose} ${GRADE[g].label.toLowerCase()} moves`}>
            <i />
            <b>{n}</b>
          </button>
        ) : (
          <span>0</span>
        )}
      </td>
    )
  }

  return (
    <section className="tape" aria-label="Game stats">
      <header>
        <Punch width={64}>{`${RESULT[game.outcome]} by ${howLabel(game.how)}`}</Punch>
        <p>
          {game.opening ?? analysis.bookName ?? 'Unnamed opening'}, {timeControlLabel(game.timeControl)}
        </p>
        {hold && (
          <a className="textlink" href={href.finish(game.id)}>
            You had this won. Finish it from move {Math.floor(hold.ply / 2) + 1}
          </a>
        )}
      </header>

      <WinGraph analysis={analysis} me={me} ply={0} onSeek={onSeek} />

      <table>
        <thead>
          <tr>
            {[
              { side: 'you', c: me, name: you.name },
              { side: 'them', c: them, name: rival.name },
            ].map(({ side, c, name }) => (
              <th key={side} scope="col" data-side={side}>
                <strong className="display">
                  <Count to={analysis.accuracy[c]} digits={1} />
                </strong>
                <span className="sr">accuracy for </span>
                <small>{name}</small>
              </th>
            )).toSpliced(1, 0, <td key="label">Accuracy</td>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((g) => (
            <tr key={g} data-grade={g} data-none={(!waiting(g) && !counts.w[g] && !counts.b[g]) || undefined}>
              {cell(me, g)}
              <th scope="row">
                {GRADE[g].label}
                {GRADE[g].mark && g !== 'miss' && <b aria-hidden>{GRADE[g].mark}</b>}
              </th>
              {cell(them, g)}
            </tr>
          ))}
        </tbody>
      </table>

      <details>
        <summary>What these mean</summary>
        <p>Points are win chance. Chess Tutor counts with its own rules, so chess.com’s numbers for the same game can differ.</p>
        <dl>
          {GRADES.map((g) => (
            <div key={g} data-grade={g}>
              <dt>{GRADE[g].label}</dt>
              <dd>{GRADE[g].means}</dd>
            </div>
          ))}
        </dl>
      </details>

      <div className="tape-actions">
        <button type="button" className="btn yellow" onClick={onWatch}>
          Watch it back
        </button>
        {onFix && (
          <button type="button" className="btn red" onClick={onFix}>
            See {mistakes === 1 ? 'the mistake' : `${mistakes} mistakes`}
          </button>
        )}
      </div>
    </section>
  )
}
