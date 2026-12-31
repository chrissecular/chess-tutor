import { Chess } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Board, type Arrow, type Tone } from '../components/board/Board'
import { NoGamesInRange } from '../components/AccountPanel'
import { RateBars, RatingChart } from '../components/charts'
import { Count, Notice, Pager, Punch } from '../components/ui'
import { lessonFor } from '../data/openings'
import { howLabel } from '../lib/chesscom'
import { CLASS_MARK, explain, LEAKS } from '../lib/explain'
import { buildInsights, clockVerdict, score, type Insights, type Leak, type MomentRef, type OpeningRow } from '../lib/insights'
import { isAllTime } from '../lib/range'
import { parseUci } from '../lib/tactics'
import type { Game } from '../lib/types'
import { href, type Route } from '../router'
import { FIRST_BATCH, useStore } from '../store'
import './report.css'

export default function Report(_: { route: Route }) {
  const { profile, games, range, analyses, loading, startScan, scanning } = useStore(
    useShallow((s) => ({
      profile: s.profile,
      games: s.games,
      range: s.range,
      analyses: s.analyses,
      loading: s.loading,
      startScan: s.startScan,
      scanning: s.scan.running,
    })),
  )
  const insights = useMemo(() => buildInsights(games, analyses), [games, analyses])

  if (!profile) return <SignInFirst />
  if (!games.length) {
    return (
      <div className="room">
        {loading === 'idle' && !isAllTime(range) ? (
          <NoGamesInRange />
        ) : loading === 'idle' ? (
          <Notice title="No games yet" action={<a className="btn" href={href.openings}>Learn an opening</a>}>
            {profile.username} has no standard games on chess.com that we can read. Play a few, then come back.
          </Notice>
        ) : (
          <Notice title="Fetching your games">This takes a few seconds the first time. After that they’re kept in this browser.</Notice>
        )}
      </div>
    )
  }

  const unchecked = games.length - insights.checked
  const top = insights.leaks[0]
  const pages = [
    { name: 'Your biggest leak', content: top ? <Verdict leak={top} insights={insights} games={games} /> : <Checking insights={insights} /> },
    { name: 'Your record', content: <Record insights={insights} /> },
    insights.leaks.length > 0 && {
      name: 'What costs you games',
      content: (
        <section className="block">
          <Punch as="h2">What costs you games</Punch>
          <p className="lede">
            Win chance you give up per game, from {insights.checked} checked {insights.checked === 1 ? 'game' : 'games'}. 100
            points is one whole game thrown away.
          </p>
          <Leaks leaks={insights.leaks} />
          {unchecked > 0 && !scanning && (
            <button type="button" className="btn small more" onClick={() => void startScan(FIRST_BATCH)}>
              Check {Math.min(FIRST_BATCH, unchecked)} more games
            </button>
          )}
        </section>
      ),
    },
    insights.phases.length > 0 && { name: 'Phase by phase', content: <Phases insights={insights} /> },
    insights.checked > 0 && insights.pace.some((b) => b.moves) && { name: 'You and the clock', content: <Clock insights={insights} /> },
    insights.openings.length > 0 && { name: 'Your openings', content: <Openings rows={insights.openings} /> },
    insights.ratings.some((r) => r.points.length >= 3) && { name: 'Your rating', content: <Rating insights={insights} /> },
  ].filter((p) => !!p)
  return (
    <div className="room report">
      <Pager pages={pages} />
    </div>
  )
}
export function SignInFirst() {
  return (
    <div className="room">
      <Notice title="Who’s playing?" action={<a className="btn" href={href.title}>Enter username</a>}>
        Add your chess.com username and this page fills up with your own games.
      </Notice>
    </div>
  )
}

function Checking({ insights }: { insights: Insights }) {
  const scan = useStore((s) => s.scan)
  const engineDown = useStore((s) => s.engineDown)
  return (
    <section className="verdict checking">
      <div>
        <Punch width={66}>Watching your games back</Punch>
        <p className="lede">
          {scan.running && engineDown
            ? 'Your games are loaded. They’ll be checked as soon as the chess engine is running.'
            : scan.running
            ? 'Stockfish is replaying your latest games on this computer. The first findings show up within a minute.'
            : `${insights.total.games.toLocaleString()} games loaded. Start a check to find out what costs you the most.`}
        </p>
        {!scan.running && (
          <button type="button" className="btn red" onClick={() => void useStore.getState().startScan(FIRST_BATCH)}>
            Check my games
          </button>
        )}
      </div>
    </section>
  )
}

