// Copies the Stockfish build the browser runs into public/engine.
// It stays out of git: it is a GPL-3.0 binary that npm already hosts.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = dirname(createRequire(import.meta.url).resolve('stockfish/package.json'))
const out = join(root, 'public', 'engine')

mkdirSync(out, { recursive: true })
for (const ext of ['js', 'wasm']) {
  // The .js loads the .wasm that sits beside it under the same name.
  copyFileSync(join(pkg, 'bin', `stockfish-19-lite-single.${ext}`), join(out, `stockfish-19-lite-single.${ext}`))
}
copyFileSync(join(pkg, 'Copying.txt'), join(out, 'COPYING.txt'))
