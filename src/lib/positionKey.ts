/**
 * A short, stable key for a position: board, side to move, castling and en passant,
 * without the move counters. Two 32-bit FNV-1a passes keep collisions negligible
 * for the few thousand positions in the opening book.
 */
export function positionKey(fen: string): string {
  const epd = fen.split(' ', 4).join(' ')
  let a = 0x811c9dc5
  let b = 0x9e3779b9
  for (let i = 0; i < epd.length; i++) {
    const c = epd.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ (c + i), 0x01000193)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36)
}