function Verdict({ leak, insights, games }: { leak: Leak; insights: Insights; games: Game[] }) {
  const info = LEAKS[leak.id]
  const inGames = Math.round(leak.reach * insights.checked)
  return (
    <section className="verdict">
      <div className="verdict-words">
        <Punch key={leak.id} width={62}>
          {info.headline}
        </Punch>
        <p className="lede">
          {info.title} showed up in <strong>{inGames} of {insights.checked}</strong> checked games and cost about{' '}
          <strong>{leak.costPerGame.toFixed(0)} points</strong> of win chance each time you sat down.
        </p>
        <p className="fix slab">{info.fix}</p>
        <a className="btn red" href={href.rematch(leak.id)}>
          Replay {leak.count === 1 ? 'that moment' : `those ${leak.count} moments`}
        </a>
      </div>
      <Exhibit key={leak.id} moments={leak.moments.slice(0, 4)} games={games} />
    </section>
  )
}

/** A looping replay of your costliest moments: the position, your move, the punishment. */
function Exhibit({ moments, games }: { moments: MomentRef[]; games: Game[] }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => !document.hidden && setTick((t) => t + 1), 1400)
    return () => clearInterval(timer)
  }, [])

  const { gameId, move } = moments[Math.floor(tick / 4) % moments.length]
  const game = games.find((g) => g.id === gameId)
  const beat = tick % 4
  const frames = useMemo(() => {
    const chess = new Chess(move.fen)
    const out = [{ fen: chess.fen(), last: null as { from: string; to: string } | null }]
    for (const uci of [move.uci, move.replyUci]) {
      if (!uci) break
      const { from, to } = chess.move(parseUci(uci))
      out.push({ fen: chess.fen(), last: { from, to } })
    }
    return out
  }, [move])
  const frame = frames[Math.min(beat, frames.length - 1)]
  const reply = move.replyUci && parseUci(move.replyUci)
  const arrows: Arrow[] = beat === 1 && reply ? [{ ...reply, kind: 'danger' }] : []
  const tone: Tone = beat === 1 ? (move.cls === 'blunder' ? 'blunder' : 'mistake') : 'plain'
  const story = explain(move)
  const rival = game && (game.me === 'w' ? game.black : game.white).name

  return (
    <a className="exhibit" href={href.game(gameId, move.ply + 1)}>
      <Board
        fen={frame.fen}
        orientation={move.color}
        lastMove={frame.last}
        tone={tone}
        stamp={beat === 1 ? CLASS_MARK[move.cls] : undefined}
        arrows={arrows}
        silent
        label={`${story?.title ?? 'Mistake'}: ${move.san} against ${rival}`}
      />
      <p>
        <strong>{story?.title}</strong>
        <span>
          Move {Math.floor(move.ply / 2) + 1} vs {rival}. Win chance {move.before.toFixed(0)}% to {move.after.toFixed(0)}%.
        </span>
      </p>
    </a>
  )
}

function Record({ insights: { total, byColor, losses, accuracy } }: { insights: Insights }) {
  const main = losses[0]
  return (
    <section className="record slab" aria-label="Your record">
      <Stat label="Games">{<Count to={total.games} />}</Stat>
      <Stat label="Score">{<Count to={score(total)} suffix="%" />}</Stat>
      <Stat label="As White">{<Count to={score(byColor.w)} suffix="%" />}</Stat>
      <Stat label="As Black">{<Count to={score(byColor.b)} suffix="%" />}</Stat>
      {accuracy !== null && <Stat label="Accuracy">{<Count to={accuracy} suffix="%" />}</Stat>}
      {main && total.loss > 0 && (
        <Stat label={`of losses by ${howLabel(main.how)}`}>{<Count to={(main.count / total.loss) * 100} suffix="%" />}</Stat>
      )}
    </section>
  )
}
const Stat = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <strong className="display">{children}</strong>
    <span>{label}</span>
  </div>
)

function Leaks({ leaks }: { leaks: Leak[] }) {
  const max = leaks[0].costPerGame
  return (
    <ol className="leaks">
      {leaks.map((leak, i) => (
        <li key={leak.id} data-top={i === 0 || undefined}>
          <a href={href.rematch(leak.id)}>
            <span className="leak-name">
              <strong>{LEAKS[leak.id].title}</strong>
              <small>{LEAKS[leak.id].what}</small>
            </span>
            <span className="leak-bar" aria-hidden>
              <i style={{ width: `${(leak.costPerGame / max) * 100}%` }} />
            </span>
            <b>{leak.costPerGame.toFixed(1)}</b>
            <em>
              {leak.count} {leak.count === 1 ? 'moment' : 'moments'}
            </em>
          </a>
        </li>
      ))}
    </ol>
  )
}

