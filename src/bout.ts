import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Bout } from './rooms/useSpar'

interface BoutState {
  /** The strength you last chose. Null until you do, so it follows your rating. */
  level: string | null
  /** The game you were halfway through finishing, in case the phone closes the app. `id` says which, and from where. */
  left: (Bout & { id: string }) | null
}

export const useBout = create<BoutState>()(persist((): BoutState => ({ level: null, left: null }), { name: 'chess-tutor:bout' }))
