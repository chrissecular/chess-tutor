import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { NoGamesInRange } from '../components/AccountPanel'
import { Board, type Arrow, type BoardHandle, type BoardMove, type Tone } from '../components/board/Board'
import { Choice, Fit, Notice, Slam, useSlam } from '../components/ui'
import { Chess } from 'chess.js'
import { LEAKS, PIECE_NAME } from '../lib/explain'
import { judge, lesson } from '../lib/judge'
import { isAllTime } from '../lib/range'
import { sound } from '../lib/sound'
import { findSpots, type Spot } from '../lib/spots'
import { parseUci } from '../lib/tactics'
import type { LeakId } from '../lib/types'
import { go, href, type Route } from '../router'
import { FIRST_BATCH, liveEngine, useStore } from '../store'
import { current, useToday } from '../today'
import { isDue, useTraining } from '../training'
import { SignInFirst } from './Report'
import './rematch.css'

/** Dealt a few at a time, so there's an end in sight. */
const DECK = 10

export default function Rematch({ route }: { route: Route }) {
  const { profile, games, range, loading, analyses, scanning } = useStore(
    useShallow((s) => ({
      profile: s.profile,
      games: s.games,
      range: s.range,
      loading: s.loading,
      analyses: s.analyses,
      scanning: s.scan.running,
    })),
  )
  const rematches = useTraining((s) => s.rematches)
  const leak = route.id && route.id in LEAKS ? (route.id as LeakId) : null
  const spots = useMemo(() => findSpots(games, analyses), [games, analyses])

  const leaks = useMemo(() => {
    const counts = new Map<LeakId, number>()
    for (const s of spots) {
      const id = s.move.motif?.leak
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1)
    }
    return [...counts].toSorted((a, b) => b[1] - a[1])
  }, [spots])

  const [deal, setDeal] = useState(0)
  const today = useToday((s) => current(s.now, profile?.username.toLowerCase()))
  const hand = route.today ? today?.spots : undefined
  const queue = hand
    ? // Coming back halfway, the ones you've solved are behind you.
      hand.flatMap((key) => spots.find((s) => s.key === key && isDue(rematches[key])) ?? [])
    : spots
    .filter((s) => (!leak || s.move.motif?.leak === leak) && isDue(rematches[s.key]))
    .toSorted((a, b) => b.move.drop - a.move.drop)

  if (!profile) return <SignInFirst />
  if (!games.length && loading === 'idle' && !isAllTime(range)) {
    return (
      <div className="room">
        <NoGamesInRange />
      </div>
    )
  }
  if (hand) {
    return (
      <div className="room rematch">
        <h1 className="sr">Today’s rematches</h1>
        <p className="choice round-name display">Round 2</p>
        {/* An empty hand counts as finished, so be sure it isn't still on its way. */}
        {(queue.length > 0 || (loading === 'idle' && !scanning)) && <Deck key={today!.day} queue={queue} today />}
      </div>
    )
  }
  if (!spots.length) {
    return (
      <div className="room">
        <Notice
          title={scanning ? 'Finding your mistakes' : 'Nothing to replay yet'}
          action={
            !scanning && games.length ? (
              <button type="button" className="btn yellow" onClick={() => void useStore.getState().startScan(FIRST_BATCH)}>
                Check my games
              </button>
            ) : undefined
          }
        >
          This room deals you the exact positions you got wrong, one at a time, until you get them right. They show up as your games are
          checked.
        </Notice>
      </div>
    )
  }

  return (
    <div className="room rematch">
      <h1 className="sr">Rematch</h1>
      <Choice
        label="Kind of mistake"
        value={leak ?? 'all'}
        options={[{ value: 'all', label: 'Everything' }, ...leaks.map(([id, n]) => ({ value: id, label: `${LEAKS[id].title} (${n})` }))]}
        onChange={(id) => go(href.rematch(id === 'all' ? undefined : id))}
      />
      <Deck key={`${leak ?? 'all'}${deal}${range.from}${range.to}`} queue={queue} onDeal={() => setDeal(deal + 1)} />
    </div>
  )
}

