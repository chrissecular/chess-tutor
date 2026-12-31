import type { Score } from './types'

/** A line-based pipe to a UCI engine: a web worker in the app, a child process in tests. */
export interface Transport {
  post(line: string): void
  /** `onFail` is for an engine that never loads, or dies: it won't answer again. */
  listen(onLine: (line: string) => void, onFail: () => void): void
  close(): void
}

export interface Line {
  score: Score
  /** Best continuation in UCI notation. */
  pv: string[]
}

export interface SearchResult {
  depth: number
  lines: Line[]
  best: string | null
}

export interface SearchOptions {
  depth?: number
  movetime?: number
  lines?: number
  /** 0-20. Leave out for full strength. */
  skill?: number
  onInfo?: (partial: SearchResult) => void
  signal?: AbortSignal
}

/** The engine didn't load, or it stopped. */
export class EngineError extends Error {
  constructor() {
    super('The chess engine is not running.')
  }
}

export class Engine {
  #io: Transport
  #ready: Promise<void>
  #onLine: (line: string) => void = () => {}
  #dead = false
  /** Lets go of whatever is waiting on the engine right now. */
  #giveUp: (reason: EngineError) => void = () => {}
  #tail: Promise<unknown> = Promise.resolve()
  #multiPv = 1
  #skill = 20
  /** Loaded and answering. Rejects if it never gets there. */
  readonly ready: Promise<void>

  constructor(io: Transport) {
    this.#io = io
    io.listen((line) => this.#onLine(line), () => this.#fail())
    this.#ready = this.#until('uciok', 'uci').then(() => {
      io.post('setoption name Hash value 32')
      return this.#until('readyok', 'isready')
    })
    // Searches see this failure too. Without one waiting, it isn't news.
    this.#ready.catch(() => {})
    this.ready = this.#ready
  }

  #fail() {
    this.#dead = true
    this.#giveUp(new EngineError())
  }

  #until(reply: string, command: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.#dead) return reject(new EngineError())
      this.#giveUp = reject
      this.#onLine = (line) => line.startsWith(reply) && resolve()
      this.#io.post(command)
    })
  }

  /** Searches run one at a time, in the order they were asked for. */
  search(fen: string, options: SearchOptions): Promise<SearchResult> {
    const run = this.#tail.then(() => this.#search(fen, options))
    this.#tail = run.catch(() => {})
    return run
  }

  async #search(fen: string, { depth, movetime, lines = 1, skill = 20, onInfo, signal }: SearchOptions) {
    await this.#ready
    signal?.throwIfAborted()
    if (this.#dead) throw new EngineError()
    if (lines !== this.#multiPv) this.#io.post(`setoption name MultiPV value ${(this.#multiPv = lines)}`)
    if (skill !== this.#skill) this.#io.post(`setoption name Skill Level value ${(this.#skill = skill)}`)

    return new Promise<SearchResult>((resolve, reject) => {
      this.#giveUp = reject
      const result: SearchResult = { depth: 0, lines: [], best: null }
      const stop = () => this.#io.post('stop')
      signal?.addEventListener('abort', stop, { once: true })

      this.#onLine = (line) => {
        if (line.startsWith('info ')) {
          const info = parseInfo(line)
          if (!info) return
          result.lines[info.index] = info.line
          result.depth = info.depth
          if (info.index === 0) onInfo?.({ ...result, lines: [...result.lines] })
        } else if (line.startsWith('bestmove')) {
          signal?.removeEventListener('abort', stop)
          if (signal?.aborted) return reject(signal.reason)
          const best = line.split(' ')[1]
          result.best = best && best !== '(none)' ? best : null
          resolve(result)
        }
      }
      this.#io.post(`position fen ${fen}`)
      this.#io.post(`go${depth ? ` depth ${depth}` : ''}${movetime ? ` movetime ${movetime}` : ''}`)
    })
  }

  close() {
    this.#fail()
    this.#io.close()
  }
}

