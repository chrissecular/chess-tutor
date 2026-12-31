import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { NoGamesInRange } from '../components/AccountPanel'
import { Punch } from '../components/ui'
import { howLabel } from '../lib/chesscom'
import { timeControlLabel } from '../lib/pgn'
import { isAllTime } from '../lib/range'
import type { Analysis, Game, Outcome } from '../lib/types'
import { letSlip } from '../lib/won'
import { href, type Route } from '../router'
import { FIRST_BATCH, useStore } from '../store'
import { useTraining } from '../training'
import { SignInFirst } from './Report'
import './report.css'
import './games.css'

const PAGE = 30
const FILTERS: { id: 'all' | Outcome; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'loss', label: 'Losses' },
  { id: 'win', label: 'Wins' },
  { id: 'draw', label: 'Draws' },
]

export default function Games(_: { route: Route }) {
  const { profile, games, range, loading, analyses, startScan, scanning } = useStore(
    useShallow((s) => ({
      profile: s.profile,
      games: s.games,
      range: s.range,
      loading: s.loading,
      analyses: s.analyses,
      startScan: s.startScan,
      scanning: s.scan.running,
    })),
  )
  const [filter, setFilter] = useState<'all' | Outcome>('all')
  const [shown, setShown] = useState(PAGE)
  const list = useMemo(() => (filter === 'all' ? games : games.filter((g) => g.outcome === filter)), [games, filter])
  const finished = useTraining((s) => s.finished)
  const slipped = useMemo(() => letSlip(games, analyses).slipped, [games, analyses])
  if (!profile) return <SignInFirst />
  if (!games.length && loading === 'idle' && !isAllTime(range)) {
    return (
      <div className="room">
        <NoGamesInRange />
      </div>
    )
  }
  const unchecked = games.filter((g) => !analyses.has(g.id)).length
  const left = slipped.filter((s) => !finished[s.game.id]).length

  return (
    <div className="room games">
      <header>
        <Punch width={66}>Pick a fight</Punch>
        <p className="lede">Open any game to watch it back move by move. Unchecked games are analysed when you open them.</p>
      </header>
      <div className="games-tools">
        <div className="segments" role="group" aria-label="Show">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={f.id === filter}
              onClick={() => {
                setFilter(f.id)
                setShown(PAGE)
              }}
            >
              {f.label}
            </button>
          ))}
        </div>
        {unchecked > 0 && !scanning && (
          <button type="button" className="btn small" onClick={() => void startScan(FIRST_BATCH)}>
            Check {Math.min(FIRST_BATCH, unchecked)} more
          </button>
        )}
      </div>
      {list.length ? (
        <ul className="game-list">
          {/* None of these are among your wins. */}
          {slipped.length > 0 && filter !== 'win' && (
            <li>
              <a className="slipped" href={href.won}>
                <strong>{left ? `You had ${left} of these won` : 'You’ve won them all back'}</strong>
                <span>{left ? `Finish ${left === 1 ? 'it' : 'them'} against Stockfish` : 'See the games that slipped'}</span>
              </a>
            </li>
          )}
          {list.slice(0, shown).map((g) => (
            <GameRow key={g.id} game={g} analysis={analyses.get(g.id)} />
          ))}
          {list.length > shown && (
            <li>
              <button type="button" className="btn small" onClick={() => setShown(shown + PAGE * 2)}>
                Show more
              </button>
            </li>
          )}
        </ul>
      ) : (
        <p className="lede">Nothing here yet.</p>
      )}
    </div>
  )
}

const RESULT = { win: 'Won', loss: 'Lost', draw: 'Drew' }

function GameRow({ game, analysis }: { game: Game; analysis?: Analysis }) {
  const rival = game.me === 'w' ? game.black : game.white
  const mine = analysis?.moves.filter((m) => m.color === game.me)
  const blunders = mine?.filter((m) => m.cls === 'blunder').length ?? 0
  const mistakes = mine?.filter((m) => m.cls === 'mistake').length ?? 0
  return (
    <li>
      <a href={href.game(game.id)} data-result={game.outcome}>
        <span className="result display">{RESULT[game.outcome]}</span>
        <span className="versus">
          <strong>
            {rival.name} <small>{rival.rating}</small>
          </strong>
          <span>
            by {howLabel(game.how)}, as {game.me === 'w' ? 'White' : 'Black'}
          </span>
        </span>
        <span className="which">
          <strong>{game.opening ?? 'Unnamed opening'}</strong>
          <span>
            {timeControlLabel(game.timeControl)},{' '}
            {new Date(game.end * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
          </span>
        </span>
        <Spark game={game} analysis={analysis} />
        <span className="verdict-cell">
          {analysis ? (
            <>
              <strong>{analysis.accuracy[game.me].toFixed(0)}%</strong>
              <span>
                {blunders || mistakes
                  ? [blunders && `${blunders} blunder${blunders > 1 ? 's' : ''}`, mistakes && `${mistakes} mistake${mistakes > 1 ? 's' : ''}`]
                      .filter(Boolean)
                      .join(', ')
                  : 'No big mistakes'}
              </span>
            </>
          ) : (
            <span>Not checked yet</span>
          )}
        </span>
      </a>
    </li>
  )
}

/** Your win chance across the game, small enough to skim a whole list of them. */
function Spark({ game, analysis }: { game: Game; analysis?: Analysis }) {
  if (!analysis) return <span className="spark" />
  const { curve } = analysis
  const y = (c: number) => (game.me === 'w' ? 100 - c : c)
  const d = curve.map((c, i) => `${i ? 'L' : 'M'}${((i / (curve.length - 1)) * 200).toFixed(1)} ${y(c).toFixed(1)}`).join('')
  return (
    <svg className="spark" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden>
      <line x1="0" x2="200" y1="50" y2="50" />
      <path d={d} />
    </svg>
  )
}
