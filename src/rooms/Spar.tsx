import { Chess } from 'chess.js'
import { useMemo, useState } from 'react'
import { Board } from '../components/board/Board'
import { Choice, Fit, HealthBars, Slam } from '../components/ui'
import type { Opening, OpeningLine } from '../data/openings'
import { useStore } from '../store'
import { levelFor, LEVELS, ratingIn, useSpar } from './useSpar'

/** Play the position on against the engine, with every slip called out as it happens. */
export function Spar({ opening, line, onQuit }: { opening: Opening; line: OpeningLine; onQuit: () => void }) {
  const { profile, games } = useStore()
  const you = opening.side
  const mine = ratingIn(games[0])
  const [level, setLevel] = useState(() => levelFor(mine))
  const start = useMemo(() => {
    const chess = new Chess()
    for (const m of line.moves) chess.move(m.san)
    return chess.fen()
  }, [line])
  const { here, yourTurn, over, chance, slip, tone, canTakeBack, board, message, play, takeBack, restart } = useSpar({ start, you, level })

  return (
    <div className="lesson-grid spar">
      <div className="spar-stage">
        <HealthBars
          left={{ name: profile?.username ?? 'You', rating: mine ?? 0, chance, you: !!profile }}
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
            onMove={(m) => void play(m)}
            label={`Sparring from the ${opening.name}. You are ${you === 'w' ? 'White' : 'Black'}, Stockfish is ${you === 'w' ? 'Black' : 'White'}.`}
          />
          <Slam message={message} />
        </div>
      </div>
      <div className="lesson-side">
        <Choice
          label="Opponent strength"
          value={level.name}
          options={LEVELS.map((l) => ({ value: l.name, label: l.name }))}
          onChange={(name) => setLevel(LEVELS.find((l) => l.name === name)!)}
        />
        <Fit className="note">
          <section aria-live="polite">
          {slip ? (
            <>
              <h2 className="display san">Play {slip.best}</h2>
              <p>
                {slip.san} cost you {(slip.was - slip.now).toFixed(0)} points of win chance. {slip.best} was the move. Take it back and try again, or fight
                on.
              </p>
            </>
          ) : (
            <>
              <h2 className="display">{over ? 'That’s the game' : yourTurn ? 'Your move' : 'Thinking'}</h2>
              <p>{over ? 'Start again from the end of the line, or go back and drill it.' : opening.plans[2]}</p>
            </>
          )}
          <div className="note-actions">
            {over ? (
              <button type="button" className="btn yellow" onClick={restart}>
                Start again
              </button>
            ) : (
              <button type="button" className="btn yellow" onClick={takeBack} disabled={!canTakeBack}>
                Take it back
              </button>
            )}
            <button type="button" className="btn ghost" onClick={onQuit}>
              Back to the drill
            </button>
          </div>
          </section>
        </Fit>
      </div>
    </div>
  )
}
