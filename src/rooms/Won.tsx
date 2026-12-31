import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { NoGamesInRange } from '../components/AccountPanel'
import { MiniBoard } from '../components/board/Board'
import { Notice, Punch } from '../components/ui'
import { howLabel } from '../lib/chesscom'
import { isAllTime } from '../lib/range'
import { letSlip, positionAt, type LetSlip } from '../lib/won'
import { href, type Route } from '../router'
import { FIRST_BATCH, useStore } from '../store'
import { useTraining } from '../training'
import { SignInFirst } from './Report'
import './won.css'

const PAGE = 12

/** The games you were winning and didn't win, to play on from where you had them. */
export default function Won(_: { route: Route }) {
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
  const finished = useTraining((s) => s.finished)
  const [shown, setShown] = useState(PAGE)
  const { checked, winning, slipped } = useMemo(() => letSlip(games, analyses), [games, analyses])

  if (!profile) return <SignInFirst />
  if (!games.length && loading === 'idle' && !isAllTime(range)) {
    return (
      <div className="room">
        <NoGamesInRange />
      </div>
    )
  }
  if (!slipped.length) {
    return (
      <div className="room">
        <Notice
          title={checked && winning ? 'You finish the job' : scanning ? 'Looking for them' : 'Nothing to finish yet'}
          action={
            !scanning && games.length > checked ? (
              <button type="button" className="btn yellow" onClick={() => void useStore.getState().startScan(FIRST_BATCH)}>
                {checked ? 'Check more games' : 'Check my games'}
              </button>
            ) : undefined
          }
        >
          {checked && winning
            ? `You were winning in ${winning} of your ${checked} checked ${checked === 1 ? 'game' : 'games'}, and you won ${winning === 1 ? 'it' : 'every one'}. If one ever slips away, you can finish it here.`
            : 'When you’re winning a game and it slips away, it turns up here, so you can take over and win it. They’re found as your games are checked.'}
        </Notice>
      </div>
    )
  }

  const left = slipped.filter((s) => !finished[s.game.id])
  const done = slipped.filter((s) => finished[s.game.id])
  const [first, ...rest] = left
  return (
    <div className="room won">
      <header>
        <a className="won-back" href={href.games}>
          <svg viewBox="0 0 24 24" width="16" aria-hidden>
            <path d="M16 4 6 12l10 8z" fill="currentColor" />
          </svg>
          Games
        </a>
        <Punch width={66}>{first ? 'You had these won' : 'All won back'}</Punch>
        <p className="lede">
          You were winning in {winning} of your {checked} checked {checked === 1 ? 'game' : 'games'} and let {slipped.length} slip.{' '}
          {first ? 'Take over where you last had it, and finish the job against Stockfish.' : 'You’ve since finished every one of them here.'}
        </p>
      </header>
      {first && <Main slip={first} />}
      {rest.length > 0 && (
        <ul className="won-list">
          {rest.slice(0, shown).map((s) => (
            <Small key={s.game.id} slip={s} />
          ))}
        </ul>
      )}
      {rest.length > shown && (
        <button type="button" className="btn small paper" onClick={() => setShown(shown + PAGE)}>
          Show more
        </button>
      )}
      {done.length > 0 && (
        <section>
          <h2 className="display">Won back</h2>
          <ul className="won-list">
            {done.map((s) => (
              <Small key={s.game.id} slip={s} takeBacks={finished[s.game.id].takeBacks} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const rivalIn = ({ game }: LetSlip) => (game.me === 'w' ? game.black : game.white).name
const moveIn = ({ ply }: LetSlip) => Math.floor(ply / 2) + 1
const ending = ({ game }: LetSlip) => `${game.outcome === 'loss' ? 'Lost' : 'Drew'} by ${howLabel(game.how)}`

function Thumb({ slip }: { slip: LetSlip }) {
  const { fen } = useMemo(() => positionAt(slip.game, slip.ply), [slip.game, slip.ply])
  return (
    <div className="board-frame">
      <MiniBoard fen={fen} orientation={slip.game.me} label={`Your position on move ${moveIn(slip)}`} />
    </div>
  )
}

function Main({ slip }: { slip: LetSlip }) {
  return (
    <a className="won-main" href={href.finish(slip.game.id)}>
      <Thumb slip={slip} />
      <div>
        <strong className="display">{slip.chance.toFixed(0)}%</strong>
        <p>
          against {rivalIn(slip)}, move {moveIn(slip)}
        </p>
        <p>{ending(slip)}</p>
        <span className="btn yellow">Finish it</span>
      </div>
    </a>
  )
}

function Small({ slip, takeBacks }: { slip: LetSlip; takeBacks?: number }) {
  return (
    <li>
      <a href={href.finish(slip.game.id)}>
        <Thumb slip={slip} />
        <span>
          <strong>
            {slip.chance.toFixed(0)}% vs {rivalIn(slip)}
          </strong>
          <small>{takeBacks === undefined ? ending(slip) : takeBacks ? `With ${takeBacks} taken back` : 'Nothing taken back'}</small>
        </span>
      </a>
    </li>
  )
}
