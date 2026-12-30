import type { PieceKind } from '../lib/pieceShapes'
import type { Color } from '../lib/types'

export interface OpeningMove {
  san: string
  note: string
}
export interface OpeningLine {
  id: string
  name: string
  /** When you'd meet this line. */
  when: string
  moves: OpeningMove[]
  /** What you've got once the line is over. */
  outcome: string
}
export interface Opening {
  id: string
  name: string
  side: Color
  /** Which first move it starts from or answers. */
  against: string
  mascot: PieceKind
  tagline: string
  pitch: string
  /** 1-5 each. */
  stats: { attack: number; safety: number; homework: number }
  plans: string[]
  /** Matches the names chess.com and the opening book give your games. */
  match: RegExp
  lines: OpeningLine[]
}

/** Lines are written one move per row: "Nf3 | why". Every row needs a reason. */
const line = (id: string, name: string, when: string, rows: string, outcome: string): OpeningLine => ({
  id,
  name,
  when,
  outcome,
  moves: rows
    .trim()
    .split('\n')
    .map((row) => {
      const [san, note] = row.split('|')
      return { san: san.trim(), note: note.trim() }
    }),
})

export const OPENINGS: Opening[] = [
  {
    id: 'italian',
    name: 'Italian Game',
    side: 'w',
    against: '1.e4 e5',
    mascot: 'b',
    tagline: 'Aim at f7. Castle. Attack.',
    pitch: 'The best first opening to learn. Every move develops something, and the bishop stares straight at the weakest square in Black’s camp.',
    stats: { attack: 4, safety: 4, homework: 2 },
    plans: [
      'Point the bishop at f7, the pawn only the king defends.',
      'Castle by move five or six.',
      'Build with c3 and push d4 when the pieces are ready.',
    ],
    match: /Italian|Giuoco|Two Knights Def|Evans/i,
    lines: [
      line(
        'pianissimo',
        'The slow squeeze',
        'Black copies your bishop with 3...Bc5',
        `
e4 | Take the centre and open the way for the bishop and queen.
e5 | Black claims an equal share.
Nf3 | Develop and attack the e5 pawn at the same time.
Nc6 | The natural defence.
Bc4 | Aim at f7. Only the king protects it.
Bc5 | Black does the same to you.
c3 | Get ready to push d4 with a pawn, so a capture leaves you a big centre.
Nf6 | Black hits your e4 pawn.
d3 | Protect e4 and stay solid. The big push can wait.
d6 | Black frees the other bishop.
O-O | King safe, rook in the game.
O-O | Both sides are tucked away.
Re1 | Back up e4, so that d4 comes with real force later.
a6 | Black makes a hiding spot on a7 for the bishop.
Bb3 | Step back before ...Na5 or ...b5 can chase the bishop.
Ba7 | Same idea on the other side.
h3 | Stop ...Bg4 from pinning your knight.`,
        'A healthy position with a clear plan: bring the knight from b1 to f1 and g3, then break with d4.',
      ),
      line(
        'fried-liver',
        'The Fried Liver',
        'Black plays 3...Nf6 and grabs back on d5',
        `
e4 | Same start as always.
e5 | An equal share of the centre.
Nf3 | Attack e5.
Nc6 | Defended.
Bc4 | Aim at f7.
Nf6 | Now f7 has lost sight of the queen, and that matters.
Ng5 | Two attackers on f7. Black has no comfortable way to defend it.
d5 | The only good answer: block the bishop.
exd5 | Take and keep the pressure on.
Nxd5 | Natural, and exactly what you hoped for.
Nxf7 | Sacrifice! The knight forks the queen and the rook.
Kxf7 | Black has to take it.
Qf3+ | Check, and the knight on d5 is attacked twice.
Ke6 | The only way to hold the knight, with the king in the middle of the board.
Nc3 | A third attacker on the pinned knight.`,
        'You are a knight down, but Black’s king is stuck in the open. Keep adding attackers to d5 and open the centre with d4.',
      ),
      line(
        'shilling',
        'Dodging the cheap trap',
        'Black tries 3...Nd4, hoping you grab e5',
        `
e4 | Same start.
e5 | Equal.
Nf3 | Attack e5.
Nc6 | Defended.
Bc4 | Aim at f7.
Nd4 | A trap. If you take on e5, ...Qg5 hits your knight and g2 at once.
Nxd4 | Don’t bite. Just trade off the only piece Black has developed.
exd4 | Black’s pawn is now stranded on d4.
O-O | You are castled and Black has nothing out. That’s a win for common sense.
d6 | Black starts to catch up.
c3 | Hit the lonely pawn and open lines while Black is behind.
Nf6 | Development at last.
cxd4 | Take it. You now own the centre as well.`,
        'You are a pawn up with a strong centre and a safer king. The trap cost Black a lot of time.',
      ),
    ],
  },
  {
    id: 'london',
    name: 'London System',
    side: 'w',
    against: 'Anything after 1.d4',
    mascot: 'r',
    tagline: 'One setup for everything.',
    pitch: 'You play nearly the same moves whatever Black does. Low homework, hard to break down, and the kingside attack arrives on its own.',
    stats: { attack: 3, safety: 5, homework: 1 },
    plans: [
      'Bishop to f4 first, then e3, so the bishop isn’t locked in.',
      'Build the triangle: pawns on d4, e3 and c3.',
      'Put a knight on e5 and point the bishop on d3 at h7.',
    ],
    match: /London|Queen'?s Pawn (?:Opening|Game).*(?:London|Bf4)|Bf4/i,
    lines: [
      line(
        'pyramid',
        'The pyramid',
        'Black plays ...d5 and ...c5',
        `
d4 | Claim the centre with a pawn the queen already protects.
d5 | Black does the same.
Bf4 | The London bishop. Get it outside before you play e3.
Nf6 | Normal development.
e3 | The pyramid starts here. The other bishop can move too.
c5 | Black attacks the centre.
c3 | Hold d4 with another pawn. It’s the whole point of the setup.
Nc6 | More pressure on d4.
Nd2 | This knight goes to d2, leaving f3 for its twin.
e6 | Black opens the bishop’s path.
Ngf3 | Everything supports everything.
Bd6 | Black offers a trade of bishops.
Bg3 | Let Black take if they want. After hxg3 your rook’s file opens.
O-O | Black castles into your attack.
Bd3 | Aim straight at h7. Ne5 and f4 come next.`,
        'A rock-solid centre and a ready-made plan: Ne5, f4 and then the queen towards h5.',
      ),
      line(
        'queen-raid',
        'Stopping the queen raid',
        'Black goes after b2 with ...Qb6',
        `
d4 | Claim the centre.
d5 | Same.
Bf4 | The London bishop comes out.
c5 | Black strikes early.
e3 | Support d4.
Nc6 | Pressure.
c3 | Hold the pyramid.
Qb6 | The annoying move: Black eyes the b2 pawn you left behind.
Qb3 | Offer a queen trade. It guards b2 and solves the problem in one move.
c4 | Black dodges the trade and gains space.
Qc2 | Step back. Black’s pawn chain can now be attacked at its base.
Nf6 | Development.
Nd2 | Prepare to break with e4 or b3.`,
        'Black’s queen achieved nothing. Your plan is Ngf3, Be2, castle and then e4.',
      ),
      line(
        'fianchetto',
        'Against the kingside bishop',
        'Black sets up with ...g6 and ...Bg7',
        `
d4 | Claim the centre.
Nf6 | Black waits to see your setup.
Bf4 | Same bishop, same square.
g6 | The bishop is heading for g7.
e3 | Same pyramid.
Bg7 | It now looks down the long diagonal at your centre.
Nf3 | Develop and cover e5.
O-O | Black castles.
Be2 | Less ambitious than d3, but nothing can chase it here.
d6 | Black prepares ...e5.
h3 | Make a hole on h2 so your bishop always has a retreat.
Nbd7 | Backing up the ...e5 push.
O-O | Finished development, no weaknesses.`,
        'Solid as a rock. Expand on the queenside with c4 and Nc3 while Black works out what to do.',
      ),
    ],
  },
  {
    id: 'vienna',
    name: 'Vienna Game',
    side: 'w',
    against: '1.e4 e5',
    mascot: 'n',
    tagline: 'A King’s Gambit with a seatbelt.',
    pitch: 'Bring the knight out first, then throw the f-pawn forward. Most opponents have no idea what to do about it.',
    stats: { attack: 5, safety: 3, homework: 2 },
    plans: [
      'Play f4 early to crack the centre and open the f-file.',
      'Knight to f3, castle, and use the open file.',
      'If Black takes on f4, push e5 and chase the knight.',
    ],
    match: /Vienna/i,
    lines: [
      line(
        'main',
        'The honest answer',
        'Black strikes back with 3...d5',
        `
e4 | Take the centre.
e5 | Equal share.
Nc3 | The Vienna. Guard e4 and keep the f-pawn free to move.
Nf6 | The most common reply.
f4 | Here it comes. You offer a pawn to smash the centre.
d5 | Black’s best: hit back straight away.
fxe5 | Take and kick the knight at the same time.
Nxe4 | The knight settles in the middle.
Nf3 | Develop and cover the dark squares near your king.
Be7 | Black gets ready to castle.
d4 | Grab space and open your bishop.
O-O | King safe.
Bd3 | Challenge the strong knight and eye h7.`,
        'You have more space and a pawn on e5 that cramps Black. Castle next and use the f-file.',
      ),
      line(
        'accepted',
        'Black takes the bait',
        'Black grabs the pawn with 3...exf4',
        `
e4 | Take the centre.
e5 | Equal.
Nc3 | Guard e4.
Nf6 | Attacks e4.
f4 | Offer the pawn.
exf4 | Accepted. This is a mistake, and here’s why.
e5 | The knight has no good square left.
Ng8 | All the way home. Black has wasted two moves.
Nf3 | Develop and stop ...Qh4+.
d6 | Black tries to break up your centre.
d4 | Support it. You own the middle of the board.
dxe5 | Black trades.
Qe2 | Pin the pawn on e5 against the king. You’ll win it back with a big lead.`,
        'You are miles ahead in development, and Black’s king is still in the middle. Take back on e5 and f4, then castle long.',
      ),
      line(
        'quiet',
        'The calm version',
        'Black defends with 2...Nc6',
        `
e4 | Take the centre.
e5 | Equal.
Nc3 | Same Vienna start.
Nc6 | Black protects e5 first.
Bc4 | With e5 protected, switch to an Italian-style attack on f7.
Nf6 | Natural.
d3 | Support e4 and open the other bishop.
Bc5 | Black develops too.
Bg5 | Pin the knight to the queen.
h6 | Asking the bishop to decide.
Bh4 | Keep the pin. It’s annoying to live with.
d6 | Black shores up e5.
Na4 | Hunt the c5 bishop. Two bishops are worth having.`,
        'You will win the bishop pair and keep the pin. Next come c3, Nf3 and castling.',
      ),
    ],
  },
  {
    id: 'queens-gambit',
    name: 'Queen’s Gambit',
    side: 'w',
    against: '1.d4 d5',
    mascot: 'q',
    tagline: 'Offer a pawn. Take the centre.',
    pitch: 'It isn’t really a gambit, because you nearly always win the pawn back. What you get is lasting pressure and an easy game to play.',
    stats: { attack: 3, safety: 4, homework: 3 },
    plans: [
      'Use the c-pawn to pull Black’s d-pawn away.',
      'Pin the f6 knight with Bg5.',
      'Castle, then push on the queenside or in the centre.',
    ],
    match: /Queen'?s Gambit|Slav/i,
    lines: [
      line(
        'exchange',
        'The pressure cooker',
        'Black declines with 2...e6',
        `
d4 | Claim the centre.
d5 | Same.
c4 | The gambit. You offer a wing pawn for a centre pawn.
e6 | Declined. Solid, but it locks in Black’s own bishop.
Nc3 | More pressure on d5.
Nf6 | More defence.
cxd5 | Trade now to fix the pawn structure in your favour.
exd5 | Black recaptures.
Bg5 | Pin the knight that guards d5.
Be7 | Break the pin.
e3 | Open the way for your other bishop.
O-O | Black castles.
Bd3 | The ideal square. It eyes h7.
Nbd7 | Black supports the f6 knight.
Qc2 | Lines up with the bishop against h7, and connects the queenside.`,
        'Easy development and two plans to pick from: push b4 and b5 on the queenside, or castle long and attack.',
      ),
      line(
        'accepted',
        'Punishing greed',
        'Black takes on c4 and tries to keep the pawn',
        `
d4 | Claim the centre.
d5 | Same.
c4 | Offer the pawn.
dxc4 | Accepted.
e3 | Now the bishop attacks c4. Simple and strong.
b5 | Black tries to hang on. Watch this.
a4 | Hit the pawn chain at its base.
c6 | The only way to hold b5.
axb5 | Take.
cxb5 | Take back.
Qf3 | The rook on a8 is trapped in the corner. You win a piece.`,
        'Black must give up a knight or bishop to save the rook. Remember this one, because people fall for it all the time.',
      ),
      line(
        'slav',
        'Against the Slav',
        'Black defends with 2...c6',
        `
d4 | Claim the centre.
d5 | Same.
c4 | Offer the pawn.
c6 | The Slav. Black defends without blocking the bishop.
Nf3 | Develop and wait.
Nf6 | Develop.
Nc3 | Pressure on d5.
dxc4 | Now Black takes, and ...b5 really is a threat.
a4 | So stop it before it happens.
Bf5 | The bishop gets out, which is the point of the Slav.
e3 | Get ready to take the pawn back.
e6 | Black opens the other bishop.
Bxc4 | Pawn recovered, bishop on a great square.
Bb4 | Black pins your knight.
O-O | King safe. You are ready for Qe2 and e4.`,
        'Material is level and you have the bigger centre. Aim for e4.',
      ),
    ],
  },
  {
    id: 'scotch',
    name: 'Scotch Game',
    side: 'w',
    against: '1.e4 e5',
    mascot: 'k',
    tagline: 'Rip the centre open now.',
    pitch: 'No slow build-up. You blast the centre on move three and get open lines for all your pieces straight away.',
    stats: { attack: 4, safety: 3, homework: 3 },
    plans: [
      'Push d4 at once and recapture with the knight.',
      'Use the extra space to develop faster.',
      'Chase Black’s pieces with e5 when it comes with a threat.',
    ],
    match: /Scotch/i,
    lines: [
      line(
        'mieses',
        'Kick the knight',
        'Black attacks e4 with 4...Nf6',
        `
e4 | Take the centre.
e5 | Equal.
Nf3 | Attack e5.
Nc6 | Defend.
d4 | The Scotch. Open it up right now.
exd4 | Black takes.
Nxd4 | A strong knight in the middle.
Nf6 | Hits your e4 pawn.
Nxc6 | Trade first, so that the next move comes with tempo.
bxc6 | Taking towards the centre is best.
e5 | Kick the knight.
Qe7 | Black pins the pawn to your king instead of running.
Qe2 | Unpin, and now the knight really is attacked.
Nd5 | It has to move.
c4 | Kick it again. Every push gains space.`,
        'Black’s pieces are tangled up. You have space and the easier development.',
      ),
      line(
        'classical',
        'The bishop duel',
        'Black attacks your knight with 4...Bc5',
        `
e4 | Take the centre.
e5 | Equal.
Nf3 | Attack e5.
Nc6 | Defend.
d4 | Open it up.
exd4 | Take.
Nxd4 | Take back.
Bc5 | Black attacks your knight.
Be3 | Defend it and develop. There’s also a sneaky threat of Nxc6.
Qf6 | A third attacker on d4.
c3 | A solid third defender.
Nge7 | Black develops without blocking the queen.
Bc4 | The best diagonal, aimed at f7.
O-O | Black castles.
O-O | So do you. All your pieces have easy squares.`,
        'You have the better centre. Think about f4 and Kh1, then push.',
      ),
      line(
        'queen-sortie',
        'Punish the early queen',
        'Black goes for e4 with 4...Qh4',
        `
e4 | Take the centre.
e5 | Equal.
Nf3 | Attack e5.
Nc6 | Defend.
d4 | Open it up.
exd4 | Take.
Nxd4 | Take back.
Qh4 | An early queen raid on e4. Greedy.
Nc3 | Defend and develop. Let Black use up time.
Bb4 | Pinning the defender, so e4 is loose again.
Be2 | Give up the pawn. Castling and the open lines matter more.
Qxe4 | Black takes the bait.
Nb5 | Now you threaten Nxc7+, forking king and rook. Black’s queen is too far away to help.`,
        'For one pawn you get a huge lead in development and a real threat on c7. Castle next and hunt the queen.',
      ),
    ],
  },
  {
    id: 'kings-gambit',
    name: 'King’s Gambit',
    side: 'w',
    against: '1.e4 e5',
    mascot: 'p',
    tagline: 'All gas. No brakes.',
    pitch: 'The most romantic opening in chess. It’s a little unsound against perfect play, and enormous fun against humans.',
    stats: { attack: 5, safety: 1, homework: 4 },
    plans: [
      'Give up the f-pawn for the open f-file.',
      'Knight to f3 first, always, to stop ...Qh4+.',
      'Aim everything at f7 before Black gets organised.',
    ],
    match: /King'?s Gambit/i,
    lines: [
      line(
        'kieseritzky',
        'The pawn storm',
        'Black takes and holds on with ...g5',
        `
e4 | Take the centre.
e5 | Equal.
f4 | The King’s Gambit. You want that e-pawn gone.
exf4 | Accepted.
Nf3 | Stop the queen check on h4. This comes first.
g5 | Black guards the extra pawn.
h4 | Break up the chain before it gets settled.
g4 | It runs forward and hits your knight.
Ne5 | Jump into the centre and attack g4 and f7.
Nf6 | Black defends and develops.
Bc4 | Add a second attacker on f7.
d5 | Black shuts the diagonal.
exd5 | Take it.
Bd6 | Black attacks your knight.
d4 | Hold the knight and open the bishop on c1. Now you hit f4.`,
        'A wild, balanced fight. You have the centre and the targets. Castle fast.',
      ),
      line(
        'falkbeer',
        'The counter-punch',
        'Black ignores the pawn and plays 2...d5',
        `
e4 | Take the centre.
e5 | Equal.
f4 | Offer the pawn.
d5 | Black offers one back instead.
exd5 | Take this one. Never take on e5 here, because ...Qh4+ hurts.
exf4 | Now Black takes yours.
Nf3 | Same rule as ever: stop the queen check.
Nf6 | Black goes after d5.
Bc4 | Protect it and develop.
Nxd5 | Black wins it back.
O-O | Your king is safe and your rook already looks at f4.
Be7 | Black hurries to castle.
Bxd5 | Trade the defender.
Qxd5 | Black’s queen comes out early.
d4 | Open your bishop onto f4 and take the centre. Nc3 comes next, hitting the queen.`,
        'You will win back the f4 pawn, and Nc3 will gain time on the queen.',
      ),
      line(
        'declined',
        'The polite refusal',
        'Black declines with 2...Bc5',
        `
e4 | Take the centre.
e5 | Equal.
f4 | Offer the pawn.
Bc5 | Declined. The bishop also stops you castling for now.
Nf3 | Develop. Taking on e5 would run into ...Qh4+.
d6 | Black protects e5.
c3 | Prepare d4 to shut the bishop out.
Nf6 | Black attacks e4.
d4 | Take over the centre and hit the bishop.
exd4 | Black trades.
cxd4 | Now you have the pawn centre everyone dreams of.
Bb4+ | Black checks.
Bd2 | Block with the bishop. Nc3 looks natural, but then ...Nxe4 wins a pawn.`,
        'A big, mobile centre. Bd3 and castling come next, then push e5.',
      ),
    ],
  },
  {
    id: 'caro-kann',
    name: 'Caro-Kann',
    side: 'b',
    against: '1.e4',
    mascot: 'r',
    tagline: 'Very hard to knock out.',
    pitch: 'A tough, simple answer to 1.e4. You get a solid pawn chain and, unlike the French, a good bishop on the outside.',
    stats: { attack: 2, safety: 5, homework: 2 },
    plans: [
      'Support ...d5 with the c-pawn.',
      'Get the c8 bishop out before you play ...e6.',
      'Hit White’s centre with ...c5 later.',
    ],
    match: /Caro/i,
    lines: [
      line(
        'advance',
        'The Advance',
        'White pushes past with 3.e5',
        `
e4 | White takes the centre.
c6 | The Caro-Kann. Prepare ...d5 with a pawn behind it.
d4 | White builds the full centre.
d5 | Challenge it straight away.
e5 | White gains space.
Bf5 | Get the bishop out now, before ...e6 shuts it in. This is the whole idea.
Nf3 | White develops quietly.
e6 | Lock the chain with your bishop on the right side of it.
Be2 | White gets ready to castle.
c5 | Attack the base of White’s chain.
Be3 | White supports d4.
cxd4 | Release the tension at a good moment.
Nxd4 | White recaptures.
Ne7 | Develop, protect the bishop, and head for c6.`,
        'You have a solid position and no bad pieces. Next: ...Nbc6, and pressure on d4 and e5.',
      ),
      line(
        'classical',
        'The Classical',
        'White defends with 3.Nc3',
        `
e4 | White takes the centre.
c6 | Prepare ...d5.
d4 | The full centre.
d5 | Challenge it.
Nc3 | White protects e4.
dxe4 | Take, so your bishop can come out.
Nxe4 | White takes back.
Bf5 | Develop with a threat to the knight.
Ng3 | The knight steps away and hits your bishop.
Bg6 | A safe square, and a useful one.
h4 | White threatens to trap the bishop with h5.
h6 | Make a hole on h7 for it.
Nf3 | White develops.
Nd7 | Stop Ne5 before it becomes annoying.
h5 | White gains space.
Bh7 | Safe and sound.`,
        'Nothing is weak. Play ...e6, ...Ngf6, ...Be7, castle, and then break with ...c5.',
      ),
      line(
        'exchange',
        'The Exchange',
        'White trades with 3.exd5',
        `
e4 | White takes the centre.
c6 | Prepare ...d5.
d4 | The full centre.
d5 | Challenge it.
exd5 | White simplifies.
cxd5 | Take back with the pawn. You keep a pawn in the centre.
Bd3 | White stops your bishop from coming to f5.
Nc6 | Develop and hit d4.
c3 | White protects it.
Nf6 | Develop towards the kingside.
Bf4 | White’s bishop takes the best diagonal.
Bg4 | So yours comes out here instead.
Qb3 | White attacks b7 and d5.
Qd7 | One calm move covers both.`,
        'An easy, equal game. Play ...e6, ...Bd6 to trade bishops, and castle.',
      ),
    ],
  },
  {
    id: 'scandinavian',
    name: 'Scandinavian',
    side: 'b',
    against: '1.e4',
    mascot: 'q',
    tagline: 'Pick the fight on move one.',
    pitch: 'You decide the opening, not White. The same setup works nearly every game, so you can learn it in an afternoon.',
    stats: { attack: 3, safety: 3, homework: 1 },
    plans: [
      'Hit e4 at once with ...d5.',
      'Tuck the queen on a5 and give it a retreat with ...c6.',
      'Bishop out to f5 or g4, then ...e6.',
    ],
    match: /Scandinavian|Center Counter/i,
    lines: [
      line(
        'main',
        'The main setup',
        'White chases the queen with 3.Nc3',
        `
e4 | White takes the centre.
d5 | Challenge it immediately.
exd5 | White nearly always takes.
Qxd5 | Take back. The queen is early, but you know where it’s going.
Nc3 | White gains a move by attacking it.
Qa5 | The safe square. Once White’s d-pawn moves, it pins that knight too.
d4 | White takes the centre.
Nf6 | Develop and guard d5.
Nf3 | White develops.
c6 | Give the queen a way home, and hold d5.
Bc4 | Aiming at f7.
Bf5 | Bishop out before ...e6, as always.
Bd2 | White lines up a discovered attack on your queen.
e6 | Solid. The queen can slip back to d8 or c7 when it’s hit.`,
        'A Caro-Kann style fortress. Develop with ...Bb4 or ...Be7, ...Nbd7, and castle.',
      ),
      line(
        'advance',
        'White runs away',
        'White pushes 2.e5',
        `
e4 | White takes the centre.
d5 | Challenge it.
e5 | White avoids the fight.
Bf5 | A free French with your bishop on the outside. Lovely.
d4 | White supports the chain.
e6 | Lock it in.
Nf3 | White develops.
c5 | Attack the base of the chain.
c3 | White props it up.
Nc6 | More pressure on d4.
Be2 | White gets ready to castle.
Qb6 | Third piece on d4, and it eyes b2 too.`,
        'You are already comfortable. Keep pressing d4 with ...Nge7 and ...Rc8.',
      ),
      line(
        'pin',
        'The fast castle',
        'White plays 3.Nf3 and leaves the queen alone',
        `
e4 | White takes the centre.
d5 | Challenge it.
exd5 | White takes.
Qxd5 | Take back.
Nf3 | White develops but doesn’t hit your queen.
Bg4 | Then pin the knight. Your queen stays in the middle.
Be2 | White breaks the pin.
Nc6 | Get ready to castle long.
d4 | White takes the centre.
O-O-O | King away and a rook on the d-file in one move. Now d4 is under fire.
c4 | White kicks your queen.
Qf5 | It slides over and stays active.
Be3 | White protects d4.
Bxf3 | Remove a defender of d4.
Bxf3 | White recaptures.
Nxd4 | And take the pawn. It was only half protected.`,
        'A sharp game with kings on opposite sides. White gets some activity for the pawn, so stay alert.',
      ),
    ],
  },
  {
    id: 'dragon',
    name: 'Sicilian Dragon',
    side: 'b',
    against: '1.e4',
    mascot: 'b',
    tagline: 'Breathe fire down the diagonal.',
    pitch: 'A fighting reply to 1.e4. Your g7 bishop burns through the middle of the board, and both sides go for the king.',
    stats: { attack: 5, safety: 2, homework: 5 },
    plans: [
      'Trade your c-pawn for White’s d-pawn, then use the c-file.',
      'Bishop on g7. Guard it, because it’s your best piece.',
      'If White castles long, race down the c-file.',
    ],
    match: /Sicilian/i,
    lines: [
      line(
        'classical',
        'The Classical Dragon',
        'White develops quietly with 6.Be2',
        `
e4 | White takes the centre.
c5 | The Sicilian. Fight for d4 from the side.
Nf3 | White prepares d4.
d6 | Stop e5 and open your bishop.
d4 | White opens the centre.
cxd4 | Trade a wing pawn for a centre pawn. That’s the deal.
Nxd4 | White recaptures.
Nf6 | Attack e4.
Nc3 | White protects it.
g6 | Here comes the Dragon.
Be2 | A calm choice.
Bg7 | The Dragon bishop, aimed at the whole board.
O-O | White castles short.
O-O | So do you. No race this time.
Be3 | White develops.
Nc6 | Pressure on d4 and full development.`,
        'Equal and full of life. Use the c-file with ...Rc8 and look for ...d5.',
      ),
      line(
        'yugoslav',
        'The Yugoslav Attack',
        'White goes for your king with Be3, f3 and Qd2',
        `
e4 | White takes the centre.
c5 | The Sicilian.
Nf3 | Preparing d4.
d6 | Stop e5.
d4 | Open the centre.
cxd4 | Trade.
Nxd4 | Recapture.
Nf6 | Attack e4.
Nc3 | Protect.
g6 | The Dragon.
Be3 | White wants Qd2 and Bh6.
Bg7 | Never ...Ng4 here. Bb5+ would hurt.
f3 | White locks out your knight.
O-O | Castle anyway. You’ll be faster on the other side.
Qd2 | The battery is ready.
Nc6 | Pressure on d4.
Bc4 | White stops ...d5 and eyes f7.
Bd7 | Clear the way for the rook.
O-O-O | Opposite sides. The race is on.
Rc8 | First rook on the c-file, pointing at White’s king.`,
        'It’s a race. Play ...Ne5 to hit the bishop, then ...Nc4, and give up a rook on c3 if it breaks the king open.',
      ),
      line(
        'alapin',
        'Against the Alapin',
        'White sidesteps with 2.c3',
        `
e4 | White takes the centre.
c5 | The Sicilian.
c3 | White wants a pawn on d4 with another behind it.
Nf6 | Attack e4 at once, since the knight can’t come to c3 to guard it.
e5 | White kicks the knight.
Nd5 | A great square that no pawn can easily challenge.
d4 | White gets the centre.
cxd4 | Trade it down.
Nf3 | White develops before taking back.
Nc6 | More pressure.
cxd4 | White takes back.
d6 | Chip away at the last big pawn.
Bc4 | White hits the knight.
Nb6 | Step back and hit the bishop in return.`,
        'White’s centre is about to be exchanged off. Take on e5 and enjoy easy equality.',
      ),
    ],
  },
  {
    id: 'french',
    name: 'French Defence',
    side: 'b',
    against: '1.e4',
    mascot: 'p',
    tagline: 'Let them come. Then hit back.',
    pitch: 'You give White space on purpose, then tear at the pawn chain from both ends. Great if you like counterattacks.',
    stats: { attack: 3, safety: 4, homework: 3 },
    plans: [
      'Let White build a chain, then hit its base with ...c5.',
      'Queen to b6 to lean on d4 and b2.',
      'Find a job for the c8 bishop, or trade it.',
    ],
    match: /French/i,
    lines: [
      line(
        'advance',
        'The Advance',
        'White pushes 3.e5',
        `
e4 | White takes the centre.
e6 | The French. Prepare ...d5.
d4 | The full centre.
d5 | Challenge it.
e5 | White locks the middle.
c5 | Hit the base of the chain right away.
c3 | White props up d4.
Nc6 | Second attacker on d4.
Nf3 | Second defender.
Qb6 | Third attacker, and b2 is in your sights.
Be2 | White gets ready to castle.
cxd4 | Open the c-file at the right time.
cxd4 | White recaptures.
Nge7 | The knight is heading for f5, to hit d4 again.`,
        'White is tied to d4. Play ...Nf5, and keep asking questions.',
      ),
      line(
        'classical',
        'The Classical',
        'White plays 3.Nc3 and 4.Bg5',
        `
e4 | White takes the centre.
e6 | Prepare ...d5.
d4 | The full centre.
d5 | Challenge it.
Nc3 | White protects e4.
Nf6 | Attack e4 again.
Bg5 | White pins the knight.
Be7 | Break the pin.
e5 | White kicks the knight.
Nfd7 | Step back and offer to trade bishops.
Bxe7 | The dark-squared bishops come off.
Qxe7 | The queen takes a good post.
f4 | White supports e5.
O-O | King safe first.
Nf3 | White develops.
c5 | And now the thematic punch at d4.`,
        'You have clear targets on d4 and e5. Follow with ...Nc6 and ...f6.',
      ),
      line(
        'exchange',
        'The Exchange',
        'White trades with 3.exd5',
        `
e4 | White takes the centre.
e6 | Prepare ...d5.
d4 | The full centre.
d5 | Challenge it.
exd5 | White simplifies.
exd5 | Your problem bishop is suddenly free. Good news.
Nf3 | White develops.
Nf6 | So do you.
Bd3 | Aiming at h7.
Bd6 | Aiming at h2.
O-O | White castles.
O-O | You castle.
Bg5 | White pins your knight.
Bg4 | Return the favour.`,
        'A symmetrical game where the more active player wins. Aim for ...Nbd7, ...c6 and ...Qc7.',
      ),
    ],
  },
  {
    id: 'qgd',
    name: 'Queen’s Gambit Declined',
    side: 'b',
    against: '1.d4',
    mascot: 'k',
    tagline: 'The classic wall.',
    pitch: 'The answer world champions trust against 1.d4. Hold the centre, castle, and let White overreach. It also hides a famous trap.',
    stats: { attack: 2, safety: 5, homework: 2 },
    plans: [
      'Hold d5 with ...e6.',
      'Knight f6, bishop e7, castle. Same every time.',
      'Free yourself with ...c5 when you’re ready.',
    ],
    match: /Queen'?s Gambit Declined|Queen'?s Pawn|London/i,
    lines: [
      line(
        'orthodox',
        'The classic wall',
        'White pins your knight with Bg5',
        `
d4 | White takes the centre.
d5 | Take your share.
c4 | The Queen’s Gambit.
e6 | Declined. d5 is rock solid now.
Nc3 | White adds pressure.
Nf6 | You add a defender.
Bg5 | White pins it.
Be7 | Break the pin.
e3 | White opens the other bishop.
O-O | Castle early.
Nf3 | White develops.
h6 | Ask the bishop where it’s going.
Bh4 | It keeps the pin.
b6 | Give your problem bishop a new home on b7.`,
        'A setup that has held for over a century. ...Bb7, ...Nbd7 and then ...c5.',
      ),
      line(
        'elephant',
        'The Elephant Trap',
        'White thinks d5 is a free pawn',
        `
d4 | White takes the centre.
d5 | Take your share.
c4 | The Queen’s Gambit.
e6 | Declined.
Nc3 | Pressure on d5.
Nf6 | Defend.
Bg5 | The pin. White thinks your knight can’t move.
Nbd7 | The bait. It looks like d5 is hanging.
cxd5 | White goes for it.
exd5 | Take back and look innocent.
Nxd5 | White grabs the “free” pawn.
Nxd5 | Break the pin by ignoring it. Yes, really.
Bxd8 | White takes your queen.
Bb4+ | Check, and the only way to block is with the queen.
Qd2 | Forced.
Bxd2+ | Take the queen back.
Kxd2 | White recaptures.
Kxd8 | And take the bishop. Count it up: you’re a piece ahead.`,
        'You’ve won a knight for a pawn. This trap has been catching people since the 1800s.',
      ),
      line(
        'london',
        'Against the London',
        'White skips c4 and plays 2.Bf4',
        `
d4 | White takes the centre.
d5 | Take your share.
Bf4 | The London. You’ll see this a lot.
Nf6 | Develop.
e3 | White builds the pyramid.
c5 | Attack it before it’s finished.
c3 | White holds.
Nc6 | More pressure on d4.
Nd2 | White develops.
e6 | Open the bishop.
Ngf3 | White completes the setup.
Bd6 | Offer to trade White’s favourite bishop.
Bg3 | White keeps it.
O-O | Castle.
Bd3 | Aiming at h7.
b6 | The other bishop goes to b7, and now everything points at the centre.`,
        'Their best piece has been neutralised. Play ...Bb7 and ...Ne7, and look for ...Ne4.',
      ),
    ],
  },
  {
    id: 'kings-indian',
    name: 'King’s Indian',
    side: 'b',
    against: '1.d4',
    mascot: 'n',
    tagline: 'Give them the centre. Then take the king.',
    pitch: 'Let White have everything, castle, then throw your kingside pawns at the king. The choice of attackers for eighty years.',
    stats: { attack: 5, safety: 2, homework: 4 },
    plans: [
      'Knight f6, bishop g7, castle. White’s moves hardly matter yet.',
      'Strike with ...e5.',
      'When White closes it with d5, play ...f5 and attack.',
    ],
    match: /King'?s Indian/i,
    lines: [
      line(
        'classical',
        'The Classical',
        'White takes the whole centre',
        `
d4 | White takes the centre.
Nf6 | Stop e4 for a moment.
c4 | White takes more.
g6 | Let them. Your bishop is going to g7.
Nc3 | White wants e4.
Bg7 | Aim at the centre from far away.
e4 | White has a huge centre.
d6 | Stop e5 and get ready to strike.
Nf3 | White develops.
O-O | King safe. Now the fight can start.
Be2 | White gets ready to castle.
e5 | The strike. It isn’t a free pawn, because the queens come off and you win it back.
O-O | White castles.
Nc6 | Force White to decide in the centre.
d5 | White closes it.
Ne7 | The knight heads for the kingside, where you’ll attack.`,
        'Now play ...Nd7 (or ...Ne8), ...f5, ...f4 and ...g5. White attacks on the queenside. You attack the king.',
      ),
      line(
        'samisch',
        'Against the Sämisch',
        'White builds a wall with f3',
        `
d4 | White takes the centre.
Nf6 | Develop.
c4 | More space.
g6 | Heading for g7.
Nc3 | White wants e4.
Bg7 | The bishop lands.
e4 | The big centre.
d6 | Hold e5.
f3 | The wall. Solid, but it takes f3 away from the knight.
O-O | Castle.
Be3 | White lines up Qd2.
e5 | Strike.
d5 | White closes the middle.
Nh5 | Clear the way for the f-pawn and eye f4.
Qd2 | White prepares to castle long.
f5 | There it is. Your attack is under way.`,
        'You are first to open lines. Take on e4 or push ...f4, depending on where White’s king goes.',
      ),
      line(
        'quiet',
        'Against quiet setups',
        'White plays the London or something slow',
        `
d4 | White takes the centre.
Nf6 | Same start.
Bf4 | A London. No problem.
g6 | Your setup doesn’t change.
e3 | White’s pyramid.
Bg7 | The bishop lands.
Nf3 | White develops.
O-O | Castle.
Be2 | White gets ready.
d6 | Prepare ...e5, which will also hit the f4 bishop.
h3 | White makes a hole for it.
Nbd7 | Back up the push.
O-O | White castles.
Qe8 | Now ...e5 is coming, with the queen behind it.`,
        'Play ...e5 with tempo on the bishop, then expand on the kingside as usual.',
      ),
    ],
  },
]

export const openingById = (id: string) => OPENINGS.find((o) => o.id === id)

/** The lesson that covers an opening from your games, for the side you played. */
export const lessonFor = (name: string, side: Color) => OPENINGS.find((o) => o.side === side && o.match.test(name))
