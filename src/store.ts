import { create } from 'zustand'
import { analyseGame } from './lib/analyse'
import { loadBook } from './lib/book'
import { ChessComError, fetchArchives, fetchMonth, fetchProfile, type Profile } from './lib/chesscom'
import * as db from './lib/db'
import { EnginePool, workerTransport } from './lib/engine'
import { lookForOthers } from './lib/grade'
import { checkOrder, dayOf, finishedWeeks, logRange, SAMPLE, type Progress } from './lib/progress'
import { ALL_TIME, monthInRange, within, type DateRange } from './lib/range'
import { setSoundEnabled } from './lib/sound'
import type { Analysis, Game } from './lib/types'

/** How many of your newest games get checked without being asked. `checkOrder` adds a few for the log. */
export const FIRST_BATCH = SAMPLE

interface Scan {
  running: boolean
  /** Games finished and planned in this run. */
  done: number
  total: number
  /** Progress through the current game, 0-1. */
  current: number
}

interface State {
  profile: Profile | null
  /** Every game in this browser for this player. */
  library: Game[]
  /** The ones inside the player's chosen dates. Stats, lists and checks use these. */
  games: Game[]
  range: DateRange
  /** When this player began, for the weekly log. Noted the first time they sign in. */
  progress: Progress | null
  accountOpen: boolean
  analyses: ReadonlyMap<string, Analysis>
  loading: 'idle' | 'profile' | 'games'
  /** Months fetched / months that exist, while games stream in. */
  months: { done: number; total: number }
  error: string | null
  /** The engine didn't load, or stopped. Everything being checked waits for `retryEngine`. */
  engineDown: boolean
  /** The engine is taking a long time to download. */
  engineSlow: boolean
  scan: Scan
  soundOn: boolean

  signIn(username: string): Promise<boolean>
  signOut(): void
  /** Remembered per player, in this browser. */
  setRange(range: DateRange): void
  /** For anyone who began on another device. */
  setStarted(day: string): void
  /** The newest weekly update has been opened. */
  markUpdateSeen(): void
  /** Looks for new games if it's been a while. */
  freshen(): void
  /** Checks up to `count` unchecked games, in `checkOrder`. */
  startScan(count: number): Promise<void>
  stopScan(): void
  /** Checks one game right now, ahead of any running scan. */
  analyseNow(id: string, onProgress: (p: number) => void, signal: AbortSignal): Promise<Analysis>
  /** Finds out which of a checked game's best moves were brilliant or great. Saved, so it only happens once. */
  gradeNow(id: string, signal: AbortSignal): Promise<void>
  retryEngine(): void
  toggleSound(): void
}

const PROFILE_KEY = 'chess-tutor:profile'
const SOUND_KEY = 'chess-tutor:sound'
const rangeKey = (user: string) => `chess-tutor:range:${user}`
const progressKey = (user: string) => `chess-tutor:progress:${user}`
/** Coming back after this long, there may be new games. */
const STALE = 30 * 60_000

const read = <T>(key: string, fallback: T): T => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T
  } catch {
    return fallback
  }
}

let pool: EnginePool | undefined
const cores = () => Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1))
const engineDown = () => useStore.setState({ engineDown: true })
const engineSlow = (slow: boolean) => useStore.setState({ engineSlow: slow })
const enginePool = () => (pool ??= new EnginePool(cores(), workerTransport, engineDown, engineSlow))

let session = new AbortController()
let scanning: AbortController | undefined
let scanDone: Promise<void> = Promise.resolve()
/** How many games the running scan still means to check. */
let scanLeft = 0
let loadedAt = 0

const newestFirst = (games: Game[]) => games.toSorted((a, b) => b.end - a.end)
const today = () => dayOf(new Date())
const saveProgress = (user: string, progress: Progress) => {
  localStorage.setItem(progressKey(user), JSON.stringify(progress))
  return progress
}
const rangeFor = (user: string) => ({ ...ALL_TIME, ...read<Partial<DateRange>>(rangeKey(user), ALL_TIME) })

