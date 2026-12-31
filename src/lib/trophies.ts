import { OPENINGS } from '../data/openings'
import { buildLog, dayOf, ENOUGH, habits, previous, SAMPLE, weekOf, type Entry, type Practice } from './progress'
import { midnight } from './range'
import type { Analysis, Game } from './types'

export type Metal = 'bronze' | 'silver' | 'gold'
export type Form = 'cup' | 'figure' | 'medal' | 'shield' | 'belt'
/** The picture on it. Each one is drawn in components/TrophyArt.tsx. */
export type Emblem =
  | 'pawn' | 'rook' | 'knight' | 'king' | 'fallen' | 'board' | 'eye' | 'clover' | 'hat' | 'hand' | 'ten' | 'plusone' | 'hash'
  | 'bolt' | 'hourglass' | 'sword' | 'slingshot' | 'stopwatch' | 'disguise' | 'tower' | 'owl' | 'bread' | 'bubble' | 'lift'
  | 'peak' | 'thousand' | 'fifteen' | 'cookie' | 'fish' | 'duck' | 'horseshoe' | 'ghost' | 'book' | 'replay' | 'clapper'
  | 'candy' | 'glove' | 'burger' | 'gem' | 'elephant' | 'mic' | 'bulb' | 'nib' | 'cap' | 'apple' | 'boot' | 'chair' | 'dumbbell'

export const SHELVES = [
  { id: 'ring', name: 'In the ring', what: 'For turning up, and for winning.' },
  { id: 'finish', name: 'Finishing moves', what: 'For how a game ended, or how it got there.' },
  { id: 'clean', name: 'Clean fighting', what: 'For good moves, found when your games are checked.' },
  { id: 'ladder', name: 'Up the ladder', what: 'For rated games, at any speed.' },
  { id: 'dojo', name: 'Training montage', what: 'For the work you do in Rematch and Openings.' },
  { id: 'long', name: 'The long game', what: 'For getting better, week after week.' },
] as const
export type ShelfId = (typeof SHELVES)[number]['id']

/** Something that happened. `at` is in Unix seconds, or null where nothing wrote down when. */
export interface Moment {
  at: number | null
  game?: string
}
type Scored = Moment & { value: number }

export interface Trophy {
  id: string
  name: string
  shelf: ShelfId
  metal: Metal
  form: Form
  emblem: Emblem
  /** What it takes. */
  how: string
  /** Said once it's yours. */
  cheer: string
  need: number
  /** Where the bar towards it begins, if not at nothing. Nobody plays at 0% accuracy. */
  from?: number
  /** How far along you are, for the ones that build up. */
  sofar?: (have: number) => string
  /** The room to go and win it in, for the ones won here and not on chess.com. */
  where?: 'games' | 'rematch' | 'openings'
  rule: { each(f: Facts): Moment[] } | { best(f: Facts): Scored[] }
}

export interface Training {
  drills: Record<string, number>
  learned: Record<string, true>
  bestStreak: number
  practice: Record<string, Practice>
  /** Positions you've beaten: how many times running, and when you last did, in Unix seconds. */
  beaten: { times: number; at: number }[]
}

export interface Evidence {
  /** Newest first, as everywhere else. */
  library: Game[]
  analyses: ReadonlyMap<string, Analysis>
  training: Training
  started: string
  today: string
}

const moment = (g: Game): Moment => ({ at: g.end, game: g.id })
const mine = (g: Game) => (g.me === 'w' ? g.white : g.black).rating
const theirs = (g: Game) => (g.me === 'w' ? g.black : g.white).rating
const moves = (g: Game) => Math.ceil(g.sans.length / 2)
const isMine = (g: Game, ply: number) => (ply % 2 === 0) === (g.me === 'w')
const mated = (g: Game) => g.outcome === 'win' && g.how === 'checkmated'
/** The move that ended it, when that was checkmate. */
const mate = (g: Game) => (mated(g) ? (g.sans.at(-1) ?? '') : '')
/** Long enough for its accuracy to mean something. */
const PROPER = 20

