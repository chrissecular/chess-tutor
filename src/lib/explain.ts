import { PIECE_NAME } from './names'
import type { PieceKind } from './pieceShapes'
import type { LeakId, MoveClass, MoveReview, Phase } from './types'
import { reason, type Idea } from './why'

export { PIECE_NAME }

export const CLASS_LABEL: Record<MoveClass, string> = {
  book: 'Book move',
  best: 'Best move',
  good: 'Good move',
  forced: 'Only move',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
}

export const CLASS_MARK: Record<MoveClass, string> = {
  book: '',
  best: '',
  good: '',
  forced: '',
  inaccuracy: '?!',
  mistake: '?',
  blunder: '??',
}

export const isBad = (cls: MoveClass) => cls === 'inaccuracy' || cls === 'mistake' || cls === 'blunder'

/** A net gain in pawns, in words. It's a total, so it never claims to be one exact piece. */
function worth(material: number): string {
  if (material >= 9) return 'material worth a queen'
  if (material >= 5) return 'material worth a rook'
  if (material >= 3) return 'material worth a piece'
  return material >= 2 ? 'two pawns' : 'a pawn'
}

const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)

export interface Explanation {
  /** Two to four words, for the big type. */
  title: string
  /** What went wrong, in one or two sentences. `who` is "You" or the opponent's name. */
  body: string
  /** The habit that would have caught it. */
  habit: string
}

export function explain(move: MoveReview, who = 'You'): Explanation | null {
  const m = move.motif
  if (!m) return null
  const you = who === 'You'
  const your = you ? 'your' : 'their'
  const piece = m.piece ? PIECE_NAME[m.piece] : 'piece'
  const best = move.bestLine[0]
  const reply = move.reply[0]
  const targets = list((m.targets ?? []).map((t) => `the ${PIECE_NAME[t.piece]} on ${t.square}`))

  switch (m.kind) {
    case 'missed-mate':
      return {
        title: m.mateIn === 1 ? 'Missed mate in one' : `Missed mate in ${m.mateIn}`,
        body: `${best} ${m.mateIn === 1 ? 'was checkmate on the spot' : `forced checkmate in ${m.mateIn}`}. ${move.san} let the king off the hook.`,
        habit: 'Before every move, look at every check first.',
      }
    case 'allowed-mate':
      return {
        title: m.mateIn === 1 ? 'Walked into mate' : 'Allowed a mating attack',
        body: `After ${move.san}, ${reply} ${m.mateIn === 1 ? 'is checkmate' : `starts a forced mate in ${m.mateIn}`}. ${best} kept the king safe.`,
        habit: `Ask what checks ${you ? 'your opponent has' : 'you have'} after the move you want to play.`,
      }
    case 'moved-into-danger':
      return {
        title: `Hung the ${piece}`,
        body: `${who} put the ${piece} on ${m.square}, where ${reply} just takes it. ${best} was the move.`,
        habit: 'Before you let go of a piece, check who can take it on its new square.',
      }
    case 'ignored-threat':
      return {
        title: `Left the ${piece} hanging`,
        body: `The ${piece} on ${m.square} was already under attack. ${move.san} did nothing about it, so ${reply} wins it.`,
        habit: "Start every turn by asking what your opponent's last move threatens.",
      }
    case 'dropped-defence':
      return {
        title: 'Dropped the guard',
        body: `${move.san} stopped protecting the ${piece} on ${m.square}, and ${reply} picks it up. ${best} kept things together.`,
        habit: 'Before you move a piece, check what it was defending.',
      }
    case 'bad-trade':
      return {
        title: 'Bad trade',
        body: `${move.san} grabs something, but ${reply} takes back and ${who.toLowerCase() === 'you' ? 'you come' : `${who} comes`} out behind, by ${worth(m.material ?? 3)}.`,
        habit: 'Count the whole exchange before you start it: takes, takes, takes, then who is ahead?',
      }
    case 'missed-capture':
      return {
        title: `Missed a free ${piece}`,
        body: `The ${piece} on ${m.square} was there for the taking with ${best}.`,
        habit: 'Look at every capture on the board, even the ones that seem silly.',
      }
    case 'allowed-fork':
      return {
        title: 'Walked into a fork',
        body: `${reply} hits ${targets} at the same time. ${you ? "You can't" : "They can't"} save both.`,
        habit: `Watch for squares where one enemy piece could hit two of ${your} pieces, knights above all.`,
      }
    case 'missed-fork':
      return {
        title: 'Missed a fork',
        body: `${best} would have hit ${targets} at the same time.`,
        habit: 'Look for undefended pieces, then for one move that hits two of them.',
      }
    case 'allowed-tactic':
      return {
        title: 'Allowed a tactic',
        body: `${reply} starts a sequence that wins ${worth(m.material ?? 3)}: ${line(move.reply, 6)}. ${best} avoided it.`,
        habit: 'Play out the checks and captures against you before committing.',
      }
    case 'missed-tactic':
      return {
        title: 'Missed a tactic',
        body: `${best} wins ${worth(m.material ?? 3)} by force: ${line(move.bestLine, 6)}.`,
        habit: 'When the position gets sharp, look at checks, captures and threats, in that order.',
      }
    case 'king-stuck':
      return {
        title: 'Gave up castling',
        body: `${move.san} means ${your} king can no longer castle, so it stays in the middle. ${best} was better.`,
        habit: 'Castle early. Move the king by hand only when nothing else works.',
      }
    case 'lost-pawn':
      // One pawn down overall. Bigger pieces can be swapped off on the way there.
      if (m.piece && m.piece !== 'p') {
        return {
          title: 'Dropped a pawn',
          body: `${reply} starts a run of trades that leaves ${you ? 'you' : who} a pawn down: ${line(move.reply, 6)}. ${best} avoided it.`,
          habit: 'Count the whole exchange before you allow it: takes, takes, takes, then who is ahead?',
        }
      }
      return {
        title: 'Dropped a pawn',
        body: `${reply} wins the pawn on ${m.square}. ${best} held on to it.`,
        habit: 'Pawns count too. Check that each one still has a defender.',
      }
    case 'drift':
      return why(move, you)
  }
}

