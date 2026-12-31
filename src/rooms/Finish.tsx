import { useEffect, useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useBout } from '../bout'
import { Board } from '../components/board/Board'
import { Choice, Fit, HealthBars, Notice, Slam } from '../components/ui'
import { howLabel } from '../lib/chesscom'
import type { Analysis, Game } from '../lib/types'
import { howToWin, lastHold, letSlip, positionAt } from '../lib/won'
import { href, type Route } from '../router'
import { useStore } from '../store'
import { useToday } from '../today'
import { useTraining } from '../training'
import { levelFor, LEVELS, ratingIn, useSpar, type Slip } from './useSpar'
import './finish.css'

/** Play a game of yours on from the middle, against Stockfish. */
export default function Finish({ route }: { route: Route }) {
  const { library, analyses, profile, loading } = useStore(
    useShallow((s) => ({ library: s.library, analyses: s.analyses, profile: s.profile, loading: s.loading })),
  )
  const game = library.find((g) => g.id === route.id)
  const analysis = game && analyses.get(game.id)
  if (!game) {
    return (
      <div className="room">
        {profile && loading !== 'idle' ? null : (
          <Notice title="Can’t find that game" action={<a className="btn yellow" href={href.games}>See your games</a>}>
            It isn’t among the games loaded in this browser.
          </Notice>
        )}
      </div>
    )
  }
  const hold = analysis ? lastHold(game, analysis) : null
  const asked = route.sub === undefined ? NaN : Math.trunc(+route.sub)
  // Any move of the game will do, if the address names one.
  const ply = asked >= 0 ? Math.min(asked, game.sans.length) : hold?.ply
  if (ply === undefined) {
    return (
      <div className="room">
        <Notice title="Nothing to finish" action={<a className="btn yellow" href={href.game(game.id)}>Open the game</a>}>
          {analysis ? 'You were never winning this one for long.' : 'This game hasn’t been checked yet. Open it and it will be.'}
        </Notice>
      </div>
    )
  }
  return <Bout key={`${game.id}:${ply}`} game={game} analysis={analysis} ply={ply} slipped={asked >= 0 ? false : game.outcome !== 'win'} today={route.today} />
}

