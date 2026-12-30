// Writes tests/fixtures/archive.json: SYNTHETIC games in the shape chess.com returns,
// played by a deliberately weak Stockfish so there are real mistakes to find.
// Used for tests and offline development only. The app never loads it.
import { writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { Engine } from '../src/lib/engine.ts'
import { nodeTransport } from '../tests/support/nodeEngine.ts'

let seed = 7
const random = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
const pick = (xs) => xs[Math.floor(random() * xs.length)]

const STARTS = [
  ['Italian-Game-Two-Knights-Defense', 'e4 e5 Nf3 Nc6 Bc4 Nf6'],
  ['Italian-Game', 'e4 e5 Nf3 Nc6 Bc4 Bc5'],
  ['Scandinavian-Defense-Mieses-Kotrc-Variation', 'e4 d5 exd5 Qxd5'],
  ['Sicilian-Defense-Open-2...Nc6', 'e4 c5 Nf3 Nc6 d4 cxd4'],
  ['Queens-Pawn-Opening-Accelerated-London-System', 'd4 d5 Bf4 Nf6'],
  ['Caro-Kann-Defense-Advance-Variation', 'e4 c6 d4 d5 e5'],
  ['French-Defense-Exchange-Variation', 'e4 e6 d4 d5 exd5 exd5'],
  ['Kings-Pawn-Opening-Wayward-Queen-Attack', 'e4 e5 Qh5'],
]
const RIVALS = ['SampleRook', 'PawnStormer', 'KnightOwl', 'BishopBash', 'Zugzwanger', 'RankAndFile']
const TOTAL = 36

const engine = new Engine(nodeTransport())
const games = []
let rating = 612
for (let n = 0; n < TOTAL; n++) {
  const [slug, moves] = pick(STARTS)
  const chess = new Chess()
  for (const san of moves.split(' ')) chess.move(san)
  const meWhite = n % 2 === 0
  const [base, inc, cls] = n % 6 === 5 ? [180, 2, 'blitz'] : [600, 0, 'rapid']
  let result = null
  while (!chess.isGameOver() && chess.history().length < 130) {
    // Mostly weak engine moves, with the odd random one: roughly how beginners play.
    if (random() < 0.1) {
      chess.move(pick(chess.moves()))
    } else {
      const { best } = await engine.search(chess.fen(), { depth: 4, skill: 1 })
      chess.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] })
    }
    if (chess.history().length > 50 && random() < 0.02) {
      result = pick(['resigned', 'timeout'])
      break
    }
  }
  const plies = chess.history()
  const clocks = [base, base]
  const body = plies
    .map((san, i) => {
      const side = i % 2
      const spend = i < 6 ? random() * 3 : random() < 0.4 ? random() * 3 : random() * (base / 24)
      clocks[side] = Math.max(1.2, clocks[side] - spend + inc)
      const t = clocks[side]
      const clk = `0:${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`
      return `${Math.floor(i / 2) + 1}${side ? '...' : '.'} ${san} {[%clk ${clk}]}`
    })
    .join(' ')

  const loser = chess.turn()
  let white = 'agreed'
  let black = 'agreed'
  if (result || chess.isCheckmate()) {
    const how = result ?? 'checkmated'
    white = loser === 'w' ? how : 'win'
    black = loser === 'b' ? how : 'win'
  } else if (chess.isStalemate()) white = black = 'stalemate'
  else if (chess.isInsufficientMaterial()) white = black = 'insufficient'
  else if (chess.isThreefoldRepetition()) white = black = 'repetition'

  const mine = meWhite ? white : black
  rating += mine === 'win' ? 9 : ['agreed', 'stalemate', 'repetition', 'insufficient'].includes(mine) ? 0 : -8
  const me = { username: 'SamplePlayer', rating, result: mine }
  const them = { username: pick(RIVALS), rating: rating + Math.floor(random() * 80) - 40, result: meWhite ? black : white }
  const eco = `https://www.chess.com/openings/${slug}`
  games.push({
    url: `https://www.chess.com/game/live/${1000 + n}`,
    uuid: `sample-${n}`,
    pgn: `[Event "Live Chess"]\n[Site "Chess.com"]\n[ECOUrl "${eco}"]\n[TimeControl "${base}${inc ? `+${inc}` : ''}"]\n\n${body} ${white === 'win' ? '1-0' : black === 'win' ? '0-1' : '1/2-1/2'}\n`,
    end_time: 1764547200 + n * 68400,
    time_class: cls,
    time_control: `${base}${inc ? `+${inc}` : ''}`,
    rated: true,
    rules: 'chess',
    eco,
    white: meWhite ? me : them,
    black: meWhite ? them : me,
  })
  process.stdout.write('.')
}
engine.close()
writeFileSync(new URL('../tests/fixtures/archive.json', import.meta.url), JSON.stringify({ games }, null, 1))
console.log(`\n${games.length} games`)
