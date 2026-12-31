import { create } from 'zustand'
import type { Cabinet } from './lib/trophies'

/** Trophies you've won. Saved per player, in this browser. What wins them is in lib/trophies.ts. */
interface Saved {
  won: Cabinet
  /** Won since you last looked in the cabinet. */
  unseen: string[]
}
interface CabinetState extends Saved {
  user: string | null
  /** Won just now, waiting to be announced. */
  news: string[]
  open(user: string | null): void
  add(won: Cabinet, fresh: string[]): void
  announced(ids: string[]): void
  markSeen(): void
}

const key = (user: string) => `chess-tutor:trophies:${user}`

export function savedTrophies(user: string): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(key(user)) ?? 'null') as Saved | null
  } catch {
    return null
  }
}

export const useCabinet = create<CabinetState>()((set, get) => {
  const save = (saved: Saved) => {
    localStorage.setItem(key(get().user!), JSON.stringify(saved))
    set(saved)
  }
  return {
    user: null,
    won: {},
    unseen: [],
    news: [],
    open: (user) => user !== get().user && set({ user, news: [], ...((user && savedTrophies(user)) || { won: {}, unseen: [] }) }),
    add(won, fresh) {
      save({ won, unseen: [...get().unseen, ...fresh] })
      set({ news: [...get().news, ...fresh] })
    },
    announced: (ids) => set({ news: get().news.filter((id) => !ids.includes(id)) }),
    markSeen: () => get().unseen.length && save({ won: get().won, unseen: [] }),
  }
})
