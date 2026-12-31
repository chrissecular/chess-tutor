import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { savedTrophies, useCabinet } from './cabinet'
import { dayOf } from './lib/progress'
import { collect, standings, type Standing } from './lib/trophies'
import { useStore } from './store'
import { beaten, useTraining } from './training'

type Player = Pick<ReturnType<typeof useStore.getState>, 'library' | 'analyses' | 'progress'>
type Practised = ReturnType<typeof useTraining.getState>

const judge = ({ library, analyses, progress }: Player, training: Practised): Standing[] => {
  const today = dayOf(new Date())
  return standings({
    library,
    analyses,
    training: { ...training, beaten: beaten(training.rematches) },
    started: progress?.started ?? today,
    today,
  })
}

/** How you stand on every trophy, won or not. */
export function useStandings(): Standing[] {
  const player = useStore(useShallow(({ library, analyses, progress }) => ({ library, analyses, progress })))
  const training = useTraining()
  return useMemo(() => judge(player, training), [player, training])
}

function award() {
  const { profile, loading, ...player } = useStore.getState()
  const user = profile?.username.toLowerCase() ?? null
  const cabinet = useCabinet.getState()
  cabinet.open(user)
  // Games arrive newest first. Until they're all here, your "first win" would only be the oldest one so far.
  if (!user || !player.progress || loading !== 'idle') return
  const saved = savedTrophies(user)?.won ?? null
  const { cabinet: won, fresh } = collect(saved, judge(player, useTraining.getState()), Date.now() / 1000)
  if (JSON.stringify(won) !== JSON.stringify(saved)) cabinet.add(won, fresh)
}

/** Looks for newly won trophies whenever something they depend on changes. */
export function watchTrophies(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const soon = () => {
    clearTimeout(timer)
    // Long enough for the move that won it to have its own moment first.
    timer = setTimeout(award, 700)
  }
  useCabinet.getState().open(useStore.getState().profile?.username.toLowerCase() ?? null)
  soon()
  const stop = [
    useStore.subscribe((s, was) => {
      const same = s.library === was.library && s.analyses === was.analyses && s.progress === was.progress && s.loading === was.loading && s.profile === was.profile
      if (!same) soon()
    }),
    useTraining.subscribe(soon),
  ]
  return () => {
    clearTimeout(timer)
    for (const off of stop) off()
  }
}
