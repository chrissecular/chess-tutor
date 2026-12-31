import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useCabinet } from '../cabinet'
import { WeekBars } from '../components/charts'
import { TrophyArt } from '../components/TrophyArt'
import { Count, Notice, Punch } from '../components/ui'
import { LEAKS } from '../lib/explain'
import { score } from '../lib/insights'
import {
  buildLog,
  dayOf,
  habits,
  habitVerdict,
  headline,
  previous,
  weekDates,
  whenWas,
  type Entry,
  type Habit,
} from '../lib/progress'
import { midnight } from '../lib/range'
import { TROPHIES } from '../lib/trophies'
import { href, type Route } from '../router'
import { FIRST_BATCH, useStore } from '../store'
import { useTraining } from '../training'
import { SignInFirst } from './Report'
import './report.css'
import './progress.css'
import './trophies.css'

const longDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
/** "14 – 20 Jan". Over New Year the browser would add both years, which is more than anyone needs. */
const dates = ({ from, to }: { from: string; to: string }) =>
  from.slice(0, 4) === to.slice(0, 4)
    ? shortDate.formatRange(midnight(from), midnight(to))
    : `${shortDate.format(midnight(from))} – ${shortDate.format(midnight(to))}`

/** Weeks shown before "Show all". */
const ROWS = 12

export default function Progress(_: { route: Route }) {
  const { profile, library, analyses, progress, loading, markUpdateSeen } = useStore(
    useShallow((s) => ({
      profile: s.profile,
      library: s.library,
      analyses: s.analyses,
      progress: s.progress,
      loading: s.loading,
      markUpdateSeen: s.markUpdateSeen,
    })),
  )
  const practice = useTraining((s) => s.practice)
  const today = dayOf(new Date())
  const started = progress?.started
  const log = useMemo(
    () => (started ? buildLog(library, analyses, practice, started, today) : []),
    [library, analyses, practice, started, today],
  )
  useEffect(() => {
    if (started) markUpdateSeen()
  }, [started, today, markUpdateSeen])

  if (!profile) return <SignInFirst />
  if (!started || (!library.length && loading !== 'idle')) {
    return (
      <div className="room">
        <Notice title="Fetching your games">Your weekly log appears as soon as they’re here.</Notice>
      </div>
    )
  }

  const update = log.find((e) => e.week > 0 && !e.live)
  return (
    <div className="room progress">
      <Update entry={update ?? log[0]} log={log} started={started} />
      <Newest />
      <Habits log={log} />
      <Log log={log} />
      <Started key={started} day={started} today={today} />
    </div>
  )
}

/** The newest finished week. In your first week, how it's going so far. */
function Update({ entry, log, started }: { entry: Entry; log: Entry[]; started: string }) {
  const than = previous(log, entry)
  const { total, accuracy, checked, leaks } = entry.insights
  const old = than?.insights
  const when = than && whenWas(entry, than)
  const words = entry.live
    ? {
        title: 'Week 1 is on',
        body: `You started on ${longDate.format(midnight(started))}. Your first weekly update will be here on ${weekday.format(midnight(weekDates(started, 2).from))}.`,
      }
    : headline(entry, than)
  const { solved, lines, won = 0 } = entry.practice
  const top = leaks[0]
  return (
    <section className="update">
      <div className="update-words">
        <p className="update-when">
          <strong>{entry.live ? 'So far' : `Week ${entry.week} update`}</strong>
          {entry.dates && dates(entry.dates)}
        </p>
        <Punch key={words.title} width={66}>
          {words.title}
        </Punch>
        <p className="lede">{words.body}</p>
      </div>
      {(total.games > 0 || solved > 0 || lines > 0 || won > 0) && (
        <div className="record slab" role="group" aria-label={entry.live ? 'This week so far' : `Week ${entry.week}`}>
          <Tile label={total.games === 1 ? 'Game' : 'Games'} value={total.games} />
          {total.games > 0 && <Tile label="Score" value={score(total)} suffix="%" was={old && score(old.total)} when={when} />}
          {accuracy !== null && <Tile label="Accuracy" value={accuracy} suffix="%" was={old?.accuracy} when={when} />}
          {entry.blunders !== null && (
            <Tile label="Blunders a game" value={entry.blunders} digits={1} was={than?.blunders} when={when} fewer />
          )}
          {entry.rating !== null && (
            <Tile label="Rating" value={entry.rating} was={entry.ratingChange === null ? null : entry.rating - entry.ratingChange} />
          )}
          {solved > 0 && <Tile label={solved === 1 ? 'Rematch won' : 'Rematches won'} value={solved} />}
          {lines > 0 && <Tile label={lines === 1 ? 'Opening line drilled' : 'Opening lines drilled'} value={lines} />}
          {won > 0 && <Tile label={won === 1 ? 'Game won back' : 'Games won back'} value={won} />}
        </div>
      )}
      {checked > 0 && checked < total.games && (
        <p className="small-print">
          Accuracy and blunders come from the {checked} of {total.games} games checked so far.
        </p>
      )}
      {total.games > checked && <CheckMore />}
      {top && (
        <div className="next">
          <p className="fix slab">
            <strong>Work on {LEAKS[top.id].title.toLowerCase()}.</strong> {LEAKS[top.id].fix}
          </p>
          <a className="btn red" href={href.rematch(top.id)}>
            Practise it
          </a>
        </div>
      )}
    </section>
  )
}

