import { useCabinet } from '../cabinet'
import { rangeLabel } from '../lib/range'
import { href, type Room, type Route } from '../router'
import { hasUpdate, useStore } from '../store'
import { Mark } from './Mark'
import './topbar.css'

const TABS: { room: Room; also?: Room[]; label: string; to: string }[] = [
  { room: 'today', label: 'Today', to: href.today },
  { room: 'report', label: 'Report', to: href.report },
  { room: 'progress', also: ['trophies'], label: 'Progress', to: href.progress },
  { room: 'games', also: ['review', 'won', 'finish'], label: 'Games', to: href.games },
  { room: 'openings', also: ['lesson'], label: 'Openings', to: href.openings },
  { room: 'rematch', label: 'Rematch', to: href.rematch() },
]

/** Where the back arrow goes from the rooms where phones give the board the whole screen. */
const BACK: Partial<Record<Room, { label: string; to: string }>> = {
  review: { label: 'Games', to: href.games },
  finish: { label: 'Won games', to: href.won },
  lesson: { label: 'Openings', to: href.openings },
  rematch: { label: 'Report', to: href.report },
}

export function TopBar({ room, route }: { room: Room; route: Route }) {
  const { profile, range, soundOn, toggleSound } = useStore()
  const update = useStore(hasUpdate)
  const trophies = useCabinet((s) => s.unseen.length > 0)
  const back =
    route.today && BACK[room]
      ? { label: 'Today', to: href.today }
      : // Playing on from the middle of a review leads back to it.
        room === 'finish' && route.id && route.sub
        ? { label: 'The game', to: href.game(route.id, +route.sub) }
        : BACK[room]
  if (room === 'title') return null
  return (
    <header className="topbar">
      {back && (
        <a className="back display" href={back.to} aria-label={`Back to ${back.label}`}>
          <svg viewBox="0 0 24 24" width="22" aria-hidden>
            <path d="M16 4 6 12l10 8z" fill="currentColor" />
          </svg>
          <span>{back.label}</span>
        </a>
      )}
      <a className="logo display" href={href.title} aria-label="Chess Tutor, home">
        <Mark />
        <span>
          Chess<b>Tutor</b>
        </span>
      </a>
      <nav aria-label="Main">
        {TABS.map((t) => (
          <a
            key={t.room}
            className="tab display"
            href={t.to}
            aria-current={room === t.room || t.also?.includes(room) ? 'page' : undefined}
          >
            {t.label}
            {t.room === 'progress' && (update || trophies) && (
              <i className="fresh">
                <span className="sr">{update ? ', new weekly update' : ', new trophies'}</span>
              </i>
            )}
          </a>
        ))}
      </nav>
      <div className="corner">
        <button
          type="button"
          className="mute"
          aria-pressed={soundOn}
          aria-label="Sound"
          title={soundOn ? 'Sound on' : 'Sound off'}
          onClick={toggleSound}
        >
          <svg viewBox="0 0 24 24" width="22" aria-hidden>
            <path d="M3 9v6h4l6 5V4L7 9z" fill="currentColor" />
            {soundOn ? (
              <path d="M16 8q3 4 0 8M19 5q5.500 7 0 14" fill="none" stroke="currentColor" strokeWidth="2.200" />
            ) : (
              <path d="m16.500 9 5.500 6m0-6-5.500 6" fill="none" stroke="currentColor" strokeWidth="2.200" />
            )}
          </svg>
        </button>
        {profile && (
          <button
            type="button"
            className="who"
            aria-haspopup="dialog"
            onClick={() => useStore.setState({ accountOpen: true })}
            title="Choose your dates, or switch player"
          >
            {profile.avatar && <img src={profile.avatar} alt="" width="34" height="34" />}
            <span>{profile.username}</span>
            <small>{rangeLabel(range)}</small>
          </button>
        )}
      </div>
    </header>
  )
}

/** A strip under the bar while games download or get checked, and when either goes wrong. */
export function WorkStrip({ room }: { room: Room }) {
  const { loading, months, scan, error, engineDown, engineSlow, retryEngine, stopScan, games } = useStore()
  if (room === 'title') return null
  const checking = scan.running && scan.total > 0
  const progress = checking ? (scan.done + scan.current) / scan.total : months.total ? months.done / months.total : 0
  if (error) {
    return (
      <div className="strip" data-tone="error" role="alert">
        <span>{error}</span>
        <button type="button" onClick={() => useStore.setState({ error: null })}>
          Dismiss
        </button>
      </div>
    )
  }
  if (engineDown) {
    return (
      <div className="strip" data-tone="error" role="alert">
        <span>The chess engine isn’t running, so moves can’t be checked. Make sure you’re online.</span>
        <button type="button" onClick={retryEngine}>
          Try again
        </button>
      </div>
    )
  }
  if (engineSlow) {
    return (
      <div className="strip" data-tone="error" role="alert">
        <span>The chess engine is taking a long time to download. Moves get checked as soon as it’s here.</span>
        <button type="button" onClick={retryEngine}>
          Start again
        </button>
      </div>
    )
  }
  if (!checking && loading !== 'games') return null
  return (
    <div className="strip" role="status">
      <i style={{ transform: `scaleX(${progress})` }} />
      <span>
        {checking
          ? `Checking game ${scan.done + 1} of ${scan.total}`
          : `Fetching your games: ${games.length.toLocaleString()} so far`}
      </span>
      {checking && (
        <button type="button" onClick={stopScan}>
          Stop
        </button>
      )}
    </div>
  )
}
