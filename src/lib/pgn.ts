export interface ParsedPgn {
  headers: Record<string, string>
  sans: string[]
  /** Seconds left after each ply, from [%clk] comments. */
  clocks: (number | null)[]
}

/** Reads the main line of a PGN. Variations and glyphs are skipped, clocks are kept. */
export function parsePgn(pgn: string): ParsedPgn {
  const headers: Record<string, string> = {}
  const body = pgn.replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, key, value) => {
    headers[key] = value.replace(/\\(.)/g, '$1')
    return ''
  })

  const sans: string[] = []
  const clocks: (number | null)[] = []
  let depth = 0
  for (const [token] of body.matchAll(/\{[^}]*\}|;[^\n]*|[()]|[^\s(){};]+/g)) {
    if (token === '(') depth++
    else if (token === ')') depth--
    else if (depth > 0) continue
    else if (token[0] === '{') {
      const clk = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(token)
      if (clk && sans.length) clocks[sans.length - 1] = +clk[1] * 3600 + +clk[2] * 60 + +clk[3]
    } else if (token[0] === ';' || token[0] === '$') continue
    else if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(token)) continue
    else {
      const san = token.replace(/^\d+\.+/, '').replace(/[!?]+$/, '')
      if (!san) continue
      sans.push(san)
      clocks.push(null)
    }
  }
  return { headers, sans, clocks }
}

/** "180+2" -> base 180, increment 2. Daily games ("1/86400") have no usable clock. */
export function parseTimeControl(tc: string): { base: number; increment: number } | null {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(tc)
  return m ? { base: +m[1], increment: +(m[2] ?? 0) } : null
}

/** "180+2" -> "3 | 2", "600" -> "10 min", the way chess.com labels them. */
export function timeControlLabel(tc: string): string {
  const parsed = parseTimeControl(tc)
  if (!parsed) return 'Daily'
  const { base, increment } = parsed
  const minutes = base < 60 ? `${base} sec` : `${+(base / 60).toFixed(1)}`
  if (increment) return `${minutes} | ${increment}`
  return base < 60 ? minutes : `${minutes} min`
}