/** The last few trophies you won, and the way to the rest. */
function Newest() {
  const won = useCabinet((s) => s.won)
  const newest = TROPHIES.filter((t) => won[t.id]).toSorted((a, b) => {
    const [x, y] = [won[a.id], won[b.id]]
    // The ones without a real date go last.
    return Number(!!x.by) - Number(!!y.by) || y.at - x.at
  })
  return (
    <section className="block">
      <Punch as="h2">Your trophies</Punch>
      <p className="lede">
        {newest.length
          ? `You’ve won ${newest.length} of ${TROPHIES.length}. ${newest.length > 1 ? 'Here are the latest.' : 'Here’s the first.'}`
          : `There are ${TROPHIES.length} to win, and the cabinet’s empty. Go and see what’s on offer.`}
      </p>
      {newest.length > 0 && (
        <div className="cabinet slab">
          {newest.slice(0, 6).map((t) => (
            <a key={t.id} href={href.trophies(t.id)}>
              <TrophyArt trophy={t} />
              {t.name}
            </a>
          ))}
        </div>
      )}
      <a className="btn more" href={href.trophies()}>
        Open the cabinet
      </a>
    </section>
  )
}

function CheckMore() {
  const { scanning, startScan } = useStore(useShallow((s) => ({ scanning: s.scan.running, startScan: s.startScan })))
  if (scanning) return null
  return (
    <button type="button" className="btn small more" onClick={() => void startScan(FIRST_BATCH)}>
      Check more games
    </button>
  )
}

/** A number, and how far it moved. `fewer` means down is good. */
function Tile({
  label,
  value,
  suffix = '',
  digits = 0,
  was,
  when,
  fewer = false,
}: {
  label: string
  value: number
  suffix?: string
  digits?: number
  was?: number | null
  /** What it's compared with. Left out, it's the same week's start. */
  when?: string | null
  fewer?: boolean
}) {
  return (
    <div>
      <strong className="display">
        <Count to={value} digits={digits} suffix={suffix} />
      </strong>
      <span>{label}</span>
      {was != null && (
        <Change by={+value.toFixed(digits) - +was.toFixed(digits)} digits={digits} fewer={fewer}>
          {(flat) => (when ? `${flat ? 'as' : 'from'} ${when}` : flat ? 'all week' : 'over the week')}
        </Change>
      )}
    </div>
  )
}

/** "+4 from the week before". Colour backs up the sign, it doesn't replace it. */
function Change({
  by,
  digits = 0,
  fewer = false,
  children,
}: {
  by: number
  digits?: number
  fewer?: boolean
  children?: (flat: boolean) => string
}) {
  const size = Math.abs(by).toFixed(digits)
  const flat = +size === 0
  const tone = flat ? undefined : by > 0 !== fewer ? 'good' : 'bad'
  return (
    <small className="change" data-tone={tone}>
      <b>{flat ? 'Same' : `${by > 0 ? '+' : '−'}${size}`}</b>
      {children && ` ${children(flat)}`}
    </small>
  )
}

const TREND: Record<Habit['trend'], { label: string; mark: ReactNode }> = {
  dropping: { label: 'Dropping', mark: <path d="M4 7h16l-8 11z" fill="currentColor" /> },
  rising: { label: 'Rising', mark: <path d="M4 17h16L12 6z" fill="currentColor" /> },
  same: { label: 'No real change', mark: <path d="M4 10h16v4H4z" fill="currentColor" /> },
}