const HABIT: Record<Phase, string> = {
  opening: 'In the opening: develop a new piece, fight for the centre, get the king safe.',
  middlegame: 'No plan? Find the worst-placed piece and improve it.',
  endgame: 'In the endgame, use the king and push passed pawns.',
}

/** What a move does, to follow its name: "Nf3 hits the rook on e1". */
function does(i: Idea): string {
  switch (i.kind) {
    case 'castle':
      return 'gets the king safe'
    case 'pawn':
      return `takes the pawn on ${i.square}`
    case 'offer':
      return `offers to trade ${PIECE_NAME[i.piece!]}s`
    case 'trade':
      return i.piece === 'p' ? `swaps pawns on ${i.square}` : i.piece === 'q' ? 'trades queens' : `trades off the ${PIECE_NAME[i.piece!]} on ${i.square}`
    case 'hit':
      return `hits the ${PIECE_NAME[i.piece!]} on ${i.square}`
    case 'check':
      return 'comes with check'
    case 'develop':
      return `brings out a ${PIECE_NAME[i.piece!]}`
    case 'centre':
      return 'fights for the centre'
    case 'file':
      return `takes the ${i.square}-file for the rook`
    case 'passer':
      return 'pushes a passed pawn'
    case 'king':
      return 'brings the king into the game'
  }
}

