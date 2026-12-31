import { Chess } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Board, type Arrow, type BoardHandle, type BoardMove } from '../components/board/Board'
import { Fit, Notice, Pick, Punch, Slam, useSlam } from '../components/ui'
import { openingById, type Opening, type OpeningLine } from '../data/openings'
import { sound } from '../lib/sound'
import { href, replace, type Route } from '../router'
import { useToday } from '../today'
import { useTraining } from '../training'
import { Spar } from './Spar'
import './lesson.css'

type Mode = 'learn' | 'drill' | 'spar'

export default function Lesson({ route }: { route: Route }) {
  const opening = route.id ? openingById(route.id) : undefined
  if (!opening) {
    return (
      <div className="room">
        <Notice title="No such opening" action={<a className="btn yellow" href={href.openings}>All openings</a>}>
          That link doesn’t match any of the lessons.
        </Notice>
      </div>
    )
  }
  return <Trainer key={opening.id} opening={opening} startLine={route.sub} today={route.today} />
}

function Trainer({ opening, startLine, today = false }: { opening: Opening; startLine?: string; today?: boolean }) {
  const [lineId, setLineId] = useState(startLine ?? opening.lines[0].id)
  // One of today's rounds, and you've seen it before: straight from memory.
  const [mode, setMode] = useState<Mode>(() => {
    const { learned, drills } = useTraining.getState()
    const key = `${opening.id}/${startLine}`
    return today && (learned[key] || drills[key]) ? 'drill' : 'learn'
  })
  const [round, setRound] = useState(0)
  const { learned, drills } = useTraining()
  const line = opening.lines.find((l) => l.id === lineId) ?? opening.lines[0]

  const choose = (id: string) => {
    setLineId(id)
    setMode('learn')
    setRound((r) => r + 1)
    replace(href.opening(opening.id, id))
  }
  const start = (next: Mode) => {
    setMode(next)
    setRound((r) => r + 1)
  }
  const index = opening.lines.indexOf(line)
  const nextLine = opening.lines[index + 1]

  return (
    <div className="room lesson">
      <header className="lesson-head">
        <Punch width={66}>{opening.name}</Punch>
        <div className="line-tabs" role="group" aria-label="Lines">
          {opening.lines.map((l) => {
            const key = `${opening.id}/${l.id}`
            return (
              <button key={l.id} type="button" aria-pressed={l === line} onClick={() => choose(l.id)}>
                <strong>{l.name}</strong>
                <span>{drills[key] ? 'Mastered' : learned[key] ? 'Learned' : 'New'}</span>
              </button>
            )
          })}
        </div>
        <Pick
          label="Line"
          value={line.id}
          options={opening.lines.map((l) => {
            const key = `${opening.id}/${l.id}`
            return { value: l.id, label: l.name + (drills[key] ? ' ★' : learned[key] ? ' ✓' : '') }
          })}
          onChange={choose}
        />
      </header>
      {mode === 'spar' ? (
        <Spar key={`spar${round}`} opening={opening} line={line} onQuit={() => start('drill')} />
      ) : (
        <Drill
          key={line.id + mode + round}
          opening={opening}
          line={line}
          mode={mode}
          onMode={start}
          today={today && line.id === startLine}
          onNext={nextLine ? () => choose(nextLine.id) : undefined}
        />
      )}
    </div>
  )
}

