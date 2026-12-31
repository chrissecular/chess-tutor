import { MotionConfig } from 'motion/react'
import { lazy, Suspense, useEffect, type ComponentType } from 'react'
import { AccountPanel } from './components/AccountPanel'
import { PieceDefs } from './components/board/Piece'
import { useRoomWipe } from './components/RoomWipe'
import { TopBar, WorkStrip } from './components/TopBar'
import { useRoute, type Room, type Route } from './router'
import { useStore } from './store'
import Title from './rooms/Title'

const ROOMS: Record<Room, ComponentType<{ route: Route }>> = {
  title: Title,
  report: lazy(() => import('./rooms/Report')),
  games: lazy(() => import('./rooms/Games')),
  review: lazy(() => import('./rooms/Review')),
  openings: lazy(() => import('./rooms/Openings')),
  lesson: lazy(() => import('./rooms/Lesson')),
  rematch: lazy(() => import('./rooms/Rematch')),
}

export function App() {
  const route = useRoute()
  const { shown, wipe } = useRoomWipe(route)
  const Screen = ROOMS[shown.room]

  // A returning player's games load straight from this browser, then refresh.
  useEffect(() => {
    const { profile, signIn } = useStore.getState()
    if (profile) void signIn(profile.username)
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <PieceDefs />
      <TopBar room={shown.room} />
      <WorkStrip room={shown.room} />
      <main>
        <Suspense fallback={null}>
          <Screen route={shown} />
        </Suspense>
      </main>
      <AccountPanel />
      {wipe}
    </MotionConfig>
  )
}
