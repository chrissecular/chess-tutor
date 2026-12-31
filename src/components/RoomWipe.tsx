import { useCallback, useEffect, useRef, useState } from 'react'
import { sound } from '../lib/sound'
import type { Room, Route } from '../router'
import './ui.css'

const COLOR: Record<Room, string> = {
  title: '#ffc800',
  today: '#ffc800',
  report: '#fff8e6',
  progress: '#fff8e6',
  trophies: '#17120f',
  games: '#fff8e6',
  review: '#17120f',
  won: '#17120f',
  finish: '#17120f',
  openings: '#1f3fff',
  lesson: '#1f3fff',
  rematch: '#f2311f',
}
const COVER = 380
const REVEAL = 420

/**
 * Rooms change behind a chessboard: one colour of squares lands, then the other,
 * then they lift off the new room. Returns the route that should be on screen.
 */
export function useRoomWipe(target: Route) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [shown, setShown] = useState(target)
  const frame = useRef(0)
  if (shown !== target && shown.room === target.room) setShown(target)

  const play = useCallback((color: string, duration: number, cover: boolean) => {
    return new Promise<void>((resolve) => {
      const el = canvas.current!
      const g = el.getContext('2d')!
      const w = (el.width = innerWidth)
      const h = (el.height = innerHeight)
      const size = Math.max(w, h) / 10
      const cols = Math.ceil(w / size)
      const rows = Math.ceil(h / size)
      el.style.display = 'block'
      const start = performance.now()
      const draw = (now: number) => {
        const t = Math.min(1, (now - start) / duration)
        g.clearRect(0, 0, w, h)
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const odd = (r + c) % 2
            // A diagonal sweep, with the second colour half a beat behind.
            const delay = ((c / cols + r / rows) / 2) * 0.45 + odd * 0.2
            const local = Math.min(1, Math.max(0, (t - delay) / 0.35))
            const scale = cover ? 1 - (1 - local) ** 3 : 1 - local ** 2
            if (scale <= 0) continue
            const s = size * scale + (scale > 0.98 ? 1 : 0)
            g.fillStyle = odd ? '#17120f' : color
            g.fillRect(c * size + (size - s) / 2, r * size + (size - s) / 2, s, s)
          }
        }
        if (t < 1) frame.current = requestAnimationFrame(draw)
        else {
          if (!cover) el.style.display = 'none'
          resolve()
        }
      }
      frame.current = requestAnimationFrame(draw)
    })
  }, [])

  useEffect(() => {
    if (shown.room === target.room) return
    const swap = () => {
      setShown(target)
      scrollTo(0, 0)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return swap()
    let live = true
    // Near-black on near-black would hide the pattern, so the dark rooms arrive in yellow.
    const color = COLOR[target.room] === '#17120f' ? '#ffc800' : COLOR[target.room]
    sound.wipe()
    void play(color, COVER, true).then(() => {
      if (!live) return
      swap()
      requestAnimationFrame(() => void play(color, REVEAL, false))
    })
    return () => {
      live = false
    }
  }, [target, shown.room, play])

  useEffect(() => {
    document.body.dataset.room = shown.room
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', COLOR[shown.room])
  }, [shown.room])

  return { shown, wipe: <canvas ref={canvas} className="wipe" aria-hidden /> }
}
