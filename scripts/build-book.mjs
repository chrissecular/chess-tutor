// Builds src/data/book.json from the lichess-org/chess-openings dataset (CC0).
// Every position on the way into a named opening counts as "book".
import { writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { positionKey } from '../src/lib/positionKey.ts'

const names = []
const nameIndex = new Map()
const positions = {}
let lines = 0

for (const volume of 'abcde') {
  const url = `https://raw.githubusercontent.com/lichess-org/chess-openings/master/${volume}.tsv`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  const rows = (await res.text()).trim().split('\n').slice(1)
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t')
    const label = `${eco}|${name}`
    if (!nameIndex.has(label)) nameIndex.set(label, names.push(label) - 1)
    const chess = new Chess()
    const sans = pgn.split(/\s+/).filter((t) => !/^\d+\.+$/.test(t))
    sans.forEach((san, i) => {
      chess.move(san)
      const key = positionKey(chess.fen())
      if (i === sans.length - 1) positions[key] = nameIndex.get(label)
      else positions[key] ??= -1
    })
    lines++
  }
}

writeFileSync(new URL('../src/data/book.json', import.meta.url), JSON.stringify({ names, positions }))
console.log(`${lines} lines, ${names.length} names, ${Object.keys(positions).length} positions`)