export const useStore = create<State>()((set, get) => {
  const addAnalysis = async (analysis: Analysis) => {
    await db.saveAnalysis(analysis).catch(() => {})
    if (get().profile?.username.toLowerCase() !== analysis.user) return
    set({ analyses: new Map(get().analyses).set(analysis.id, analysis) })
  }

  const setLibrary = (library: Game[]) => set({ library, games: within(library, get().range) })

  /** Newest months first, one request at a time, as chess.com asks. Months outside your dates are left alone. */
  const loadGames = async (user: string, signal: AbortSignal) => {
    const wanted = [get().range, logRange(get().progress!.started)]
    const urls = (await fetchArchives(user, signal)).filter((url) => wanted.some((range) => monthInRange(url, range)))
    set({ months: { done: 0, total: urls.length } })
    const thisMonth = new Date().toISOString().slice(0, 7).replace('-', '/')
    for (const [i, url] of urls.entries()) {
      if (!(await db.monthIsSaved(user, url).catch(() => false))) {
        const month = await fetchMonth(url, user, signal)
        signal.throwIfAborted()
        await db.saveMonth(user, url, month, !url.endsWith(thisMonth)).catch(() => {})
        const known = new Map(get().library.map((g) => [g.id, g]))
        for (const g of month) known.set(g.id, g)
        setLibrary(newestFirst([...known.values()]))
      }
      signal.throwIfAborted()
      set({ months: { done: i + 1, total: urls.length } })
      // Enough on the table to start checking while older months arrive.
      if (get().games.length >= FIRST_BATCH) autoScan()
    }
    if (!get().scan.running) return autoScan()
    // That check began before the older months were here, and they may hold last week's games.
    const run = scanning
    void scanDone.then(() => {
      if (!run?.signal.aborted && !signal.aborted) autoScan()
    })
  }

  const refresh = (user: string, signal: AbortSignal) => {
    loadedAt = Date.now()
    set({ loading: 'games', months: { done: 0, total: 0 } })
    loadGames(user, signal).then(
      () => set({ loading: 'idle' }),
      (error) => {
        if (signal.aborted) return
        set({ loading: 'idle', error: message(error) })
        autoScan()
      },
    )
  }

  const order = () => {
    const { games, library, progress } = get()
    return progress ? checkOrder(games, library, progress.started, today()) : { auto: [], all: [] }
  }
  /** How many still need checking before your report and your weekly log are up to date. */
  const missing = () => order().auto.filter((g) => !get().analyses.has(g.id)).length
  const autoScan = () => {
    const count = missing()
    if (!get().scan.running && count > 0) void get().startScan(count)
  }

  const scanGames = async (count: number) => {
    const abort = (scanning = new AbortController())
    scanLeft = count
    set({ scan: { running: true, done: 0, total: 0, current: 0 } })
    const failed = new Set<string>()
    try {
      const book = await loadBook()
      for (let done = 0; done < count; done++) {
        scanLeft = count - done
        const { analyses } = get()
        const waiting = order().all.filter((g) => !analyses.has(g.id) && !failed.has(g.id))
        const game = waiting[0]
        if (!game) break
        const total = Math.min(count, done + waiting.length)
        set({ scan: { running: true, done, total, current: 0 } })
        try {
          const analysis = await analyseGame(game, enginePool(), book, {
            signal: abort.signal,
            onProgress: (current) => {
              if (!abort.signal.aborted) set({ scan: { running: true, done, total, current } })
            },
          })
          await addAnalysis(analysis)
        } catch (error) {
          if (abort.signal.aborted) throw error
          // One unreadable game shouldn't end the run.
          failed.add(game.id)
        }
      }
    } catch (error) {
      if (!abort.signal.aborted) set({ error: message(error) })
    } finally {
      if (scanning === abort) set({ scan: { running: false, done: 0, total: 0, current: 0 } })
    }
  }

  /** Runs something ahead of the background check, which picks up again afterwards. */
  const first = async <T>(run: () => Promise<T>): Promise<T> => {
    const left = get().scan.running ? scanLeft : 0
    scanning?.abort()
    try {
      return await run()
    } finally {
      // It may still be stopping.
      if (left) void scanDone.then(() => get().startScan(left))
    }
  }

  return {
    profile: read<Profile | null>(PROFILE_KEY, null),
    library: [],
    games: [],
    range: ALL_TIME,
    progress: null,
    accountOpen: false,
    analyses: new Map(),
    // A returning player is signed in again as soon as the page opens.
    loading: read<Profile | null>(PROFILE_KEY, null) ? 'profile' : 'idle',
    months: { done: 0, total: 0 },
    error: null,
    engineDown: false,
    engineSlow: false,
    scan: { running: false, done: 0, total: 0, current: 0 },
    soundOn: read(SOUND_KEY, true),

    async signIn(username) {
      session.abort()
      scanning?.abort()
      session = new AbortController()
      const { signal } = session
      const remembered = get().profile
      const known = remembered?.username.toLowerCase() === username.trim().toLowerCase() ? remembered : null
      set({ loading: 'profile', error: null })
      const show = async (profile: Profile) => {
        const user = profile.username.toLowerCase()
        const [library, analyses] = await Promise.all([
          db.loadGames(user).catch(() => []),
          db.loadAnalyses(user).catch(() => []),
        ])
        signal.throwIfAborted()
        const progress = read<Progress | null>(progressKey(user), null) ?? saveProgress(user, { started: today(), seen: 0 })
        set({ profile, progress, range: rangeFor(user), analyses: new Map(analyses.map((a) => [a.id, a])) })
        setLibrary(newestFirst(library))
      }
      try {
        // What's saved here needn't wait for chess.com.
        if (known) await show(known)
        let profile: Profile
        try {
          profile = await fetchProfile(username, signal)
        } catch (error) {
          // Offline is fine if we already know this player.
          if (!known || (error instanceof ChessComError && error.kind === 'not-found')) throw error
          profile = known
        }
        signal.throwIfAborted()
        localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
        if (known) set({ profile })
        else await show(profile)
        refresh(profile.username.toLowerCase(), signal)
        return true
      } catch (error) {
        if (!signal.aborted) set({ loading: 'idle', error: message(error) })
        return false
      }
    },

    signOut() {
      session.abort()
      scanning?.abort()
      localStorage.removeItem(PROFILE_KEY)
      set({ profile: null, library: [], games: [], range: ALL_TIME, progress: null, accountOpen: false, analyses: new Map(), loading: 'idle', error: null })
    },

    setRange(range) {
      const { profile, range: old, loading, scan, library } = get()
      if (!profile || (range.from === old.from && range.to === old.to)) return
      const user = profile.username.toLowerCase()
      localStorage.setItem(rangeKey(user), JSON.stringify(range))
      set({ range, games: within(library, range) })
      // Still signing in: that will pick up the new dates by itself.
      if (loading === 'profile') return
      session.abort()
      session = new AbortController()
      const { signal } = session
      refresh(user, signal)
      // Drop the game being checked, which may no longer count, and carry on with ones that do.
      const left = scan.running ? scan.total - scan.done : 0
      scanning?.abort()
      void scanDone.then(() => {
        const count = Math.max(left, missing())
        if (!signal.aborted && count > 0) void get().startScan(count)
      })
    },

    setStarted(day) {
      const { profile, progress } = get()
      if (!profile || !progress || day === progress.started || day > today()) return
      const user = profile.username.toLowerCase()
      set({ progress: saveProgress(user, { started: day, seen: finishedWeeks(day, today()) }) })
      if (get().loading === 'profile') return
      session.abort()
      session = new AbortController()
      refresh(user, session.signal)
    },

    markUpdateSeen() {
      const { profile, progress } = get()
      if (!profile || !progress) return
      const seen = finishedWeeks(progress.started, today())
      if (seen > progress.seen) set({ progress: saveProgress(profile.username.toLowerCase(), { ...progress, seen }) })
    },

    freshen() {
      const { profile, loading } = get()
      if (profile && loading === 'idle' && Date.now() - loadedAt > STALE) refresh(profile.username.toLowerCase(), session.signal)
    },

    startScan(count) {
      if (!get().scan.running) scanDone = scanGames(count)
      return scanDone
    },

    stopScan: () => scanning?.abort(),

    async analyseNow(id, onProgress, signal) {
      const ready = get().analyses.get(id)
      if (ready) return ready
      const game = get().library.find((g) => g.id === id)
      if (!game) throw new Error('That game is not loaded.')
      return first(async () => {
        const checked = await analyseGame(game, enginePool(), await loadBook(), { signal, onProgress: (p) => onProgress(p * 0.9) })
        const analysis = { ...checked, others: await lookForOthers(checked, enginePool(), signal) }
        await addAnalysis(analysis)
        return analysis
      })
    },

    async gradeNow(id, signal) {
      const analysis = get().analyses.get(id)
      if (!analysis || analysis.others) return
      await first(async () => addAnalysis({ ...analysis, others: await lookForOthers(analysis, enginePool(), signal) }))
    },

    retryEngine() {
      set({ engineDown: false, engineSlow: false })
      for (const engines of [pool, live]) {
        engines?.reload()
        engines?.restart()
      }
    },

    toggleSound() {
      const soundOn = !get().soundOn
      localStorage.setItem(SOUND_KEY, JSON.stringify(soundOn))
      setSoundEnabled(soundOn)
      set({ soundOn })
    },
  }
})

setSoundEnabled(useStore.getState().soundOn)

/** A week has ended and its update hasn't been opened. */
export const hasUpdate = ({ progress }: State) => !!progress && finishedWeeks(progress.started, today()) > progress.seen

/** A second engine for live questions, so the background scan never makes you wait. */
let live: EnginePool | undefined
export const liveEngine = () => (live ??= new EnginePool(1, workerTransport, engineDown, engineSlow))

const message = (error: unknown) =>
  error instanceof ChessComError ? error.message : 'Something went wrong loading your games. Try again.'