/** Is it still the same mistakes, and are they going away? */
function Habits({ log }: { log: Entry[] }) {
  const found = useMemo(() => habits(log), [log])
  if (!found?.habits.length) {
    return (
      <section className="block">
        <Punch as="h2">Same old mistakes?</Punch>
        <p className="lede">
          Once a few games from before and after you started have been checked, this shows whether each kind of mistake is going away.
        </p>
      </section>
    )
  }
  const { habits: list, now, then } = found
  const verdict = habitVerdict(list, (id) => LEAKS[id].title)
  // The last eight weeks, and always where you began.
  const columns = list[0].points.length > 9 ? [0, ...Array.from({ length: 8 }, (_, i) => list[0].points.length - 8 + i)] : list[0].points.map((_, i) => i)
  const max = Math.max(...list.flatMap((h) => columns.map((i) => h.points[i].rate ?? 0)), 1)
  const span = now.length > 1 ? `weeks ${now[1].week} and ${now[0].week}` : now[0].live ? 'this week' : `week ${now[0].week}`
  return (
    <section className="block">
      <Punch as="h2" key={verdict.title}>
        {verdict.title}
      </Punch>
      <p className="lede">{verdict.body}</p>
      <p className="small-print">
        Each bar is how often it happened per checked game, so busy weeks and quiet weeks compare fairly. The label compares {span} with{' '}
        {then.week ? `week ${then.week}` : 'before you started'}.
      </p>
      <ol className="habits">
        {list.map((h) => (
          <li key={h.id}>
            <div className="habit-name">
              <a href={href.rematch(h.id)} title="Practise these">
                {LEAKS[h.id].title}
              </a>
              <span className="trend" data-trend={h.trend}>
                <svg viewBox="0 0 24 24" width="13" aria-hidden>
                  {TREND[h.trend].mark}
                </svg>
                {TREND[h.trend].label}
              </span>
            </div>
            <WeekBars
              max={max}
              label={`${LEAKS[h.id].title}, times per checked game`}
              bars={columns.map((i) => {
                const { entry, rate } = h.points[i]
                return {
                  key: entry.week,
                  name: entry.week ? `Week ${entry.week}` : 'Before you started',
                  short: entry.week ? `${entry.week}` : 'Before',
                  value: rate,
                  kind: entry.week === 0 ? 'before' : entry.live ? 'live' : 'week',
                }
              })}
            />
          </li>
        ))}
      </ol>
    </section>
  )
}

function Log({ log }: { log: Entry[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? log : log.filter((e, i) => i < ROWS || e.week === 0)
  return (
    <section className="block">
      <Punch as="h2">Your weekly log</Punch>
      <table className="log">
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">Score</th>
            <th scope="col">Accuracy</th>
            <th scope="col">Blunders</th>
            <th scope="col">Rating</th>
            <th scope="col" className="wide">
              Practice
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((e) => (
            <Row key={e.week} entry={e} than={previous(log, e)} />
          ))}
        </tbody>
      </table>
      <p className="small-print">Blunders are per checked game. Changes are against the last week you played.</p>
      {shown.length < log.length && (
        <button type="button" className="textlink" onClick={() => setAll(true)}>
          Show all {log[0].week} weeks
        </button>
      )}
    </section>
  )
}

const None = () => (
  <>
    <span aria-hidden>–</span>
    <span className="sr">None</span>
  </>
)

function Row({ entry, than }: { entry: Entry; than: Entry | null }) {
  const { total, accuracy } = entry.insights
  const old = than?.insights
  const { solved, lines, won } = entry.practice
  const did = [
    solved && `${solved} ${solved === 1 ? 'rematch' : 'rematches'}`,
    lines && `${lines} ${lines === 1 ? 'line' : 'lines'}`,
    won && `${won} won back`,
  ].filter(Boolean)
  const change = (value: number, was: number | null | undefined, digits = 0, fewer = false) =>
    was != null && <Change by={+value.toFixed(digits) - +was.toFixed(digits)} digits={digits} fewer={fewer} />
  return (
    <tr data-live={entry.live || undefined} data-before={entry.week === 0 || undefined}>
      <th scope="row">
        {entry.week === 0 ? 'Before' : entry.live ? 'This week' : `Week ${entry.week}`}
        <small>
          {entry.dates ? dates(entry.dates) : 'you started'}
          <br />
          {total.games ? `${entry.week === 0 && total.games > 1 ? 'last ' : ''}${total.games} ${total.games === 1 ? 'game' : 'games'}` : 'No games'}
          {did.length > 0 && <span className="narrow">, {did.join(', ')}</span>}
        </small>
      </th>
      <td>
        {total.games ? `${score(total).toFixed(0)}%` : <None />}
        {total.games > 0 && change(score(total), old && score(old.total))}
      </td>
      <td>
        {accuracy === null ? <None /> : `${accuracy.toFixed(0)}%`}
        {accuracy !== null && change(accuracy, old?.accuracy)}
      </td>
      <td>
        {entry.blunders === null ? <None /> : entry.blunders.toFixed(1)}
        {entry.blunders !== null && change(entry.blunders, than?.blunders, 1, true)}
      </td>
      <td>
        {entry.rating ?? <None />}
        {entry.ratingChange !== null && <Change by={entry.ratingChange} />}
      </td>
      <td className="wide">{did.length ? did.join(', ') : <None />}</td>
    </tr>
  )
}

/** When the log begins. Only worth touching if that was somewhere else. */
function Started({ day, today }: { day: string; today: string }) {
  const setStarted = useStore((s) => s.setStarted)
  const [draft, setDraft] = useState(day)
  return (
    <form
      className="started"
      onSubmit={(e) => {
        e.preventDefault()
        if (draft) setStarted(draft)
      }}
    >
      <label htmlFor="started">You started on</label>
      <div>
        <input id="started" type="date" required value={draft} min="2005-01-01" max={today} onChange={(e) => setDraft(e.target.value)} />
        {draft && draft !== day && <button className="btn small">Save</button>}
      </div>
      <p className="small-print">
        The log is kept on this device. If you began earlier on another one, set that date here and your weeks fill in from chess.com.
      </p>
    </form>
  )
}