const PHASE = { opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame' }
function Phases({ insights: { phases } }: { insights: Insights }) {
  const worst = phases.toSorted((a, b) => a.accuracy - b.accuracy)[0]
  return (
    <section className="block">
      <Punch as="h2">{phases.length > 1 ? `Weakest in the ${worst.phase}` : 'Phase by phase'}</Punch>
      <div className="phases">
        {phases.map((p) => (
          <div key={p.phase} className="phase slab" data-worst={(p === worst && phases.length > 1) || undefined}>
            <span>{PHASE[p.phase]}</span>
            <strong className="display">
              <Count to={p.accuracy} suffix="%" />
            </strong>
            <small>accuracy over {p.moves.toLocaleString()} moves</small>
          </div>
        ))}
      </div>
    </section>
  )
}

function Clock({ insights }: { insights: Insights }) {
  const verdict = clockVerdict(insights)
  return (
    <section className="block">
      <Punch as="h2">You and the clock</Punch>
      <p className="lede">{verdict ?? 'How often your moves are mistakes or blunders, by how long you took and how much time was left.'}</p>
      <div className="clocks">
        <RateBars title="Mistakes by time spent on the move" buckets={insights.pace} />
        <RateBars title="Mistakes by time left on the clock" buckets={insights.pressure} />
      </div>
    </section>
  )
}

function Openings({ rows }: { rows: OpeningRow[] }) {
  // Phones show one colour at a time.
  const [side, setSide] = useState<'w' | 'b'>(rows[0].color)
  return (
    <section className="block">
      <Punch as="h2">Your openings</Punch>
      <div className="segments phone-only" role="group" aria-label="Your colour">
        {(['w', 'b'] as const).map((c) => (
          <button key={c} type="button" aria-pressed={c === side} onClick={() => setSide(c)}>
            {c === 'w' ? 'With White' : 'With Black'}
          </button>
        ))}
      </div>
      <div className="opening-tables" data-side={side}>
        <OpeningTable title="With White" rows={rows.filter((r) => r.color === 'w')} />
        <OpeningTable title="With Black" rows={rows.filter((r) => r.color === 'b')} />
      </div>
    </section>
  )
}

function OpeningTable({ title, rows }: { title: string; rows: OpeningRow[] }) {
  const [all, setAll] = useState(false)
  if (!rows.length) return null
  return (
    <div data-side={rows[0].color}>
      <table className="openings-table">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Opening</th>
            <th scope="col">Games</th>
            <th scope="col">Score</th>
            <th scope="col">
              <span className="sr">Lesson</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, all ? undefined : 6).map((r) => {
            const lesson = lessonFor(r.name, r.color)
            return (
              <tr key={r.name}>
                <th scope="row">
                  {r.name}
                  <span className="wdl" aria-label={`${r.win} won, ${r.draw} drawn, ${r.loss} lost`} title={`${r.win} won, ${r.draw} drawn, ${r.loss} lost`} role="img">
                    {r.win > 0 && <i data-r="win" style={{ flexGrow: r.win }} />}
                    {r.draw > 0 && <i data-r="draw" style={{ flexGrow: r.draw }} />}
                    {r.loss > 0 && <i data-r="loss" style={{ flexGrow: r.loss }} />}
                  </span>
                </th>
                <td>{r.games}</td>
                <td>{score(r).toFixed(0)}%</td>
                <td>{lesson && <a href={href.opening(lesson.id)}>Learn it</a>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {rows.length > 6 && (
        <button type="button" className="textlink" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  )
}

const CLASS_NAME = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Daily' }
function Rating({ insights: { ratings } }: { insights: Insights }) {
  const usable = ratings.filter((r) => r.points.length >= 3)
  const [pick, setPick] = useState(usable[0]?.timeClass)
  const current = usable.find((r) => r.timeClass === pick) ?? usable[0]
  if (!current) return null
  const change = current.points.at(-1)!.rating - current.points[0].rating
  return (
    <section className="block">
      <Punch as="h2">{change >= 0 ? `Up ${change} points` : `Down ${-change} points`}</Punch>
      {usable.length > 1 && (
        <div className="segments" role="group" aria-label="Time control">
          {usable.map((r) => (
            <button key={r.timeClass} type="button" aria-pressed={r === current} onClick={() => setPick(r.timeClass)}>
              {CLASS_NAME[r.timeClass]}
            </button>
          ))}
        </div>
      )}
      <RatingChart key={current.timeClass} points={current.points} />
    </section>
  )
}
