import type { Score } from './types'

/** A line-based pipe to a UCI engine: a web worker in the app, a child process in tests. */
export interface Transport {
  post(line: string): void
  listen(onLine: (line: string) => void): void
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

export class Engine {
  #io: Transport
  #ready: Promise<void>
  #onLine: (line: string) => void = () => {}
  #tail: Promise<unknown> = Promise.resolve()
  #multiPv = 1
  #skill = 20

  constructor(io: Transport) {
    this.#io = io
    io.listen((line) => this.#onLine(line))
    this.#ready = this.#until('uciok', 'uci').then(() => {
      io.post('setoption name Hash value 32')
      return this.#until('readyok', 'isready')
    })
  }

  #until(reply: string, command: string): Promise<void> {
    return new Promise((resolve) => {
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
    if (lines !== this.#multiPv) this.#io.post(`setoption name MultiPV value ${(this.#multiPv = lines)}`)
    if (skill !== this.#skill) this.#io.post(`setoption name Skill Level value ${(this.#skill = skill)}`)

    return new Promise<SearchResult>((resolve, reject) => {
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
  const worker = new Worker(new URL('engine/stockfish-19-lite-single.js', document.baseURI))
  return {
    post: (line) => worker.postMessage(line),
    listen: (onLine) => (worker.onmessage = (e) => typeof e.data === 'string' && onLine(e.data)),
    close: () => worker.terminate(),
  }
}

/** Spreads searches over several engines, so a game's positions are checked in parallel. */
export class EnginePool {
  #engines: Engine[]
  #load: number[]
  constructor(size: number, open: () => Transport) {
    this.#engines = Array.from({ length: size }, () => new Engine(open()))
    this.#load = this.#engines.map(() => 0)
  }
  get size() {
    return this.#engines.length
  }
  async search(fen: string, options: SearchOptions): Promise<SearchResult> {
    const i = this.#load.indexOf(Math.min(...this.#load))
    this.#load[i]++
    try {
      return await this.#engines[i].search(fen, options)
    } finally {
      this.#load[i]--
    }
  }
  close() {
    for (const engine of this.#engines) engine.close()
  }
}
