import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'

export interface FxHandle {
  /** Throws shards from a point given in board fractions (0-1). */
  burst(x: number, y: number, colors: string[], power?: number): void
}

interface Shard {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
  angle: number
  size: number
  life: number
  color: string
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Paper-cut shards on a canvas that overhangs the board. Idle unless something is flying. */
export function Fx({ ref }: { ref: Ref<FxHandle> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const shards = useRef<Shard[]>([])
  const frame = useRef(0)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  useImperativeHandle(ref, () => {
    const tick = () => {
      const el = canvas.current
      const g = el?.getContext('2d')
      if (!el || !g) return
      g.clearRect(0, 0, el.width, el.height)
      shards.current = shards.current.filter((s) => s.life > 0)
      for (const s of shards.current) {
        s.x += s.vx
        s.y += s.vy
        s.vy += 0.0011
        s.vx *= 0.985
        s.angle += s.spin
        s.life -= 0.022
        const px = s.size * el.width * Math.min(1, s.life * 2)
        g.save()
        g.translate(s.x * el.width, s.y * el.height)
        g.rotate(s.angle)
        g.fillStyle = s.color
        g.beginPath()
        g.moveTo(-px, -px * 0.6)
        g.lineTo(px, -px * 0.2)
        g.lineTo(px * 0.3, px * 0.8)
        g.fill()
        g.restore()
      }
      if (shards.current.length) frame.current = requestAnimationFrame(tick)
    }
    return {
      burst(x, y, colors, power = 1) {
        const el = canvas.current
        if (!el || calm()) return
        const dpr = Math.min(2, devicePixelRatio)
        el.width = el.clientWidth * dpr
        el.height = el.clientHeight * dpr
        // The canvas is 1.4x the board, centred on it.
        const at = (v: number) => (v + 0.2) / 1.4
        for (let i = 0; i < 22 * power; i++) {
          const angle = Math.random() * Math.PI * 2
          const speed = (0.004 + Math.random() * 0.014) * Math.sqrt(power)
          shards.current.push({
            x: at(x),
            y: at(y),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.007,
            spin: (Math.random() - 0.5) * 0.5,
            angle,
            size: 0.007 + Math.random() * 0.014,
            life: 0.7 + Math.random() * 0.5,
            color: colors[i % colors.length],
          })
        }
        cancelAnimationFrame(frame.current)
        frame.current = requestAnimationFrame(tick)
      },
    }
  }, [])

  return <canvas ref={canvas} className="board-fx" aria-hidden />
}