function Drill({
  opening,
  line,
  mode,
  today,
  onMode,
  onNext,
}: {
  opening: Opening
  line: OpeningLine
  mode: 'learn' | 'drill'
  today: boolean
  onMode: (m: Mode) => void
  onNext?: () => void
}) {
  const { finishLesson, finishDrill, playThrough } = useTraining()
  const [at, setAt] = useState(0)
  const [misses, setMisses] = useState(0)
  const [stuck, setStuck] = useState(0)
  const [nudge, setNudge] = useState<string | null>(null)
  const [tip, setTip] = useState(false)
  const board = useRef<BoardHandle>(null)
  const { message, hit } = useSlam()
  const you = opening.side
  const done = at >= line.moves.length

  const shots = useMemo(() => {
    const chess = new Chess()
    return [
      { fen: chess.fen(), move: null as { from: string; to: string } | null },
      ...line.moves.map(({ san }) => {
        const m = chess.move(san)
        return { fen: chess.fen(), move: { from: m.from as string, to: m.to as string } }
      }),
    ]
  }, [line])

  const yourTurn = !done && (at % 2 === 0) === (you === 'w')
  const next = line.moves[at]
  const prev = line.moves[at - 1]
  const nextMove = shots[at + 1]?.move

  // The other side answers by itself, a beat later.
  useEffect(() => {
    if (done || yourTurn) return
    const timer = setTimeout(() => setAt((i) => i + 1), at === 0 ? 900 : mode === 'learn' ? 750 : 480)
    return () => clearTimeout(timer)
  }, [at, done, yourTurn, mode])

  const advance = useCallback(() => {
    setStuck(0)
    setNudge(null)
    setAt((i) => i + 1)
  }, [])

  useEffect(() => {
    if (!done) return
    const key = `${opening.id}/${line.id}`
    if (mode === 'learn') finishLesson(key)
    else if (misses === 0) finishDrill(key)
    playThrough(key)
    if (today) useToday.getState().finish('line')
    const timer = setTimeout(() => {
      if (mode === 'learn') hit({ text: 'Line complete', tone: 'yellow' }, 1100)
      else if (misses === 0) hit({ text: 'Perfect', sub: 'No mistakes', tone: 'good' }, 1300)
      else hit({ text: 'Finished', sub: `${misses} ${misses === 1 ? 'miss' : 'misses'}`, tone: 'mistake' }, 1100)
      if (mode === 'learn' || misses === 0) {
        sound.win()
        board.current?.burst('d4', ['#ffc800', '#fff8e6', '#f2311f', '#17120f'], 4)
      }
    }, 350)
    return () => clearTimeout(timer)
    // Runs once, when the last move lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  const tryMove = (m: BoardMove) => {
    if (!nextMove || !next) return
    if (m.from === nextMove.from && m.to === nextMove.to) {
      sound.right(Math.ceil((at + 1) / 2))
      return advance()
    }
    const san = new Chess(shots[at].fen).move(m).san
    sound.wrong()
    board.current?.shake(0.6)
    setStuck((s) => s + 1)
    if (mode === 'drill') setMisses((n) => n + 1)
    setNudge(
      mode === 'learn'
        ? `${san} is a real move, but this line plays ${next.san}. Follow the arrow.`
        : stuck
          ? `The move is ${next.san}. ${next.note}`
          : `Not ${san}. Have another go.`,
    )
  }

  const showArrow = yourTurn && nextMove && (mode === 'learn' || stuck >= 2)
  const arrows: Arrow[] = showArrow ? [{ ...nextMove, kind: 'hint' }] : []
  const rival = you === 'w' ? 'Black' : 'White'
  const last = shots[at].move

  return (
    <div className="lesson-grid">
      <div className="stage-board">
        <Board
          ref={board}
          fen={shots[at].fen}
          orientation={you}
          lastMove={last}
          arrows={arrows}
          play={yourTurn ? you : null}
          onMove={tryMove}
          label={`${opening.name}, ${line.name}. ${yourTurn ? 'Your move.' : `${rival} to move.`}`}
        />
        <Slam message={message} />
      </div>

      <div className="lesson-side">
        <div className="segments" role="group" aria-label="Mode">
          <button type="button" aria-pressed={mode === 'learn'} onClick={() => onMode('learn')}>
            Learn it
          </button>
          <button type="button" aria-pressed={mode === 'drill'} onClick={() => onMode('drill')}>
            From memory
          </button>
        </div>

        <Fit className="note">
          <section aria-live="polite" data-tip={tip || undefined}>
          {done ? (
            <>
              <h2 className="display">What you’ve got</h2>
              <p className="say">{line.outcome}</p>
              {mode === 'learn' && (
                <ul className="habit">
                  {opening.plans.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
              <div className="note-actions">
                {mode === 'learn' || misses > 0 ? (
                  <button type="button" className="btn yellow" onClick={() => onMode('drill')}>
                    {mode === 'learn' ? 'Now from memory' : 'Try again'}
                  </button>
                ) : (
                  onNext && (
                    <button type="button" className="btn yellow" onClick={onNext}>
                      Next line
                    </button>
                  )
                )}
                {today ? (
                  <a className="btn ghost" href={href.today}>
                    Back to today
                  </a>
                ) : (
                  <button type="button" className="btn ghost" onClick={() => onMode('spar')}>
                    Play it out
                  </button>
                )}
                {mode === 'learn' && (
                  <button type="button" className="btn ghost tip-toggle" aria-pressed={tip} onClick={() => setTip(!tip)}>
                    {tip ? 'Back' : 'Plan'}
                  </button>
                )}
              </div>
            </>
          ) : yourTurn ? (
            <>
              {prev && mode === 'learn' && (
                <p className="theirs">
                  <strong>{prev.san}</strong> {prev.note}
                </p>
              )}
              {mode === 'learn' ? (
                <>
                  <h2 className="display san" key={at}>
                    {next.san}
                  </h2>
                  <p>{next.note}</p>
                  <button type="button" className="btn small ghost" onClick={advance}>
                    Play it for me
                  </button>
                </>
              ) : (
                <>
                  <h2 className="display">Your move</h2>
                  <p>{prev ? `${rival} played ${prev.san}.` : line.when + '.'} What comes next?</p>
                  <button type="button" className="btn small ghost" onClick={() => (setStuck(2), setMisses((n) => n + 1), setNudge(`The move is ${next.san}. ${next.note}`))}>
                    Give me a hint
                  </button>
                </>
              )}
              {nudge && <p className="nudge">{nudge}</p>}
            </>
          ) : (
            <>
              <h2 className={`display quiet ${prev ? 'san' : ''}`}>{prev ? prev.san : line.name}</h2>
              <p>{prev ? prev.note : `${line.when}.`}</p>
            </>
          )}
          </section>
        </Fit>

        <Combo line={line} at={at} side={you} hidden={mode === 'drill'} />
      </div>
    </div>
  )
}

/** The line as a combo to input: each move lights up as it lands. */
function Combo({ line, at, side, hidden }: { line: OpeningLine; at: number; side: 'w' | 'b'; hidden: boolean }) {
  const list = useRef<HTMLOListElement>(null)
  // On phones it's a single row, so it follows the move you're on.
  useEffect(() => {
    const el = list.current!
    const now = el.children[Math.min(at, line.moves.length - 1)] as HTMLElement
    el.scrollTo({ left: now.offsetLeft - el.clientWidth / 2 + now.offsetWidth / 2, behavior: 'smooth' })
  }, [at, line])
  return (
    <ol className="combo" ref={list} aria-label="Moves in this line">
      {line.moves.map((m, i) => {
        const yours = (i % 2 === 0) === (side === 'w')
        const landed = i < at
        return (
          <li key={i} data-landed={landed || undefined} data-now={i === at || undefined} data-yours={yours || undefined}>
            {landed || !hidden ? m.san : '?'}
          </li>
        )
      })}
    </ol>
  )
}
