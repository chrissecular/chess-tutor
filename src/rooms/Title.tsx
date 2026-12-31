import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
import { HomeScreenCard } from '../components/HomeScreenGuide'
import { Safe } from '../components/Safe'
import { go, href, type Route } from '../router'
import { hasUpdate, useStore } from '../store'
import './title.css'

const TitleScene = lazy(() => import('../components/three/TitleScene'))

export default function Title(_: { route: Route }) {
  const { profile, signIn, loading, error } = useStore()
  const [name, setName] = useState(profile?.username ?? '')
  const [dive, setDive] = useState(false)
  const busy = loading === 'profile'

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!name.trim()) return document.getElementById('username')?.focus()
    const same = profile?.username.toLowerCase() === name.trim().toLowerCase() && useStore.getState().library.length
    if (same || (await signIn(name))) {
      setDive(true)
      // Once a week, there's an update to open first.
      const to = hasUpdate(useStore.getState()) ? href.progress : href.report
      setTimeout(() => go(to), 420)
    }
  }

  return (
    <div className="title-room">
      <div className="title-dots halftone" aria-hidden />
      <StretchType />
      <div className="title-stage">
        <Safe quiet>
          <Suspense fallback={null}>
            <TitleScene dive={dive} />
          </Suspense>
        </Safe>
      </div>
      <div className="title-panel">
        <form onSubmit={submit} className="slab entry">
          <p className="pitch">Let’s go through your chess.com games, find what keeps going wrong, and fix it.</p>
          <label htmlFor="username">Your chess.com username</label>
          <div className="entry-row">
            <input
              id="username"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={50}
              aria-invalid={!!error}
              aria-describedby={error ? 'entry-error' : undefined}
            />
            <button className="btn yellow" disabled={busy}>
              {busy ? 'Looking you up' : 'Review my games'}
            </button>
          </div>
          {error && (
            <p id="entry-error" role="alert">
              {error}
            </p>
          )}
        </form>
        <a className="skip" href={href.openings}>
          Or go straight to learning openings
        </a>
        <HomeScreenCard />
      </div>
    </div>
  )
}

/**
 * The wordmark breathes with the pointer: letters near it widen, the rest give way,
 * and the line always keeps its full width.
 */
function StretchType() {
  const root = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lines = [...root.current!.querySelectorAll<HTMLElement>('.stretch-line')].map((line) => {
      const letters = [...line.children] as HTMLElement[]
      return { letters, width: letters.map(() => 100) }
    })
    // The average width that makes a line fill its container at this screen size.
    let average = 100
    const measure = () => {
      const natural = Math.max(
        ...lines.map(({ letters }) => {
          for (const el of letters) el.style.fontStretch = '100%'
          return letters.reduce((sum, el) => sum + el.offsetWidth, 0)
        }),
      )
      average = Math.min(122, Math.max(60, (100 * root.current!.offsetWidth) / natural - 6))
    }
    measure()
    void document.fonts.ready.then(() => root.current && measure())
    addEventListener('resize', measure)
    let pointer: number | null = null
    let frame = 0
    const start = performance.now()
    const onMove = (e: PointerEvent) => (pointer = e.clientX / innerWidth)
    addEventListener('pointermove', onMove)
    const tick = (now: number) => {
      const t = (now - start) / 1000
      lines.forEach(({ letters, width }, l) => {
        const n = letters.length
        // With no pointer yet, a slow wave does the pointer's job.
        const focus = (pointer ?? 0.5 + Math.sin(t * 0.9 + l * 1.7) * 0.45) * 1.35
        const pull = letters.map((_, i) => Math.exp(-(((i + 0.5) / n - focus) ** 2) / 0.045))
        const sum = pull.reduce((a, b) => a + b, 0)
        letters.forEach((el, i) => {
          const target = average * (0.72 + (pull[i] / Math.max(sum, 0.6)) * n * 0.28)
          width[i] += (Math.min(150, target) - width[i]) * 0.09
          el.style.fontStretch = `${width[i].toFixed(1)}%`
        })
      })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', onMove)
      removeEventListener('resize', measure)
    }
  }, [])
  return (
    <h1 ref={root} className="display wordmark" aria-label="Chess Tutor">
      {['CHESS', 'TUTOR'].map((word) => (
        <span className="stretch-line" key={word} aria-hidden>
          {[...word].map((ch, i) => (
            <span key={i} style={{ animationDelay: `${0.05 * i}s` }}>
              {ch}
            </span>
          ))}
        </span>
      ))}
    </h1>
  )
}
