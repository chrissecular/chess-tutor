import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'
import { join, dirname } from 'node:path'
import type { Transport } from '../../src/lib/engine.ts'

/** The same Stockfish build the browser runs, over stdio. */
export function nodeTransport(): Transport {
  const pkg = dirname(createRequire(import.meta.url).resolve('stockfish/package.json'))
  const child = spawn(process.execPath, [join(pkg, 'bin', 'stockfish-19-lite-single.js')])
  const lines = createInterface({ input: child.stdout })
  return {
    post: (line) => child.stdin.write(line + '\n'),
    listen: (onLine) => lines.on('line', onLine),
    close: () => child.kill(),
  }
}
