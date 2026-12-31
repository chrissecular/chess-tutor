import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { useCabinet } from '../cabinet'
import { watchTrophies } from '../evidence'
import { sound } from '../lib/sound'
import { TROPHIES } from '../lib/trophies'
import { href, type Room } from '../router'
import { TrophyArt } from './TrophyArt'

/** More than this at once get one announcement between them. */
const ONE_BY_ONE = 2
const HOLD = 7000
/** Rooms it would get in the way of. It waits until you leave the board. */
const BUSY = new Set<Room>(['title', 'review', 'finish', 'lesson', 'rematch'])

/** Says so when you win a trophy, whichever room you're in. */
export default function TrophyNews({ room }: { room: Room }) {
  const news = useCabinet((s) => s.news)
  const announced = useCabinet((s) => s.announced)
  useEffect(watchTrophies, [])

  const many = news.length > ONE_BY_ONE
  const trophy = TROPHIES.find((t) => t.id === news[0])
  const showing = BUSY.has(room) || !trophy ? null : many ? 'many' : trophy.id
  // In the cabinet a whole haul speaks for itself.
  const plain = room === 'trophies' && many
  useEffect(() => {
    if (plain) announced(news)
  }, [plain, news, announced])

  // On phones it comes up from the tabs, clear of the heading.
  const away = matchMedia('(max-width: 900px) and (orientation: portrait)').matches ? 160 : -140

  const done = () => announced(many ? news : news.slice(0, 1))
  useEffect(() => {
    if (!showing || plain) return
    sound.win()
    const timer = setTimeout(() => {
      const { news } = useCabinet.getState()
      announced(showing === 'many' ? news : [showing])
    }, HOLD)
    return () => clearTimeout(timer)
  }, [showing, plain, announced])

  return (
    <div className="trophy-news" role="status">
      <AnimatePresence mode="wait">
        {showing && !plain && trophy && (
          <motion.div
            key={showing}
            className="trophy-toast slab"
            initial={{ y: away, rotate: -4 }}
            animate={{ y: 0, rotate: 0 }}
            exit={{ y: away, transition: { duration: 0.18, ease: 'easeIn' } }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
          >
            <a href={href.trophies(many ? undefined : trophy.id)} onClick={done}>
              <TrophyArt trophy={trophy} />
              <span>
                <small>{many ? 'Look what you’ve won' : 'Trophy won'}</small>
                <strong className="display">{many ? `${news.length} trophies` : trophy.name}</strong>
              </span>
            </a>
            <button type="button" aria-label="Dismiss" onClick={done}>
              <svg viewBox="0 0 24 24" width="18" aria-hidden>
                <path d="m5 5 14 14M19 5 5 19" stroke="currentColor" strokeWidth="3.5" />
              </svg>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
