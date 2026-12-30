import { positionKey } from './positionKey'

interface BookData {
  names: string[]
  positions: Record<string, number>
}

export interface Book {
  has(fen: string): boolean
  /** Opening name for exactly this position, if it has one. */
  name(fen: string): { eco: string; name: string } | null
}

export function makeBook(data: BookData): Book {
  return {
    has: (fen) => positionKey(fen) in data.positions,
    name: (fen) => {
      const i = data.positions[positionKey(fen)]
      if (i === undefined || i < 0) return null
      const [eco, name] = data.names[i].split('|')
      return { eco, name }
    },
  }
}

let loading: Promise<Book> | undefined
/** The book is 300 KB, so it only loads when something needs it. */
export const loadBook = () => (loading ??= import('../data/book.json').then((m) => makeBook(m.default as BookData)))