/** Mistakes where nothing can simply be taken. */
function why(move: MoveReview, you: boolean): Explanation {
  const best = move.bestLine[0]
  const reply = move.reply[0]
  const your = you ? 'your' : 'their'
  const found = reason(move)
  const habit = HABIT[move.phase]
  const prey = (ts: { piece?: PieceKind; to: string }[], whose: string) => list(ts.map((t) => `${whose} ${PIECE_NAME[t.piece!]} on ${t.to}`))

  switch (found.kind) {
    case 'allowed-threat': {
      const { threats, lost, at, how } = found
      const mate = threats.find((t) => t.kind === 'mate')
      const cause = lost
        ? lost.by === 'blocked'
          ? `${move.san} shut ${your} ${PIECE_NAME[lost.piece]} out of ${at}. Now `
          : `${your[0].toUpperCase() + your.slice(1)} ${PIECE_NAME[lost.piece]} was guarding ${at}. Now `
        : `After ${move.san}, `
      const threat = mate ? `${reply} threatens mate with ${mate.san}` : `${reply} attacks ${prey(threats, your)}${threats.length > 1 ? ' at once' : ''}`
      const cure = { first: `${best} gets there first.`, covered: `${best} keeps ${at} covered.`, avoided: `${best} avoids that.` }[how]
      return {
        title: mate ? 'Let a mate threat in' : threats.length > 1 ? 'Opened the door' : `Let them hit the ${PIECE_NAME[threats[0].piece!]}`,
        body: `${cause}${threat}. ${cure}`,
        habit: lost?.by === 'blocked' ? 'Before you push or place a piece, check which of your own lines it closes.' : `Before you move, picture ${you ? 'your opponent’s' : 'the'} best reply and what it attacks.`,
      }
    }
    case 'missed-threat': {
      const mate = found.threats.find((t) => t.kind === 'mate')
      return {
        title: mate ? 'Missed a mate threat' : 'Missed an attacking move',
        body: mate
          ? `${best} threatens mate with ${mate.san}, and ${you ? 'your opponent has' : 'you have'} to deal with it. ${move.san} lets the chance go.`
          : `${best} attacks ${prey(found.threats, 'the')}${found.threats.length > 1 ? ' at once' : ''}. ${move.san} gives ${you ? 'your opponent' : 'you'} time to breathe.`,
        habit: 'Look for moves that make a threat. They leave the other side fewer choices.',
      }
    }
    case 'free':
      return {
        title: 'Passed up a pawn',
        body: `${best} takes the pawn on ${found.square}. ${move.san} ${found.worse ? `leaves it there and loses more: ${line(move.reply, 8)}` : 'leaves it there'}.`,
        habit: 'Pawns count too. Look at every capture before you settle on a quiet move.',
      }
    case 'costs':
      return {
        title: found.material >= 2 ? 'Loses material slowly' : 'Loses a pawn slowly',
        body: `In the engine’s line, ${move.san} costs ${you ? 'you ' : ''}${worth(found.material)} a few moves later: ${line(move.reply, found.plies)}. ${best} avoids it.`,
        habit: 'Follow the captures to the end before you decide a position is safe.',
      }
    case 'hunt':
      return found.mine
        ? {
            title: 'Missed a king hunt',
            body: `${best} starts a run of checks: ${line(move.bestLine, found.plies)}. ${move.san} lets the king get comfortable.`,
            habit: 'When a king is short of cover, look at every check before anything else.',
          }
        : {
            title: 'Left the king open',
            body: `After ${move.san}, ${your} king gets chased: ${line(move.reply, found.plies)}. ${best} was safer.`,
            habit: `Before you grab something, look at every check ${you ? 'your opponent has' : 'you have'}.`,
          }
    case 'idea': {
      const lost = `${move.drop.toFixed(0)} points`
      const { best: b, reply: r } = found
      const title = move.phase === 'endgame' ? 'Endgame slip' : b?.kind === 'castle' ? 'Castle first' : 'A better move was there'
      const cost = `Nothing is lost on the spot after ${move.san}, but it costs ${lost} of win chance.`
      const body =
        b && r
          ? `${best} ${does(b)}. After ${move.san}, ${reply} ${does(r)}.`
          : b
            ? `${best} ${does(b)}. ${cost}`
            : r
              ? `After ${move.san}, ${reply} ${does(r)}. ${best} was stronger.`
              : `${cost} The engine’s plan was ${line(move.bestLine)}.`
      return { title, body, habit }
    }
  }
}

const line = (sans: string[], plies = 4) => sans.slice(0, plies).join(' ')

export interface LeakInfo {
  title: string
  /** Completes "You're ..." in the report headline. */
  headline: string
  what: string
  fix: string
}

export const LEAKS: Record<LeakId, LeakInfo> = {
  hanging: {
    title: 'Hanging pieces',
    headline: "You're giving pieces away",
    what: 'Pieces left where they can simply be taken, or trades that come out behind.',
    fix: 'Before you let go of a piece, name every enemy piece that can reach that square.',
  },
  missed: {
    title: 'Missed chances',
    headline: "You're not taking what's free",
    what: 'Your opponent slipped, and the win of material went unnoticed.',
    fix: 'Look at every check, then every capture, on every move. Yes, every one.',
  },
  tactics: {
    title: 'Walking into tactics',
    headline: "You're walking into tactics",
    what: 'Forks and short combinations that win your material by force.',
    fix: "Before you commit, play your opponent's best check or capture in your head.",
  },
  mates: {
    title: 'Mates missed and allowed',
    headline: 'Kings are slipping past you',
    what: "Forced checkmates you didn't see, for you or against you.",
    fix: 'Checks come first. Look at every one, for both sides, before anything else.',
  },
  opening: {
    title: 'Opening slips',
    headline: "You're starting on the back foot",
    what: 'Early moves that hand over the centre, time or king safety.',
    fix: 'Pick one opening for White and one for Black, and drill them here until they stick.',
  },
  plan: {
    title: 'Drifting in the middlegame',
    headline: "You're drifting without a plan",
    what: 'Quiet moves that let your position go stale while the other side improves.',
    fix: 'When nothing is happening, find your worst-placed piece and give it a better square.',
  },
  endgame: {
    title: 'Endgame technique',
    headline: 'Your endgames are leaking',
    what: 'Winning endings that become draws, and draws that become losses.',
    fix: 'With queens off, bring the king out. It is a fighting piece now.',
  },
}
