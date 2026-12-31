import type { PieceKind } from './pieceShapes'
import type { LeakId, MoveClass, MoveReview } from './types'

export const PIECE_NAME: Record<PieceKind, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}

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
      return {
        title: move.phase === 'endgame' ? 'Endgame slip' : 'Lost the thread',
        body: `Nothing drops off the board, but ${move.san} hands over the initiative. The engine wanted ${best}, with the idea ${line(move.bestLine)}.`,
        habit:
          move.phase === 'opening'
            ? 'In the opening: develop a new piece, fight for the centre, get the king safe.'
            : move.phase === 'endgame'
              ? 'In the endgame, use the king and push passed pawns.'
              : 'No plan? Find the worst-placed piece and improve it.',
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
