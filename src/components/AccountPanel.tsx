import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ALL_TIME, onwards, rangeLabel, type DateRange } from '../lib/range'
import { go, href } from '../router'
import { useStore } from '../store'
import { Notice } from './ui'
import './account.css'

/** Your player settings: which dates count, and switching to someone else. */
export function AccountPanel() {
  const { profile, accountOpen } = useStore()
  if (!profile || !accountOpen) return null
  return <Panel key={profile.username} name={profile.username} />
}

const same = (a: DateRange, b: DateRange) => a.from === b.from && a.to === b.to
const close = () => useStore.setState({ accountOpen: false })

function Panel({ name }: { name: string }) {
  const { range, setRange, signOut } = useStore()
  const [draft, setDraft] = useState(range)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])

  const thisYear = new Date().getFullYear()
  const shortcuts = [ALL_TIME, onwards(thisYear), onwards(thisYear - 1)]

  const save = (e: FormEvent) => {
    e.preventDefault()
    setRange(draft)
    close()
  }

  return (
    <dialog
      ref={dialog}
      className="account"
      aria-labelledby="account-title"
      onClose={close}
      // A click on the dialog itself, not its contents, is a click on the backdrop.
      onClick={(e) => e.target === e.currentTarget && close()}
      // The board rooms listen for arrows and space.
      onKeyDown={(e) => e.stopPropagation()}
    >
      <form onSubmit={save}>
        <header>
          <h2 id="account-title" className="display">
            Which games count?
          </h2>
          <button type="button" className="account-x" aria-label="Close" onClick={close}>
            <svg viewBox="0 0 24 24" width="22" aria-hidden>
              <path d="m5 5 14 14M19 5 5 19" stroke="currentColor" strokeWidth="3.500" />
            </svg>
          </button>
        </header>
        <p>Your report, games list and rematches will only use games from these dates. Progress counts them all.</p>
        <div className="account-quick" role="group" aria-label="Shortcuts">
          {shortcuts.map((s) => (
            <button key={rangeLabel(s)} type="button" aria-pressed={same(s, draft)} onClick={() => setDraft(s)}>
              {rangeLabel(s)}
            </button>
          ))}
        </div>
        <div className="account-dates">
          <label>
            From
            <input
              type="date"
              value={draft.from ?? ''}
              min="2005-01-01"
              max={draft.to ?? undefined}
              onChange={(e) => setDraft({ ...draft, from: e.target.value || null })}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={draft.to ?? ''}
              min={draft.from ?? '2005-01-01'}
              aria-describedby="account-hint"
              onChange={(e) => setDraft({ ...draft, to: e.target.value || null })}
            />
          </label>
        </div>
        <p id="account-hint" className="account-hint">
          Leave “To” empty to keep counting new games.
        </p>
        <footer>
          <button className="btn yellow">Save dates</button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              signOut()
              go(href.title)
            }}
          >
            Switch player
          </button>
          <p className="account-hint">Saved in this browser for {name}.</p>
        </footer>
      </form>
    </dialog>
  )
}

/** For any room left empty by the dates. */
export function NoGamesInRange() {
  const range = useStore((s) => s.range)
  return (
    <Notice
      title="No games in these dates"
      action={
        <button type="button" className="btn yellow" onClick={() => useStore.setState({ accountOpen: true })}>
          Change dates
        </button>
      }
    >
      You’re only counting some of your games ({rangeLabel(range)}), and there aren’t any there yet.
    </Notice>
  )
}