type Stage = 'ask' | 'checking' | 'wrong' | 'shown' | 'right'

function Deck({ queue: dealt, onDeal, today = false }: { queue: Spot[]; onDeal?: () => void; today?: boolean }) {
  // Dealt once: games being checked in the background mustn't swap the position in front of you.
  const [queue] = useState(today ? dealt : dealt.slice(0, DECK))
  const [left] = useState(dealt.length - queue.length)
  const { answer, bestStreak } = useTraining()
  const [index, setIndex] = useState(0)
  const [stage, setStage] = useState<Stage>('ask')
  const [streak, setStreak] = useState(0)
  const [solved, setSolved] = useState(0)
  const [trial, setTrial] = useState<{ fen: string; last: { from: string; to: string }; san: string; reply?: string; note?: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [tip, setTip] = useState(false)
  const [hint, setHint] = useState(false)
  const board = useRef<BoardHandle>(null)
  const { message, hit } = useSlam()
  const spot = queue[index]

  const next = useCallback(() => {
    setIndex((i) => i + 1)
    setStage('ask')
    setTrial(null)
    setFailed(false)
    setTip(false)
    setHint(false)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (stage === 'right' || stage === 'shown') && !(e.target as HTMLElement).closest('button, a')) next()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [stage, next])

  const over = !spot
  useEffect(() => {
    if (today && over) useToday.getState().finish('rematches')
  }, [today, over])

  if (over && today) {
    return (
      <Notice title={queue.length ? `${solved} of ${queue.length}` : 'All square'} action={<a className="btn yellow" href={href.today}>Back to today</a>}>
        {solved === queue.length
          ? 'Every one right first time. They come back later, to make sure they stuck.'
          : `That’s how many you got right first time. The ones you missed come back over the next few days.`}
      </Notice>
    )
  }
  if (!spot) {
    return (
      <Notice
        title="All square"
        action={
          left || solved < queue.length ? (
            <button type="button" className="btn yellow" onClick={onDeal}>
              {left ? 'Deal me more' : 'Go again on the misses'}
            </button>
          ) : (
            <a className="btn yellow" href={href.games}>
              Review a game
            </a>
          )
        }
      >
        {queue.length
          ? `You got ${solved} of ${queue.length} right first time. The ones you solved come back in a few days, and the ones you missed are ready now.${left ? ` Another ${left} are waiting.` : ''}`
          : 'You’ve beaten everything in this deck for now. Solved positions come back after a few days, to make sure they stuck.'}
      </Notice>
    )
  }

  const { move, game, previous } = spot
  const story = lesson(move, trial?.san, stage === 'right')
  const rival = (game.me === 'w' ? game.black : game.white).name
  const settled = stage === 'right' || stage === 'shown'

  const win = (san: string) => {
    const run = failed ? 0 : streak + 1
    if (!failed) {
      answer(spot.key, true, run)
      setSolved((n) => n + 1)
    }
    setStreak(run)
    setStage('right')
    hit({ text: run >= 2 ? `${run} in a row` : failed ? 'Got there' : 'Fixed it', sub: san, tone: 'good' }, 900)
    sound.right(Math.max(1, run))
    board.current?.burst(trialSquare(move.bestUci!), ['#00b871', '#ffc800', '#fff8e6'], 1.5 + Math.min(3, run / 2))
  }
  const lose = (note: string, reply?: string) => {
    if (!failed) answer(spot.key, false, 0)
    setFailed(true)
    setStreak(0)
    setStage('wrong')
    setTrial((t) => t && { ...t, note, reply })
    sound.wrong()
    board.current?.shake(0.8)
  }

  const tryMove = async (m: BoardMove) => {
    const chess = new Chess(move.fen)
    const played = chess.move(m)
    setTrial({ fen: chess.fen(), last: m, san: played.san })
    setStage('checking')
    const verdict = await judge(move, m, liveEngine())
    if (verdict.right) win(played.san)
    else lose(verdict.note!, verdict.reply)
  }

  const showHint = () => {
    if (!failed) answer(spot.key, false, 0)
    setFailed(true)
    setStreak(0)
    setHint(true)
  }
  const reveal = () => {
    if (!failed) answer(spot.key, false, 0)
    setFailed(true)
    setStreak(0)
    const chess = new Chess(move.fen)
    const m = chess.move(parseUci(move.bestUci!))
    setTrial({ fen: chess.fen(), last: { from: m.from, to: m.to }, san: m.san })
    setStage('shown')
  }

  const tone: Tone = stage === 'right' || stage === 'shown' ? 'good' : stage === 'wrong' ? 'blunder' : 'plain'
  const from = move.bestUci!.slice(0, 2)
  const piece = PIECE_NAME[new Chess(move.fen).get(from as 'a1')!.type]
  const arrows: Arrow[] = stage === 'wrong' && trial?.reply ? [{ ...parseUci(trial.reply), kind: 'danger' }] : []

  return (
    <div className="rematch-grid">
      <div className="stage-board">
        <Board
          key={spot.key}
          ref={board}
          fen={trial?.fen ?? move.fen}
          orientation={game.me}
          lastMove={trial?.last ?? (previous ? parseUci(previous.uci) : null)}
          tone={tone}
          arrows={arrows}
          play={stage === 'ask' ? game.me : null}
          onMove={(m) => void tryMove(m)}
          label={`Your position against ${rival}. You are ${game.me === 'w' ? 'White' : 'Black'}, and it's your move.`}
        />
        <Slam message={message} />
      </div>

      <div className="rematch-side">
        <div className="streak">
          <strong className="display" key={streak}>
            {streak}
          </strong>
          <span>
            in a row
            <small>Best {Math.max(bestStreak, streak)}</small>
          </span>
          <em>
            {index + 1} of {queue.length}
          </em>
        </div>

        <Fit className="note">
          <section aria-live="polite" data-tip={tip || undefined}>
          {settled ? (
            <>
              <h2 className="display san">{trial?.san}</h2>
              <p className="say">{story.body}</p>
              <p className="tip-line habit">{story.habit}</p>
              <div className="note-actions">
                <button type="button" className="btn yellow" onClick={next} autoFocus>
                  {index + 1 < queue.length ? 'Next' : 'Finish'}
                </button>
                <a className="btn ghost" href={href.game(game.id, move.ply + 1)}>
                  See the game
                </a>
                <button type="button" className="btn ghost tip-toggle" aria-pressed={tip} onClick={() => setTip(!tip)}>
                  {tip ? 'Back' : 'Tip'}
                </button>
              </div>
            </>
          ) : stage === 'wrong' ? (
            <>
              <h2 className="display">Not that</h2>
              <p>{trial?.note}</p>
              <div className="note-actions">
                <button type="button" className="btn yellow" onClick={() => (setTrial(null), setStage('ask'))}>
                  Try again
                </button>
                <button type="button" className="btn ghost" onClick={reveal}>
                  Show me
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="display">{stage === 'checking' ? 'Hmm' : 'Do it better'}</h2>
              <p>
                {stage === 'checking'
                  ? 'Checking that one.'
                  : hint
                    ? `Look at your ${piece} on ${from}.`
                    : `You’re ${game.me === 'w' ? 'White' : 'Black'} against ${rival}. Here you played ${move.san} and your win chance fell from ${move.before.toFixed(0)}% to ${move.after.toFixed(0)}%. Find something better.`}
              </p>
              {stage === 'ask' && (
                <div className="note-actions">
                  {!hint && (
                    <button type="button" className="btn yellow" onClick={showHint}>
                      Hint
                    </button>
                  )}
                  <button type="button" className="btn ghost" onClick={reveal}>
                    Show me
                  </button>
                </div>
              )}
            </>
          )}
          </section>
        </Fit>
      </div>
    </div>
  )
}

const trialSquare = (uci: string) => uci.slice(2, 4)
