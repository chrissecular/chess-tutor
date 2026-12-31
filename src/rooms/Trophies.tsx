import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCabinet } from '../cabinet'
import { TrophyArt } from '../components/TrophyArt'
import { Count, Notice, Punch } from '../components/ui'
import { useStandings } from '../evidence'
import { isAllTime, rangeLabel } from '../lib/range'
import { nearly, progress, SHELVES, TROPHIES, type Award, type Metal, type Standing } from '../lib/trophies'
import { href, type Route } from '../router'
import { useStore } from '../store'
import { SignInFirst } from './Report'
import '../components/account.css'
import './trophies.css'

const longDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const METALS: { metal: Metal; name: string }[] = [
  { metal: 'gold', name: 'Gold' },
  { metal: 'silver', name: 'Silver' },
  { metal: 'bronze', name: 'Bronze' },
]

/** Opens or closes a trophy without filling up the Back button. */
const show = (id?: string) => location.replace(href.trophies(id))

export default function Trophies({ route }: { route: Route }) {
  const { profile, library, loading, range } = useStore(
    useShallow((s) => ({ profile: s.profile, library: s.library, loading: s.loading, range: s.range })),
  )
  const { won, unseen, markSeen } = useCabinet(useShallow((s) => ({ won: s.won, unseen: s.unseen, markSeen: s.markSeen })))
  const found = useStandings()

  // Looking at them is enough. The tags stay up until you leave.
  const [fresh, setFresh] = useState<string[]>([])
  useEffect(() => {
    if (!unseen.length) return
    setFresh((old) => [...old, ...unseen])
    markSeen()
  }, [unseen, markSeen])

  if (!profile) return <SignInFirst />
  const total = TROPHIES.filter((t) => won[t.id]).length
  if (!total && !library.length && loading !== 'idle') {
    return (
      <div className="room">
        <Notice title="Fetching your games">Your trophies go up as soon as they’re here.</Notice>
      </div>
    )
  }

  const near = nearly(found, won)
  const open = found.find((s) => s.trophy.id === route.id)
  return (
    <div className="room trophies">
      <header className="cabinet-head">
        <a className="cabinet-back" href={href.progress}>
          <svg viewBox="0 0 24 24" width="16" aria-hidden>
            <path d="M16 4 6 12l10 8z" fill="currentColor" />
          </svg>
          Progress
        </a>
        <Punch width={66}>Trophy cabinet</Punch>
        <p className="cabinet-count">
          <strong className="display">
            <Count to={total} />
          </strong>
          <span>of {TROPHIES.length} won</span>
          <span className="metals">
            {METALS.map(({ metal, name }) => (
              <span key={metal} className="metal" data-metal={metal}>
                {TROPHIES.filter((t) => t.metal === metal && won[t.id]).length} {name.toLowerCase()}
              </span>
            ))}
          </span>
        </p>
      </header>

      {near.length > 0 && (
        <section className="near">
          <h2 className="display">Nearly there</h2>
          <ul>
            {near.map((s) => (
              <li key={s.trophy.id}>
                <button type="button" aria-haspopup="dialog" onClick={() => show(s.trophy.id)}>
                  <TrophyArt trophy={s.trophy} locked />
                  <span>
                    <strong>{s.trophy.name}</strong>
                    <Bar standing={s} />
                    <small>{s.trophy.sofar?.(s.have)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {SHELVES.map((shelf) => {
        const here = found.filter((s) => s.trophy.shelf === shelf.id)
        return (
          <section key={shelf.id} className="shelf" aria-labelledby={`shelf-${shelf.id}`}>
            <header>
              <h2 id={`shelf-${shelf.id}`} className="display">
                {shelf.name}
              </h2>
              <b>
                {here.filter((s) => won[s.trophy.id]).length}
                <span aria-hidden>/</span>
                <span className="sr"> of </span>
                {here.length}
              </b>
              <p>{shelf.what}</p>
            </header>
            <ul>
              {here.map((s) => (
                <Spot key={s.trophy.id} standing={s} award={won[s.trophy.id]} fresh={fresh.includes(s.trophy.id)} />
              ))}
            </ul>
          </section>
        )
      })}

      <p className="cabinet-note">
        Trophies are kept on this device, and they’re yours for good. Every game saved here counts.{' '}
        {!isAllTime(range) && (
          <>
            You’re only downloading some of your games ({rangeLabel(range)}). Older ones could win you trophies too.{' '}
            <button type="button" className="textlink" onClick={() => useStore.setState({ accountOpen: true })}>
              Change dates
            </button>
          </>
        )}
      </p>
      {open && <Card key={open.trophy.id} standing={open} award={won[open.trophy.id]} />}
    </div>
  )
}

const Bar = ({ standing }: { standing: Standing }) => (
  <i className="trophy-bar" aria-hidden>
    <i style={{ transform: `scaleX(${progress(standing)})` }} />
  </i>
)

const day = (award: Award, format: Intl.DateTimeFormat) => `${award.by ? 'By ' : ''}${format.format(award.at * 1000)}`

function Spot({ standing, award, fresh }: { standing: Standing; award?: Award; fresh: boolean }) {
  const { trophy } = standing
  return (
    <li>
      <button type="button" className="trophy" data-won={!!award || undefined} aria-haspopup="dialog" onClick={() => show(trophy.id)}>
        <span className="trophy-stand">
          <TrophyArt trophy={trophy} locked={!award} />
          {fresh && <em>New</em>}
        </span>
        <strong>{trophy.name}</strong>
        {award ? (
          <small>{day(award, shortDate)}</small>
        ) : (
          <>
            <span className="sr">Not won yet</span>
            {trophy.need > 1 && progress(standing) > 0 && <Bar standing={standing} />}
          </>
        )}
      </button>
    </li>
  )
}

const GO = {
  games: { to: href.games, label: 'Check some games' },
  rematch: { to: href.rematch(), label: 'Go to Rematch' },
  openings: { to: href.openings, label: 'Go to Openings' },
}

/** One trophy up close: what it's for, and when you won it. */
function Card({ standing, award }: { standing: Standing; award?: Award }) {
  const { trophy, have } = standing
  const game = useStore((s) => (award?.game ? s.library.find((g) => g.id === award.game) : undefined))
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const close = () => dialog.current?.close()
  const rival = game && (game.me === 'w' ? game.black : game.white).name
  const go = !award && trophy.where && GO[trophy.where]

  return (
    <dialog
      ref={dialog}
      className="account trophy-card"
      aria-labelledby="trophy-name"
      onClose={() => show()}
      // A click on the dialog itself, not its contents, is a click on the backdrop.
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div className="trophy-stage" data-won={!!award || undefined}>
        <TrophyArt trophy={trophy} locked={!award} />
        <button type="button" className="account-x" aria-label="Close" onClick={close}>
          <svg viewBox="0 0 24 24" width="22" aria-hidden>
            <path d="m5 5 14 14M19 5 5 19" stroke="currentColor" strokeWidth="3.5" />
          </svg>
        </button>
      </div>
      <div className="trophy-words">
        <p className="trophy-when">
          <strong data-won={!!award || undefined}>{award ? `Won ${award.by ? 'by ' : ''}${longDate.format(award.at * 1000)}` : 'Not won yet'}</strong>
          <span>{METALS.find((m) => m.metal === trophy.metal)!.name} trophy</span>
        </p>
        <h2 id="trophy-name" className="display">
          {trophy.name}
        </h2>
        <p className="trophy-how">{trophy.how}</p>
        {award && <p className="trophy-cheer">{trophy.cheer}</p>}
        {award?.by && (
          <p className="account-hint">You’d already done this when the cabinet first opened, so that’s the day it was noticed.</p>
        )}
        {!award && trophy.sofar && (
          <div className="trophy-sofar">
            <Bar standing={standing} />
            <span>{trophy.sofar(have)}</span>
          </div>
        )}
        {game && (
          <div className="trophy-game">
            <p>
              {game.outcome === 'win' ? 'Won' : game.outcome === 'draw' ? 'Drawn' : 'Played'} against <b>{rival}</b>, as {game.me === 'w' ? 'White' : 'Black'}.
            </p>
            <a className="btn yellow" href={href.game(game.id)}>
              Watch the game
            </a>
          </div>
        )}
        {go && (
          <a className="btn yellow" href={go.to}>
            {go.label}
          </a>
        )}
      </div>
    </dialog>
  )
}