/** Reads one `info` line. Bound scores are skipped: they are guesses mid-search. */
export function parseInfo(line: string): { index: number; depth: number; line: Line } | null {
  if (/ (upper|lower)bound /.test(line)) return null
  const pv = / pv (.+)$/.exec(line)
  const score = / score (cp|mate) (-?\d+)/.exec(line)
  if (!pv || !score) return null
  return {
    index: +(/ multipv (\d+)/.exec(line)?.[1] ?? 1) - 1,
    depth: +(/ depth (\d+)/.exec(line)?.[1] ?? 0),
    line: { score: { [score[1]]: +score[2] }, pv: pv[1].trim().split(' ') },
  }
}

export function workerTransport(): Transport {
  const at = (path: string) => new URL(path, document.baseURI).href
  // Stockfish reads the address of its .wasm from the hash.
  const worker = new Worker(`${at('engine-worker.js')}#${encodeURIComponent(at('engine/stockfish-19-lite-single.wasm'))}`)
  return {
    post: (line) => worker.postMessage(line),
    listen: (onLine, onFail) => {
      worker.onmessage = (e) => typeof e.data === 'string' && onLine(e.data)
      // Fires if a script can't load, or on any error the engine doesn't catch.
      worker.onerror = onFail
    },
    close: () => worker.terminate(),
  }
}

/** An engine that hasn't loaded after this long is worth mentioning. It's under 2 MB. */
const SLOW = 15_000

/**
 * Spreads searches over several engines, so a game's positions are checked in parallel.
 * If an engine fails, the pool stops and calls `onDown`. Searches aren't lost: they wait for `restart`.
 * `onSlow` says when the engines are taking a long time to load, and again once they have.
 */
export class EnginePool {
  #open: () => Engine[]
  #engines: Engine[]
  #load: number[]
  #onDown: () => void
  #down = false
  #onSlow: (slow: boolean) => void
  #timer: ReturnType<typeof setTimeout> | undefined
  #loaded = false
  #waiting = new Set<() => void>()
  constructor(size: number, open: () => Transport, onDown: () => void = () => {}, onSlow: (slow: boolean) => void = () => {}) {
    this.#open = () => Array.from({ length: size }, () => new Engine(open()))
    this.#onDown = onDown
    this.#onSlow = onSlow
    this.#engines = this.#start()
    this.#load = this.#engines.map(() => 0)
  }
  #start() {
    const engines = this.#open()
    this.#loaded = false
    let late = false
    const settle = () => {
      clearTimeout(timer)
      if (late) this.#onSlow((late = false))
    }
    const timer = (this.#timer = setTimeout(() => this.#onSlow((late = true)), SLOW))
    // One is enough to get on with. A failure is `onDown`'s news.
    Promise.any(engines.map((e) => e.ready)).then(() => ((this.#loaded = true), settle()), settle)
    return engines
  }
  get size() {
    return this.#engines.length
  }
  async search(fen: string, options: SearchOptions): Promise<SearchResult> {
    for (;;) {
      if (this.#down) await this.#restarted(options.signal)
      const engines = this.#engines
      const load = this.#load
      const i = load.indexOf(Math.min(...load))
      load[i]++
      try {
        return await engines[i].search(fen, options)
      } catch (error) {
        if (!(error instanceof EngineError)) throw error
        // The rest of a stopped pool fails too. Only the first one is news.
        if (engines === this.#engines && !this.#down) this.#stop()
      } finally {
        load[i]--
      }
    }
  }
  #stop() {
    this.#down = true
    this.close()
    this.#onDown()
  }
  #restarted(signal?: AbortSignal) {
    return new Promise<void>((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason)
      const cancel = () => {
        this.#waiting.delete(go)
        reject(signal!.reason)
      }
      const go = () => {
        signal?.removeEventListener('abort', cancel)
        resolve()
      }
      signal?.addEventListener('abort', cancel, { once: true })
      this.#waiting.add(go)
    })
  }
  /** Loads the engine again after a failure, and picks up every search that was waiting. */
  restart() {
    if (!this.#down) return
    this.#down = false
    this.#engines = this.#start()
    this.#load = this.#engines.map(() => 0)
    const waiting = [...this.#waiting]
    this.#waiting.clear()
    for (const go of waiting) go()
  }
  /** Gives up on a download that has stalled, and begins it again. Does nothing once an engine is running. */
  reload() {
    if (this.#loaded || this.#down) return
    this.#down = true
    this.close()
    this.restart()
  }
  close() {
    clearTimeout(this.#timer)
    for (const engine of this.#engines) engine.close()
  }
}