/** Everything the rules look at, worked out once. Oldest first from here on. */
function gather({ library, analyses, training, started, today }: Evidence) {
  const games = library.toSorted((a, b) => a.end - b.end)
  const wins = games.filter((g) => g.outcome === 'win')

  let run = 0
  const streaks = games.map((g): Scored => ({ ...moment(g), value: (run = g.outcome === 'win' ? run + 1 : 0) }))

  const perDay = new Map<string, number>()
  const days = games.map((g): Scored => {
    const day = dayOf(new Date(g.end * 1000))
    perDay.set(day, (perDay.get(day) ?? 0) + 1)
    return { ...moment(g), value: perDay.get(day)! }
  })

  const lowest = new Map<string, number>()
  const rated = games.filter((g) => g.rated)
  const climbs = rated.map((g): Scored => {
    const low = Math.min(lowest.get(g.timeClass) ?? Infinity, mine(g))
    lowest.set(g.timeClass, low)
    return { ...moment(g), value: mine(g) - low }
  })

  // Weeks run from the day you started, like the log's, and carry on back before it.
  let last = -Infinity
  let weeks = 0
  const regular = games.map((g): Scored => {
    const week = weekOf(started, dayOf(new Date(g.end * 1000)))
    if (week !== last) weeks = week === last + 1 ? weeks + 1 : 1
    last = week
    return { ...moment(g), value: weeks }
  })

  const checked = games.flatMap((game) => {
    const analysis = analyses.get(game.id)
    return analysis ? [{ game, analysis }] : []
  })

  return {
    games, wins, streaks, days, rated, climbs, regular, checked, training,
    beaten: training.beaten.toSorted((a, b) => a.at - b.at),
    log: buildLog(library, analyses, training.practice, started, today),
  }
}
type Facts = ReturnType<typeof gather>

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`
const outOf = (need: number, many: string) => (have: number) => `${have.toLocaleString()} of ${need.toLocaleString()} ${many}`
const undated = (n: number): Moment[] => Array.from({ length: n }, () => ({ at: null }))

const blunders = (game: Game, { moves }: Analysis) => moves.filter((m) => m.color === game.me && m.cls === 'blunder').length
const clean = (f: Facts) => f.checked.filter(({ game, analysis }) => moves(game) >= PROPER && !blunders(game, analysis)).map((c) => c.game)
const accuracy = (f: Facts) =>
  f.checked.filter(({ game }) => moves(game) >= PROPER).map(({ game, analysis }): Scored => ({ ...moment(game), value: Math.floor(analysis.accuracy[game.me]) }))

/** The last second of a week that's over. */
const weekEnd = (e: Entry): number | null => (e.dates && !e.live ? midnight(e.dates.to, 1).getTime() / 1000 - 1 : null)
/** Enough of the week has been checked that more checking won't change the answer much. */
const settled = (e: Entry) => e.insights.checked >= Math.max(ENOUGH, Math.min(SAMPLE, e.insights.total.games))

const LINES = OPENINGS.flatMap((o) => o.lines.map((l) => `${o.id}/${l.id}`))

/**
 * An en passant capture lands behind a pawn that has just arrived beside it. Whether that pawn
 * jumped or not, the square it's taken on was empty, so no other pawn capture looks like this.
 */
function enPassant(g: Game): boolean {
  return g.sans.some((san, ply) => {
    const took = ply > 0 && isMine(g, ply) && /^[a-h]x([a-h])([36])[+#]?$/.exec(san)
    if (!took) return false
    const [, file, rank] = took
    return g.sans[ply - 1].replace(/[+#]$/, '') === `${file}${rank === '6' ? 5 : 4}`
  })
}

/** Seconds you had left after your last move. */
function timeLeft(g: Game): number {
  if (g.timeClass === 'daily') return Infinity
  const ply = g.clocks.findLastIndex((_, i) => isMine(g, i))
  return g.clocks[ply] ?? Infinity
}

export const TROPHIES: Trophy[] = [
  // In the ring
  {
    id: 'new-challenger', name: 'A New Challenger', shelf: 'ring', metal: 'bronze', form: 'figure', emblem: 'pawn', need: 1,
    how: 'Play your first game.', cheer: 'Everybody starts as a pawn.',
    rule: { each: (f) => f.games.map(moment) },
  },
  {
    id: 'board-already', name: 'Board Already?', shelf: 'ring', metal: 'bronze', form: 'shield', emblem: 'board', need: 50,
    how: 'Play 50 games.', cheer: 'Clearly not.', sofar: outOf(50, 'games'),
    rule: { each: (f) => f.games.map(moment) },
  },
  {
    id: 'rook-n-roll', name: 'Rook ’n’ Roll', shelf: 'ring', metal: 'silver', form: 'figure', emblem: 'rook', need: 250,
    how: 'Play 250 games.', cheer: 'Loud, straight and hard to stop.', sofar: outOf(250, 'games'),
    rule: { each: (f) => f.games.map(moment) },
  },
  {
    id: 'thousand-board-stare', name: 'Thousand-Board Stare', shelf: 'ring', metal: 'gold', form: 'cup', emblem: 'eye', need: 1000,
    how: 'Play 1,000 games.', cheer: 'You see little squares when you blink.', sofar: outOf(1000, 'games'),
    rule: { each: (f) => f.games.map(moment) },
  },
  {
    id: 'beginners-pluck', name: 'Beginner’s Pluck', shelf: 'ring', metal: 'bronze', form: 'medal', emblem: 'clover', need: 1,
    how: 'Win your first game.', cheer: 'Luck had nothing to do with it.',
    rule: { each: (f) => f.wins.map(moment) },
  },
  {
    id: 'pawn-to-be-wild', name: 'Pawn to Be Wild', shelf: 'ring', metal: 'bronze', form: 'belt', emblem: 'pawn', need: 25,
    how: 'Win 25 games.', cheer: 'Get your motor runnin’.', sofar: outOf(25, 'wins'),
    rule: { each: (f) => f.wins.map(moment) },
  },
  {
    id: 'checkmate-mate', name: 'Checkmate, Mate', shelf: 'ring', metal: 'silver', form: 'cup', emblem: 'fallen', need: 100,
    how: 'Win 100 games.', cheer: 'A hundred kings have had a lie-down because of you.', sofar: outOf(100, 'wins'),
    rule: { each: (f) => f.wins.map(moment) },
  },
  {
    id: 'long-live-you', name: 'Long Live You', shelf: 'ring', metal: 'gold', form: 'figure', emblem: 'king', need: 500,
    how: 'Win 500 games.', cheer: 'Heavy is the head, and so is the trophy.', sofar: outOf(500, 'wins'),
    rule: { each: (f) => f.wins.map(moment) },
  },
  {
    id: 'hat-trick', name: 'Hat Trick', shelf: 'ring', metal: 'bronze', form: 'medal', emblem: 'hat', need: 3,
    how: 'Win 3 games in a row.', cheer: 'Nothing up your sleeve but theory.', sofar: (n) => `Best run so far: ${count(n, 'win')}`,
    rule: { best: (f) => f.streaks },
  },
  {
    id: 'high-five', name: 'High Five', shelf: 'ring', metal: 'silver', form: 'cup', emblem: 'hand', need: 5,
    how: 'Win 5 games in a row.', cheer: 'Don’t leave us hanging. That’s your opponents’ job.', sofar: (n) => `Best run so far: ${count(n, 'win')}`,
    rule: { best: (f) => f.streaks },
  },
  {
    id: 'ten-out-of-ten', name: 'Ten Out of Ten', shelf: 'ring', metal: 'gold', form: 'belt', emblem: 'ten', need: 10,
    how: 'Win 10 games in a row.', cheer: 'No notes from the judges.', sofar: (n) => `Best run so far: ${count(n, 'win')}`,
    rule: { best: (f) => f.streaks },
  },
  {
    id: 'just-one-more', name: 'Just One More', shelf: 'ring', metal: 'bronze', form: 'shield', emblem: 'plusone', need: 10,
    how: 'Play 10 games in one day.', cheer: 'It was never going to be just one.', sofar: (n) => `Most in a day so far: ${n}`,
    rule: { best: (f) => f.days },
  },

  // Finishing moves
  {
    id: 'finish-them', name: 'Finish Them!', shelf: 'finish', metal: 'bronze', form: 'medal', emblem: 'hash', need: 1,
    how: 'Win a game by checkmate.', cheer: 'That little # is the best key on the board.',
    rule: { each: (f) => f.wins.filter(mated).map(moment) },
  },
  {
    id: 'horsing-around', name: 'Horsing Around', shelf: 'finish', metal: 'silver', form: 'figure', emblem: 'knight', need: 1,
    how: 'Give checkmate with a knight move.', cheer: 'They never saw the L coming.',
    rule: { each: (f) => f.wins.filter((g) => mate(g).startsWith('N')).map(moment) },
  },
  {
    id: 'small-but-deadly', name: 'Small but Deadly', shelf: 'finish', metal: 'gold', form: 'belt', emblem: 'sword', need: 1,
    how: 'Give checkmate with a pawn move, without promoting.', cheer: 'One point of material. All of the glory.',
    rule: { each: (f) => f.wins.filter((g) => /^[a-h][^=]*$/.test(mate(g))).map(moment) },
  },
  {
    id: 'gone-in-20', name: 'Gone in 20 Moves', shelf: 'finish', metal: 'silver', form: 'cup', emblem: 'bolt', need: 1,
    how: 'Give checkmate in 20 moves or fewer.', cheer: 'Their tea was still hot.',
    rule: { each: (f) => f.wins.filter((g) => mated(g) && moves(g) <= 20).map(moment) },
  },
  {
    id: 'long-haul-brawl', name: 'Long Haul Brawl', shelf: 'finish', metal: 'silver', form: 'medal', emblem: 'hourglass', need: 1,
    how: 'Win a game that lasts 60 moves or more.', cheer: 'You both needed a sandwich. Only you got a trophy.',
    rule: { each: (f) => f.wins.filter((g) => moves(g) >= 60).map(moment) },
  },
  {
    id: 'giant-slayer', name: 'Giant Slayer', shelf: 'finish', metal: 'silver', form: 'shield', emblem: 'sword', need: 1,
    how: 'Beat someone rated at least 100 points above you, in a rated game.', cheer: 'The bigger they are, the more points you get.',
    rule: { each: (f) => f.wins.filter((g) => g.rated && theirs(g) - mine(g) >= 100).map(moment) },
  },
  {
    id: 'goliath-who', name: 'Goliath Who?', shelf: 'finish', metal: 'gold', form: 'cup', emblem: 'slingshot', need: 1,
    how: 'Beat someone rated at least 200 points above you, in a rated game.', cheer: 'Never heard of him.',
    rule: { each: (f) => f.wins.filter((g) => g.rated && theirs(g) - mine(g) >= 200).map(moment) },
  },
  {
    id: 'buzzer-beater', name: 'Buzzer Beater', shelf: 'finish', metal: 'silver', form: 'medal', emblem: 'stopwatch', need: 1,
    how: 'Win with less than 10 seconds left on your clock.', cheer: 'Loads of time. Why was everyone shouting?',
    rule: { each: (f) => f.wins.filter((g) => timeLeft(g) < 10).map(moment) },
  },
  {
    id: 'identity-crisis', name: 'Identity Crisis', shelf: 'finish', metal: 'silver', form: 'shield', emblem: 'disguise', need: 1,
    how: 'Promote a pawn to anything but a queen.', cheer: 'It could have been royalty. It had other plans.',
    rule: { each: (f) => f.games.filter((g) => g.sans.some((san, ply) => isMine(g, ply) && /=[NBR]/.test(san))).map(moment) },
  },
  {
    id: 'pardon-my-french', name: 'Pardon My French', shelf: 'finish', metal: 'bronze', form: 'medal', emblem: 'tower', need: 1,
    how: 'Capture a pawn en passant.', cheer: 'Yes, it’s a real rule. No, you may not take it back.',
    rule: { each: (f) => f.games.filter(enPassant).map(moment) },
  },
  {
    id: 'knight-owl', name: 'Knight Owl', shelf: 'finish', metal: 'bronze', form: 'figure', emblem: 'owl', need: 1,
    how: 'Win a game between midnight and 5 in the morning.', cheer: 'Go to bed.',
    rule: { each: (f) => f.wins.filter((g) => new Date(g.end * 1000).getHours() < 5).map(moment) },
  },
  {
    id: 'stale-bread', name: 'Stale Bread', shelf: 'finish', metal: 'bronze', form: 'shield', emblem: 'bread', need: 1,
    how: 'Draw a game by stalemate.', cheer: 'Nobody wins. Nobody wants the crust.',
    rule: { each: (f) => f.games.filter((g) => g.outcome === 'draw' && g.how === 'stalemate').map(moment) },
  },

  // Clean fighting
  {
    id: 'sharp-cookie', name: 'Sharp Cookie', shelf: 'clean', metal: 'bronze', form: 'medal', emblem: 'cookie', need: 80, from: 50,
    how: `Score 80% accuracy in a game of ${PROPER} moves or more.`, cheer: 'Baked to perfection. Well, to 80%.', sofar: (n) => `Best so far: ${n}%`,
    rule: { best: accuracy },
  },
  {
    id: 'stockfishs-cousin', name: 'Stockfish’s Cousin', shelf: 'clean', metal: 'gold', form: 'cup', emblem: 'fish', need: 90, from: 50,
    how: `Score 90% accuracy in a game of ${PROPER} moves or more.`, cheer: 'The family resemblance is getting spooky.', sofar: (n) => `Best so far: ${n}%`,
    rule: { best: accuracy },
  },
  {
    id: 'squeaky-clean', name: 'Squeaky Clean', shelf: 'clean', metal: 'silver', form: 'figure', emblem: 'duck', need: 1,
    how: `Win a game of ${PROPER} moves or more without one blunder.`, cheer: 'Not a “??” in sight.',
    rule: { each: (f) => clean(f).filter((g) => g.outcome === 'win').map(moment) },
  },
  {
    id: 'safe-pair-of-hooves', name: 'Safe Pair of Hooves', shelf: 'clean', metal: 'gold', form: 'shield', emblem: 'horseshoe', need: 10,
    how: `Get through 10 games of ${PROPER} moves or more without a blunder.`, cheer: 'Nothing dropped, nothing hung, nothing to apologise for.', sofar: outOf(10, 'games'),
    rule: { each: (f) => clean(f).map(moment) },
  },
  {
    id: 'back-from-the-dead', name: 'Back From the Dead', shelf: 'clean', metal: 'gold', form: 'cup', emblem: 'ghost', need: 1,
    how: 'Win a game after your win chance fell to 10% or less.', cheer: 'They’d already told their friends.',
    rule: {
      each: (f) =>
        f.checked
          .filter(({ game, analysis }) => game.outcome === 'win' && analysis.curve.some((white) => (game.me === 'w' ? white : 100 - white) <= 10))
          .map((c) => moment(c.game)),
    },
  },
  {
    id: 'bookworm', name: 'Bookworm', shelf: 'clean', metal: 'silver', form: 'medal', emblem: 'book', need: 6,
    how: 'Stay in known opening theory for your first 6 moves.', cheer: 'You did the reading. It shows.', sofar: (n) => `Best so far: ${count(n, 'move')}`,
    rule: { best: (f) => f.checked.map(({ game, analysis }) => ({ ...moment(game), value: Math.floor(analysis.bookPly / 2) })) },
  },
  {
    id: 'instant-replay', name: 'Instant Replay', shelf: 'clean', metal: 'bronze', form: 'shield', emblem: 'replay', need: 50, where: 'games',
    how: 'Have 50 of your games checked.', cheer: 'The referee has seen everything.', sofar: outOf(50, 'games'),
    // Checks aren't dated, only games are.
    rule: { each: (f) => undated(f.checked.length) },
  },

  // Up the ladder
  {
    id: 'elo-there', name: 'Elo There', shelf: 'ladder', metal: 'bronze', form: 'medal', emblem: 'bubble', need: 100,
    how: 'Climb 100 points from your lowest rating, at one speed.', cheer: 'Nice to see you up here.', sofar: (n) => `Best climb so far: ${count(n, 'point')}`,
    rule: { best: (f) => f.climbs },
  },
  {
    id: 'the-elo-vator', name: 'The Elo-vator', shelf: 'ladder', metal: 'silver', form: 'shield', emblem: 'lift', need: 250,
    how: 'Climb 250 points from your lowest rating, at one speed.', cheer: 'Going up. Mind the doors.', sofar: (n) => `Best climb so far: ${count(n, 'point')}`,
    rule: { best: (f) => f.climbs },
  },
  {
    id: 'friends-in-high-places', name: 'Friends in High Places', shelf: 'ladder', metal: 'gold', form: 'cup', emblem: 'peak', need: 500,
    how: 'Climb 500 points from your lowest rating, at one speed.', cheer: 'The air is thin and everyone knows the Najdorf.', sofar: (n) => `Best climb so far: ${count(n, 'point')}`,
    rule: { best: (f) => f.climbs },
  },
  {
    id: 'four-figures', name: 'Four Figures', shelf: 'ladder', metal: 'silver', form: 'belt', emblem: 'thousand', need: 1000, from: 400,
    how: 'Reach a rating of 1,000.', cheer: 'Sadly, not a salary.', sofar: (n) => `Best so far: ${n.toLocaleString()}`,
    rule: { best: (f) => f.rated.map((g) => ({ ...moment(g), value: mine(g) })) },
  },
  {
    id: 'nosebleed-seats', name: 'Nosebleed Seats', shelf: 'ladder', metal: 'gold', form: 'belt', emblem: 'fifteen', need: 1500, from: 900,
    how: 'Reach a rating of 1,500.', cheer: 'Great view of everybody you beat to get here.', sofar: (n) => `Best so far: ${n.toLocaleString()}`,
    rule: { best: (f) => f.rated.map((g) => ({ ...moment(g), value: mine(g) })) },
  },

  // Training montage
  {
    id: 'take-two', name: 'Take Two', shelf: 'dojo', metal: 'bronze', form: 'medal', emblem: 'clapper', need: 1, where: 'rematch',
    how: 'Beat a position in Rematch, first try.', cheer: 'Much better. Print it.',
    rule: { each: (f) => f.beaten },
  },
  {
    id: 'sweet-revenge', name: 'Sweet Revenge', shelf: 'dojo', metal: 'silver', form: 'medal', emblem: 'candy', need: 25, where: 'rematch',
    how: 'Beat 25 of your own mistakes in Rematch.', cheer: 'Best served in small, daily portions.', sofar: outOf(25, 'positions'),
    rule: { each: (f) => f.beaten },
  },
  {
    id: 'grudge-holder', name: 'Grudge Holder', shelf: 'dojo', metal: 'gold', form: 'belt', emblem: 'glove', need: 100, where: 'rematch',
    how: 'Beat 100 of your own mistakes in Rematch.', cheer: 'You remember every single one of them.', sofar: outOf(100, 'positions'),
    rule: { each: (f) => f.beaten },
  },
  {
    id: 'combo-meal', name: 'Combo Meal', shelf: 'dojo', metal: 'bronze', form: 'shield', emblem: 'burger', need: 5, where: 'rematch',
    how: 'Get 5 rematches in a row right.', cheer: 'Five in a row, hold the blunders.', sofar: (n) => `Best so far: ${n} in a row`,
    rule: { best: (f) => [{ at: null, value: f.training.bestStreak }] },
  },
  {
    id: 'flawless-victory', name: 'Flawless Victory', shelf: 'dojo', metal: 'gold', form: 'cup', emblem: 'gem', need: 15, where: 'rematch',
    how: 'Get 15 rematches in a row right.', cheer: 'Your old self never stood a chance.', sofar: (n) => `Best so far: ${n} in a row`,
    rule: { best: (f) => [{ at: null, value: f.training.bestStreak }] },
  },
  {
    id: 'elephants-memory', name: 'Elephant’s Memory', shelf: 'dojo', metal: 'silver', form: 'figure', emblem: 'elephant', need: 1, where: 'rematch',
    how: 'Beat the same position 3 times, each time it comes back.', cheer: 'It never forgets, and now neither do you.',
    rule: { each: (f) => f.beaten.filter((b) => b.times >= 3) },
  },
  {
    id: 'opening-act', name: 'Opening Act', shelf: 'dojo', metal: 'bronze', form: 'medal', emblem: 'mic', need: 1, where: 'openings',
    how: 'Learn an opening line, start to finish.', cheer: 'Thank you, you’ve been a lovely crowd.',
    rule: { each: (f) => undated(Object.keys(f.training.learned).length) },
  },
  {
    id: 'look-no-notes', name: 'Look, No Notes', shelf: 'dojo', metal: 'bronze', form: 'shield', emblem: 'bulb', need: 1, where: 'openings',
    how: 'Play an opening line from memory without a slip.', cheer: 'It was in there all along.',
    rule: { each: (f) => undated(Object.keys(f.training.drills).length) },
  },
  {
    id: 'signature-move', name: 'Signature Move', shelf: 'dojo', metal: 'silver', form: 'cup', emblem: 'nib', need: 1, where: 'openings',
    how: 'Play every line of one opening from memory.', cheer: 'Sign here, and here, and on e4.',
    rule: { each: (f) => undated(OPENINGS.filter((o) => o.lines.every((l) => f.training.drills[`${o.id}/${l.id}`])).length) },
  },
  {
    id: 'know-it-all', name: 'Know-It-All', shelf: 'dojo', metal: 'gold', form: 'shield', emblem: 'cap', need: LINES.length, where: 'openings',
    how: `Learn all ${LINES.length} opening lines.`, cheer: 'Insufferable at parties. Terrifying at move four.', sofar: outOf(LINES.length, 'lines'),
    rule: { each: (f) => undated(LINES.filter((l) => f.training.learned[l]).length) },
  },

  // The long game
  {
    id: 'blunder-diet', name: 'Blunder Diet', shelf: 'long', metal: 'silver', form: 'medal', emblem: 'apple', need: 1,
    how: 'Cut your blunders a game from one week to the next.', cheer: 'Lighter already.',
    rule: {
      each: ({ log }) =>
        log.toReversed().flatMap((week) => {
          const than = week.week > 0 && !week.live ? previous(log, week) : null
          const better = than && settled(week) && settled(than) && week.blunders! < than.blunders!
          return better ? [{ at: weekEnd(week) }] : []
        }),
    },
  },
  {
    id: 'kicked-the-habit', name: 'Kicked the Habit', shelf: 'long', metal: 'gold', form: 'shield', emblem: 'boot', need: 1,
    how: 'Get one kind of mistake marked “Dropping” on your Progress page.', cheer: 'It was a bad influence anyway.',
    rule: {
      each: ({ log }) => {
        const found = habits(log)
        return found?.habits.some((h) => h.trend === 'dropping') ? [{ at: weekEnd(found.now[0]) }] : []
      },
    },
  },
  {
    id: 'part-of-the-furniture', name: 'Part of the Furniture', shelf: 'long', metal: 'silver', form: 'figure', emblem: 'chair', need: 10,
    how: 'Play every week for 10 weeks.', cheer: 'We’ve started dusting you.', sofar: (n) => `Best run so far: ${count(n, 'week')}`,
    rule: { best: (f) => f.regular },
  },
  {
    id: 'montage-material', name: 'Montage Material', shelf: 'long', metal: 'bronze', form: 'belt', emblem: 'dumbbell', need: 7, where: 'rematch',
    how: 'Practise in Rematch or Openings on 7 different days.', cheer: 'Cue the music. Find some stairs.', sofar: outOf(7, 'days'),
    rule: {
      each: (f) =>
        Object.entries(f.training.practice)
          .filter(([, { solved, lines }]) => solved + lines > 0)
          .map(([day]) => ({ at: midnight(day).getTime() / 1000 + 43_200 }))
          .toSorted((a, b) => a.at - b.at),
    },
  },
]

export interface Standing {
  trophy: Trophy
  /** How far along, up to `need`. */
  have: number
  /** The moment it was won, if what's saved here shows one. */
  won: Moment | null
}

export function standings(evidence: Evidence): Standing[] {
  const facts = gather(evidence)
  return TROPHIES.map((trophy) => {
    const { rule, need } = trophy
    if ('each' in rule) {
      const all = rule.each(facts)
      return { trophy, have: Math.min(all.length, need), won: all[need - 1] ?? null }
    }
    const all = rule.best(facts)
    return { trophy, have: Math.min(need, all.reduce((top, m) => Math.max(top, m.value), 0)), won: all.find((m) => m.value >= need) ?? null }
  })
}

/** A trophy you've been given. */
export interface Award {
  /** Unix seconds. */
  at: number
  /** The game that won it. */
  game?: string
  /** It was already won by `at`, some time before anything kept the date. */
  by?: true
}
export type Cabinet = Record<string, Award>

/**
 * Puts newly won trophies in the cabinet. They're never taken out again, whatever happens to the games behind
 * them. Older games can arrive later and show that one was won sooner, and then its date moves back.
 * `saved` is null the first time a player is looked at.
 */
export function collect(saved: Cabinet | null, found: Standing[], now: number): { cabinet: Cabinet; fresh: string[] } {
  const cabinet = { ...saved }
  const fresh: string[] = []
  for (const { trophy, won } of found) {
    if (!won) continue
    const old = cabinet[trophy.id]
    const award: Award | null = won.at === null ? null : { at: won.at, ...(won.game && { game: won.game }) }
    if (!old) {
      cabinet[trophy.id] = award ?? { at: now, ...(!saved && { by: true as const }) }
      fresh.push(trophy.id)
    } else if (award && award.at < old.at) cabinet[trophy.id] = award
  }
  return { cabinet, fresh }
}

/** How full the bar is, 0-1. */
export const progress = ({ have, trophy: { need, from = 0 } }: Standing) => Math.max(0, (have - from) / (need - from))

/** The ones you're closest to, at least halfway there. */
export const nearly = (found: Standing[], cabinet: Cabinet, most = 3): Standing[] =>
  found
    .filter((s) => s.trophy.need > 1 && !cabinet[s.trophy.id] && progress(s) >= 0.5)
    .toSorted((a, b) => progress(b) - progress(a))
    .slice(0, most)
