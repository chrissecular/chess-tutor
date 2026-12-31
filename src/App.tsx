import { MotionConfig } from 'motion/react'
import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { AccountPanel } from './components/AccountPanel'
import { PieceDefs } from './components/board/Piece'
import { useRoomWipe } from './components/RoomWipe'
import { Safe } from './components/Safe'
import { TopBar, WorkStrip } from './components/TopBar'
import { useRoute, type Room, type Route } from './router'
import { useStore } from './store'
import Title from './rooms/Title'

const ROOMS: Record<Room, ComponentType<{ route: Route }>> = {
  title: Title,
  today: lazy(() => import('./rooms/Today')),
  report: lazy(() => import('./rooms/Report')),
  progress: lazy(() => import('./rooms/Progress')),
  trophies: lazy(() => import('./rooms/Trophies')),
  games: lazy(() => import('./rooms/Games')),
  review: lazy(() => import('./rooms/Review')),
  won: lazy(() => import('./rooms/Won')),
  finish: lazy(() => import('./rooms/Finish')),
  openings: lazy(() => import('./rooms/Openings')),
  lesson: lazy(() => import('./rooms/Lesson')),
  rematch: lazy(() => import('./rooms/Rematch')),
}

/** Also what notices that you've won one. */
const TrophyNews = lazy(() => import('./components/TrophyNews'))

export function App() {
  const route = useRoute()
  const { shown, wipe } = useRoomWipe(route)
  const Screen = ROOMS[shown.room]
  const signedIn = useStore((s) => !!s.profile)

  // A returning player's games load straight from this browser, then refresh.
  useEffect(() => {
    const { profile, signIn } = useStore.getState()
    if (profile) void signIn(profile.username)
    // Opened from the Home Screen, the page can sleep for days and wake up where it was.
    const wake = () => !document.hidden && useStore.getState().freshen()
    document.addEventListener('visibilitychange', wake)
    return () => document.removeEventListener('visibilitychange', wake)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <PieceDefs />
      <TopBar room={shown.room} route={shown} />
      <WorkStrip room={shown.room} />
      <main>
        <Safe key={shown.room}>
          <Suspense fallback={null}>
            <Screen route={shown} />
          </Suspense>
        </Safe>
      </main>
      <AccountPanel />
      {signedIn && (
        <Safe quiet>
          <Suspense fallback={null}>
            <TrophyNews room={shown.room} />
          </Suspense>
        </Safe>
      )}
      {wipe}
    </MotionConfig>
  )
}
