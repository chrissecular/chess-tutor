// Plays every lesson line through Stockfish and flags anything a student shouldn't copy:
// illegal moves, moves that throw away an advantage, and lines that end badly.
// Usage: verify-openings.mjs [depth] [opening id...]
import { Chess } from 'chess.js'
import { OPENINGS } from '../src/data/openings.ts'
import { EnginePool } from '../src/lib/engine.ts'
import { nodeTransport } from '../tests/support/nodeEngine.ts'

const DEPTH = +(process.argv[2] ?? 18)
const ONLY = process.argv.slice(3)
/** Main-line moves the engine docks points for. That is the price of these openings. */
const KNOWN_COSTS = new Set(['kings-gambit f4', 'kings-indian e5'])
const pool = new EnginePool(4, nodeTransport)
const cache = new Map()
const evaluate = (fen) => {
  if (!cache.has(fen)) cache.set(fen, pool.search(fen, { depth: DEPTH }))
  return cache.get(fen)
}
const cp = (s) => (s.mate !== undefined ? Math.sign(s.mate || -1) * 1000 : s.cp)

let problems = 0
const reports = OPENINGS.filter((o) => !ONLY.length || ONLY.includes(o.id)).flatMap((o) =>
  o.lines.map(async (l) => {
    const chess = new Chess()
    const out = []
    let end = 0
    for (const [i, { san, note }] of l.moves.entries()) {
      const fen = chess.fen()
      const turn = chess.turn()
      if (!note) out.push(`  ${san}: no note`)
      let move
      try {
        move = chess.move(san)
      } catch {
        out.push(`  ILLEGAL ${i + 1}. ${san}`)
        break
      }
      const [a, b] = await Promise.all([evaluate(fen), evaluate(chess.fen())])
      const before = cp(a.lines[0].score)
      const after = -cp(b.lines[0].score)
      end = turn === o.side ? after : -after
      const best = new Chess(fen).move({ from: a.best.slice(0, 2), to: a.best.slice(2, 4), promotion: a.best[4] }).san
      if (turn === o.side && before - after > 45 && best !== move.san && !KNOWN_COSTS.has(`${o.id} ${san}`)) {
        out.push(`  ply ${i + 1} ${move.san}: ${before} -> ${after}, engine wants ${best}`)
      }
    }
    if (l.moves.at(-1) && (l.moves.length % 2 === 1) !== (o.side === 'w')) out.push("  doesn't end on the student's move")
    // The King's Indian and King's Gambit really do cost close to a pawn. That's the deal.
    if (end < (['kings-gambit', 'kings-indian'].includes(o.id) ? -110 : -80)) out.push(`  ends at ${end}`)
    problems += out.length
    return `${o.id}/${l.id} (${l.moves.length} plies, ends ${end > 0 ? '+' : ''}${end})\n${out.join('\n')}`
  }),
)
for (const r of reports) console.log((await r).trimEnd())
pool.close()
console.log(problems ? `\n${problems} to look at` : '\nAll lines check out')
