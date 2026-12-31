import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useBout } from '../bout'
import { Piece } from '../components/board/Piece'
import { Punch } from '../components/ui'
import { openingById } from '../data/openings'
import { howLabel } from '../lib/chesscom'
import { explain, LEAKS } from '../lib/explain'
import type { PieceKind } from '../lib/pieceShapes'
import { dayOf } from '../lib/progress'
import { findSpots } from '../lib/spots'
import { dealHand, lastMoment, pickLine, type Hand, type LinePick } from '../lib/today'
import { letSlip, type LetSlip } from '../lib/won'
import { go, href, type Route } from '../router'
import { hasUpdate, useStore } from '../store'
import { current, useToday, type Round } from '../today'
import { useTraining } from '../training'
import { SignInFirst } from './Report'
import './today.css'

interface Card {
  id: Round
  mascot: PieceKind
  title: string
  what: string
  size?: string
  done: boolean
  /** Opens the round. Missing while there's nothing in it. */
  start?: () => void
}

export default function Today(_: { route: Route }) {
  const { profile, games, library, analyses, loading, scanning, update } = useStore(
    useShallow((s) => ({
      profile: s.profile,
      games: s.games,
      library: s.library,
      analyses: s.analyses,
      loading: s.loading,
      scanning: s.scan.running,
      update: hasUpdate(s),
    })),
  )
  const training = useTraining()
  const user = profile?.username.toLowerCase()
  const day = useToday((s) => current(s.now, user))
  const open = useToday((s) => s.open)
  const finish = useToday((s) => s.finish)

  // The app can sleep on this screen and wake up tomorrow.
  const date = dayOf(new Date())
  const last = useMemo(() => lastMoment(games, analyses), [games, analyses])
  const spots = useMemo(() => findSpots(games, analyses), [games, analyses])
  const hand = useMemo(() => dealHand(spots, training.rematches, Date.now()), [spots, training.rematches, date])
  const slipped = useMemo(() => letSlip(games, analyses).slipped, [games, analyses])
  const halfway = useBout((s) => s.left?.id)
  const pick = useMemo(() => pickLine(library, training, Date.now()), [library, training, date])

  if (!profile || !user) return <SignInFirst />

  const waiting = scanning
    ? 'Your games are being checked. This fills up by itself.'
    : loading !== 'idle'
      ? 'Getting your games.'
      : games.length
        ? 'None of your games have been checked yet. Check some from the Games tab.'
        : 'Nothing here yet. Play a game on chess.com, then come back.'
  // The line on the card stays put once you've opened it.
  const opened = day?.line && openingById(day.line.split('/')[0])
  const line = opened && opened.lines.find((l) => l.id === day!.line!.split('/')[1])
  const cards: Card[] = [
    {
      id: 'game',
      mascot: 'q',
      title: 'Your last game',
      what: last ? about(last) : waiting,
      // A newer game opens the round again.
      done: !!day?.done.game && day.game?.id === last?.game.id,
      start: last
        ? () => {
            const { id } = last.game
            const ply = last.move ? last.move.ply + 1 : 0
            open(user, { game: { id } })
            finish('game')
            go(href.round(href.game(id, ply)))
          }
        : undefined,
    },
    {
      id: 'rematches',
      mascot: 'n',
      title: hand.spots.length || day?.spots ? `${count(day?.spots?.length ?? hand.spots.length)} rematches` : 'Rematches',
      what: day?.done.rematches ? 'Done. The next ones are picked for tomorrow.' : day?.spots ? 'Under way. Pick up where you left off.' : hand.spots.length ? describe(hand) : spots.length ? 'Nothing is due today. Old ones come back in a few days.' : waiting,
      done: !!day?.done.rematches,
      start: day?.spots || hand.spots.length
        ? () => {
            if (!day?.spots) open(user, { spots: hand.spots.map((s) => s.key) })
            go(href.round(href.rematch()))
          }
        : undefined,
    },
    {
      id: 'line',
      mascot: (opened || pick.opening).mascot,
      title: !line && pick.why.kind === 'new' ? 'One new line' : 'One opening line',
      what: day?.done.line ? 'Done. It comes back when it’s about to fade.' : opened && line ? `${opened.name}: ${line.name}. ${line.when}.` : reasonFor(pick),
      done: !!day?.done.line,
      start: () => {
        const key = day?.line ?? pick.key
        open(user, { line: key })
        go(href.round(href.opening(...(key.split('/') as [string, string]))))
      },
    },
  ]

  // On top of the day's three, because playing a game out takes longer. Today is done without it.
  const win = slipped.find((s) => (day?.win ? s.game.id === day.win : !training.finished[s.game.id]))
  const bonus: Card | null = win
    ? {
        id: 'win',
        mascot: 'k',
        title: 'Bonus: win one back',
        what: day?.done.win ? 'Done. You finished the job this time.' : halfway?.startsWith(`${win.game.id}:`) ? 'Under way. Pick up where you left off.' : gotAway(win),
        done: !!day?.done.win,
        start: () => {
          open(user, { win: win.game.id })
          go(href.round(href.finish(win.game.id)))
        },
      }
    : null

  const playable = cards.filter((c) => c.start || c.done)
  const left = playable.filter((c) => !c.done).length
  const next = cards.find((c) => c.start && !c.done)
  const title = left === 0 && playable.length ? 'Done for today' : left === playable.length ? `${count(left)} ${left === 1 ? 'round' : 'rounds'} today` : `${count(left)} to go`

  return (
    <div className="room today">
      <header>
        <p>{new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <Punch width={62} key={title}>
          {title}
        </Punch>
        {update && (
          <a className="week-news" href={href.progress}>
            Your weekly update is ready
          </a>
        )}
      </header>
      <ol className="rounds">
        {cards.map((c) => (
          <li key={c.id}>
            <RoundCard card={c} now={c === next} />
          </li>
        ))}
      </ol>
      {next ? (
        <button type="button" className="btn red today-go" onClick={next.start}>
          Start round {cards.indexOf(next) + 1}
        </button>
      ) : (
        <a className="btn today-go" href="https://www.chess.com/play/online" target="_blank" rel="noreferrer">
          Now go and play one
        </a>
      )}
      {bonus && (
        <div className="rounds">
          <RoundCard card={bonus} />
        </div>
      )}
      <Week practice={training.practice} />
    </div>
  )
}

function RoundCard({ card, now = false }: { card: Card; now?: boolean }) {
  return (
    <button type="button" className="slab" data-state={card.done ? 'done' : now ? 'now' : 'later'} disabled={!card.start} onClick={card.start}>
      <i>
        <Piece kind={card.mascot} color="w" />
      </i>
      <span>
        <strong className="display">{card.title}</strong>
        <small>{card.what}</small>
      </span>
      {card.done && (
        <svg viewBox="0 0 24 24" width="30" role="img" aria-label="Done">
          <path d="m4 13 5 5L20 6" fill="none" stroke="currentColor" strokeWidth="4" />
        </svg>
      )}
    </button>
  )
}

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five']
const count = (n: number) => NUMBERS[n] ?? String(n)

const RESULT = { win: 'You beat', loss: 'You lost to', draw: 'You drew with' }

function about({ game, move }: NonNullable<ReturnType<typeof lastMoment>>): string {
  const rival = (game.me === 'w' ? game.black : game.white).name
  const story = move && explain(move)
  if (!move || !story) return `${RESULT[game.outcome]} ${rival}, with no slips worth stopping for.`
  return `${RESULT[game.outcome]} ${rival}. Your costliest move was ${Math.floor(move.ply / 2) + 1}${move.color === 'w' ? '.' : '...'} ${move.san}: ${story.title.toLowerCase()}.`
}

function gotAway({ game, ply, chance }: LetSlip): string {
  const rival = (game.me === 'w' ? game.black : game.white).name
  return `You had ${chance.toFixed(0)}% on move ${Math.floor(ply / 2) + 1} against ${rival}, and ${game.outcome === 'loss' ? 'lost' : 'drew'} by ${howLabel(game.how)}.`
}

function describe({ habit, reviews, spots }: Hand): string {
  const parts = [
    habit && `${count(habit.count)} from your costliest habit, ${LEAKS[habit.id].title.toLowerCase()}`,
    reviews > 0 && `${count(reviews).toLowerCase()} due a second look`,
  ].filter(Boolean)
  return parts.length ? `${parts.join(', and ')}.` : `Positions you got wrong, ${spots.length > 1 ? 'one at a time' : 'to put right'}.`
}

function reasonFor({ opening, line, why }: LinePick): string {
  if (why.kind === 'new') return `${opening.name}: ${line.name}. ${line.when}.`
  if (why.kind === 'due') return `${opening.name}: ${line.name}. Time to see if it stuck.`
  const rival = (why.game.me === 'w' ? why.game.black : why.game.white).name
  return `${opening.name}. Against ${rival} you left the line on move ${Math.floor(why.at / 2) + 1} with ${why.played}, where it plays ${line.moves[why.at].san}.`
}

/** The last seven days, ticked where you practised. */
function Week({ practice }: { practice: Record<string, unknown> }) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date()
    date.setDate(date.getDate() - 6 + i)
    return { key: dayOf(date), letter: date.toLocaleDateString(undefined, { weekday: 'narrow' }), on: dayOf(date) in practice }
  })
  const on = days.filter((d) => d.on).length
  return (
    <div className="week" role="img" aria-label={`You practised on ${on} of the last 7 days`}>
      <span>Last 7 days</span>
      {days.map((d, i) => (
        <b key={d.key} data-on={d.on || undefined} data-today={i === 6 || undefined}>
          {d.letter}
        </b>
      ))}
    </div>
  )
}