function Bout({ game, analysis, ply, slipped, today }: { game: Game; analysis?: Analysis; ply: number; slipped: boolean; today?: boolean }) {
  const id = `${game.id}:${ply}`
  const { profile, games, analyses } = useStore(useShallow((s) => ({ profile: s.profile, games: s.games, analyses: s.analyses })))
  const finished = useTraining((s) => s.finished)
  const mine = ratingIn(game)
  const chosen = useBout((s) => s.level)
  const level = LEVELS.find((l) => l.name === chosen) ?? levelFor(ratingIn(games[0]) ?? mine)
  const you = game.me
  const start = useMemo(() => positionAt(game, ply), [game, ply])
  const known = analysis && (you === 'w' ? analysis.curve[ply] : 100 - analysis.curve[ply])

  const [left] = useState(() => useBout.getState().left)
  const spar = useSpar({ start: start.fen, last: start.last, you, level, known, resume: left?.id === id ? left : undefined })
  const { here, history, yourTurn, over, chance, slip, tone, takeBacks, canTakeBack, board, message } = spar
  /** The slip you've asked to see the answer to. */
  const [shown, setShown] = useState<Slip | null>(null)

  // Kept as you go. A phone can close the app at any moment, and this can be a long game.
  useEffect(() => {
    if (over !== 'won' && history.length > 1) useBout.setState({ left: { id, history, chance, takeBacks } })
    else if (useBout.getState().left?.id === id) useBout.setState({ left: null })
  }, [id, over, history, chance, takeBacks])

  useEffect(() => {
    if (over !== 'won' || !slipped) return
    useTraining.getState().finishGame(game.id, takeBacks)
    if (today) useToday.getState().finish('win')
    // Once per win: taking moves back isn't possible any more.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])

  const rival = (you === 'w' ? game.black : game.white).name
  const move = Math.floor(ply / 2) + 1
  const next = useMemo(
    () => (slipped && !today ? letSlip(games, analyses).slipped.find((s) => s.game.id !== game.id && !finished[s.game.id]) : undefined),
    [slipped, today, games, analyses, finished, game.id],
  )
  const back = today
    ? { label: 'Back to today', to: href.today }
    : slipped
      ? { label: 'All won games', to: href.won }
      : { label: 'Back to the game', to: href.game(game.id, ply) }
  const ended = `${game.outcome === 'loss' ? 'lost' : game.outcome === 'draw' ? 'drew' : 'won'} by ${howLabel(game.how)}`
  // What you did here in the real game, if that's what threw it away.
  const thrown = analysis?.moves[ply]
  const then =
    thrown && (thrown.cls === 'mistake' || thrown.cls === 'blunder')
      ? `In the game you played ${thrown.san} here and fell to ${thrown.after.toFixed(0)}%.`
      : `In the game you ${ended}.`
  const title = !yourTurn ? 'Thinking' : slipped && chance >= 60 ? 'Bring it home' : 'Your move'
  const setting = `You’re ${you === 'w' ? 'White' : 'Black'}, and Stockfish has taken over ${rival}’s pieces.`
  const advice =
    chance >= 60 && (slipped || canTakeBack)
      ? `${canTakeBack ? '' : `You had ${(known ?? chance).toFixed(0)}% here, and ${ended}. `}${howToWin(here.fen, you)}`
      : slipped
        ? 'The win has gone for now. Take moves back to where you had it, or turn it round again.'
        : setting

  return (
    <div className="room lesson finish">
      <h1 className="finish-about">
        <span>Against</span> <strong>{rival}</strong> <span>
          <i>from </i>move {move}
        </span>
      </h1>
      <div className="lesson-grid spar">
        <div className="spar-stage">
          <HealthBars
            left={{ name: profile?.username ?? 'You', rating: mine ?? 0, chance, you: true }}
            right={{ name: 'Stockfish', rating: level.rating, chance: 100 - chance }}
            round={here.fen.split(' ')[5]}
          />
          <div className="stage-board">
            <Board
              ref={board}
              fen={here.fen}
              orientation={you}
              lastMove={here.last}
              tone={tone}
              play={over ? null : you}
              onMove={(m) => void spar.play(m)}
              label={`Your game against ${rival}, played on from move ${move}. You are ${you === 'w' ? 'White' : 'Black'}, Stockfish is ${you === 'w' ? 'Black' : 'White'}.`}
            />
            <Slam message={message} />
          </div>
        </div>
        <div className="lesson-side">
          <Choice
            label="Opponent strength"
            value={level.name}
            options={LEVELS.map((l) => ({ value: l.name, label: l.name }))}
            onChange={(name) => useBout.setState({ level: name })}
          />
          <Fit className="note">
            <section aria-live="polite">
              {over === 'won' ? (
                <>
                  <h2 className="display">{slipped ? 'Won it back' : 'You win'}</h2>
                  {slipped && <p>{then} This time you finished it.</p>}
                  <p>
                    {takeBacks
                      ? `You took back ${takeBacks} ${takeBacks === 1 ? 'move' : 'moves'}. Can you do it without?`
                      : `No moves taken back, against Stockfish on ${level.name}.`}
                  </p>
                  <div className="note-actions">
                    {next ? (
                      <a className="btn yellow" href={href.finish(next.game.id)}>
                        Next one
                      </a>
                    ) : (
                      <a className="btn yellow" href={back.to}>
                        {back.label}
                      </a>
                    )}
                    <button type="button" className="btn ghost" onClick={spar.restart}>
                      Play it again
                    </button>
                  </div>
                </>
              ) : over ? (
                <>
                  <h2 className="display">{over === 'lost' ? 'It got away' : 'Only a draw'}</h2>
                  <p>
                    {over === 'lost'
                      ? `Take the last move back, or start again from move ${move}.`
                      : spar.stalemate
                        ? 'Stalemate. Before each move, check they’ll have one to play next.'
                        : 'A win you don’t take turns into half a point. Take it back and look for a way to make progress.'}
                  </p>
                  <div className="note-actions">
                    <button type="button" className="btn yellow" onClick={spar.takeBack} disabled={!canTakeBack}>
                      Take it back
                    </button>
                    <button type="button" className="btn ghost" onClick={spar.restart}>
                      Start again
                    </button>
                  </div>
                </>
              ) : slip ? (
                <>
                  <h2 className="display">{slip.now < 50 ? 'There it goes' : 'It’s slipping'}</h2>
                  <p>
                    {slip.san} took you from {slip.was.toFixed(0)}% to {slip.now.toFixed(0)}%.{' '}
                    {shown === slip ? `${slip.best} was the move.` : 'Take it back and find something better, or fight on.'}
                  </p>
                  <div className="note-actions">
                    <button type="button" className="btn yellow" onClick={spar.takeBack}>
                      Take it back
                    </button>
                    {shown !== slip && (
                      <button type="button" className="btn ghost" onClick={() => setShown(slip)}>
                        Show me
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <h2 className="display">{title}</h2>
                  <p>{advice}</p>
                  <div className="note-actions">
                    {canTakeBack && (
                      <>
                        <button type="button" className="btn yellow" onClick={spar.takeBack}>
                          Take it back
                        </button>
                        <button type="button" className="btn ghost" onClick={spar.restart}>
                          Start again
                        </button>
                      </>
                    )}
                    <a className="btn ghost leave" href={back.to}>
                      {back.label}
                    </a>
                  </div>
                </>
              )}
            </section>
          </Fit>
        </div>
      </div>
    </div>
  )
}
