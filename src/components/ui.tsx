import { AnimatePresence, animate, motion, useInView } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import './ui.css'

/** A headline that arrives as a punch: letters land wide, then snap to their width. */
export function Punch({
  children,
  as: Tag = 'h1',
  className = '',
  width = 78,
  delay = 0,
}: {
  children: string
  as?: 'h1' | 'h2' | 'h3' | 'p'
  className?: string
  /** Resting width of the type, 50-150. */
  width?: number
  delay?: number
}) {
  return (
    <Tag className={`display punch ${className}`} aria-label={children} style={{ '--rest': `${width}%` } as CSSProperties}>
      {children.split(' ').map((word, w) => (
        <span className="punch-word" key={w} aria-hidden style={{ animationDelay: `${delay + w * 0.07}s` }}>
          {word}
        </span>
      ))}
    </Tag>
  )
}

/** Counts up when it scrolls into view. */
export function Count({ to, digits = 0, suffix = '' }: { to: number; digits?: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const seen = useInView(ref, { once: true })
  const from = useRef(0)
  const text = (v: number) => v.toFixed(digits) + suffix
  useEffect(() => {
    if (!seen) return
    const run = animate(from.current, to, {
      duration: 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        from.current = v
        if (ref.current) ref.current.textContent = text(v)
      },
    })
    return () => run.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, to])
  return <span ref={ref}>{text(0)}</span>
}

export interface SlamMessage {
  id: number
  text: string
  sub?: string
  tone: 'blunder' | 'mistake' | 'good' | 'yellow'
}

/** The full-width hit: a slanted band crosses the stage and the word lands on it. */
export function Slam({ message }: { message: SlamMessage | null }) {
  return (
    <div className="slam-layer" aria-live="polite">
      <AnimatePresence>
        {message && (
          <motion.div
            key={message.id}
            className="slam"
            data-tone={message.tone}
            initial={{ clipPath: 'inset(0 100% 0 0)' }}
            animate={{ clipPath: 'inset(-40% 0% -40% 0)' }}
            exit={{ clipPath: 'inset(-40% 0 -40% 100%)' }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <motion.strong
              className="display"
              initial={{ scale: 2.6, fontStretch: '150%' }}
              animate={{ scale: 1, fontStretch: '62%' }}
              transition={{ type: 'spring', stiffness: 600, damping: 26, delay: 0.05 }}
            >
              {message.text}
            </motion.strong>
            {message.sub && <span>{message.sub}</span>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Shows a slam for a moment. `hit` can be called again mid-animation. */
export function useSlam() {
  const [message, setMessage] = useState<SlamMessage | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const hit = useRef((m: Omit<SlamMessage, 'id'>, hold = 850) => {
    clearTimeout(timer.current)
    setMessage({ ...m, id: Date.now() })
    timer.current = setTimeout(() => setMessage(null), hold)
  })
  return { message, hit: hit.current }
}

export interface Fighter {
  name: string
  rating: number
  chance: number
  clock?: number | null
  you?: boolean
}

const clockText = (s: number) =>
  s >= 3600
    ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
    : `${Math.floor(s / 60)}:${(s < 20 ? s.toFixed(1) : String(Math.floor(s % 60))).padStart(s < 20 ? 4 : 2, '0')}`

/** Win chance as two health bars. What you just lost lingers for a beat before it drains. */
export function HealthBars({ left, right, round }: { left: Fighter; right: Fighter; round: string }) {
  return (
    <div className="health">
      <HealthBar fighter={left} side="left" />
      <div className="round display" aria-label={`Move ${round}`}>
        {round}
      </div>
      <HealthBar fighter={right} side="right" />
    </div>
  )
}

function HealthBar({ fighter, side }: { fighter: Fighter; side: 'left' | 'right' }) {
  const chance = Math.round(fighter.chance)
  return (
    <div className="hp" data-side={side} data-low={chance < 25 || undefined}>
      <div
        className="hp-bar"
        role="meter"
        aria-valuenow={chance}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${fighter.name}: win chance`}
        style={{ '--hp': fighter.chance / 100 } as CSSProperties}
      >
        <i className="hp-trail" />
        <i className="hp-fill" />
        <b className="hp-num display">{chance}%</b>
      </div>
      <div className="hp-plate">
        <strong>{fighter.you ? `${fighter.name} (you)` : fighter.name}</strong>
        <span>{fighter.rating}</span>
        {fighter.clock != null && (
          <time data-low={fighter.clock < 30 || undefined}>{clockText(fighter.clock)}</time>
        )}
      </div>
    </div>
  )
}

/** Five slanted pips. */
export function Pips({ value, label }: { value: number; label: string }) {
  return (
    <div className="pips" role="img" aria-label={`${label}: ${value} out of 5`}>
      <span>{label}</span>
      <i>
        {[1, 2, 3, 4, 5].map((n) => (
          <b key={n} data-on={n <= value || undefined} style={{ transitionDelay: `${n * 40}ms` }} />
        ))}
      </i>
    </div>
  )
}

export function Notice({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="notice">
      <Punch as="h1" width={70}>
        {title}
      </Punch>
      <p>{children}</p>
      {action}
    </section>
  )
}
