import { memo, type ReactNode } from 'react'
import { PIECES, type PieceKind } from '../lib/pieceShapes'
import type { Emblem, Form, Trophy } from '../lib/trophies'
import './trophy.css'

/*
 * Every trophy is one of five shapes with its own picture on it. Colours come from the stylesheet as
 * --m* (the metal), --c* (its shelf's colour) and --e* (the picture), so a trophy that isn't won yet
 * is the same drawing in the dark.
 */

const M = 'var(--m)'
const M_DARK = 'var(--m-dark)'
const M_LIGHT = 'var(--m-light)'
const C = 'var(--c)'
const C_DARK = 'var(--c-dark)'
const INK = 'var(--e-ink)'
const E = 'var(--e)'
const E_DARK = 'var(--e-dark)'
const RED = 'var(--e-red)'
const GREEN = 'var(--e-green)'
const BLUE = 'var(--e-blue)'
const GOLD = 'var(--e-gold)'
const BROWN = 'var(--e-brown)'
const NONE = 'none'

const Chessman = ({ kind }: { kind: PieceKind }) => {
  const { body, detail, dots } = PIECES[kind]
  return (
    <>
      <path d={body} fill={E} />
      <path d={detail} fill={NONE} strokeWidth="4" />
      {dots?.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={INK} stroke={NONE} />)}
    </>
  )
}

const Word = ({ children, size, y = 50 }: { children: string; size: number; y?: number }) => (
  <text x="50" y={y} fontSize={size} strokeWidth="9" className="trophy-word">
    {children}
  </text>
)

const Sword = () => (
  <g transform="rotate(45 50 50)">
    <path d="M50 -4 L59 10 V62 H41 V10Z" fill={E} />
    <path d="M50 2 V62" fill={NONE} strokeWidth="3" />
    <path d="M26 62 H74 V72 H26Z" fill={GOLD} />
    <path d="M44 72 H56 V92 H44Z" fill={BROWN} />
    <circle cx="50" cy="97" r="7" fill={GOLD} />
  </g>
)

/** All in a 100 x 100 box, outlined in ink. */
const EMBLEMS: Record<Emblem, ReactNode> = {
  pawn: <Chessman kind="p" />,
  rook: <Chessman kind="r" />,
  knight: <Chessman kind="n" />,
  king: <Chessman kind="k" />,
  fallen: (
    <>
      <g transform="translate(4 12) rotate(-78 50 50)">
        <Chessman kind="k" />
      </g>
      <path d="M62 14 l5 -12 M78 20 l11 -9 M84 36 l13 -3" fill={NONE} />
    </>
  ),
  board: (
    <>
      <path d="M12 12 H88 V88 H12Z" fill={E} />
      <path d="M12 12H31V31H12ZM50 12H69V31H50ZM31 31H50V50H31ZM69 31H88V50H69ZM12 50H31V69H12ZM50 50H69V69H50ZM31 69H50V88H31ZM69 69H88V88H69Z" fill={INK} stroke={NONE} />
    </>
  ),
  eye: (
    <>
      <path d="M4 52 Q50 4 96 52 Q50 98 4 52Z" fill={E} />
      <circle cx="50" cy="51" r="19" fill={BLUE} />
      <path d="M50 42H59V51H50ZM41 51H50V60H41Z" fill={E} stroke={NONE} />
      <path d="M41 42H50V51H41ZM50 51H59V60H50Z" fill={INK} stroke={NONE} />
      <path d="M22 18 L17 7 M50 8 V-3 M78 18 L83 7" fill={NONE} />
    </>
  ),
  clover: (
    <>
      <path d="M52 52 Q56 80 70 94" fill={NONE} strokeWidth="8" />
      {[0, 90, 180, 270].map((turn) => (
        <path key={turn} transform={`rotate(${turn} 50 46)`} d="M50 46 C30 34 28 10 41 6 C47 4 50 8 50 12 C50 8 53 4 59 6 C72 10 70 34 50 46Z" fill={GREEN} />
      ))}
    </>
  ),
  hat: (
    <>
      <path d="M24 16 Q50 8 76 16 L71 72 H29Z" fill={E_DARK} />
      <path d="M27 50 H73 L71 68 H29Z" fill={RED} />
      <path d="M6 70 Q50 60 94 70 Q92 88 50 88 Q8 88 6 70Z" fill={E} />
    </>
  ),
  hand: (
    <>
      <g fill={NONE}>
        <path d="M37 52 L31 17 M50 50 V9 M63 52 L69 17 M73 62 L88 38 M30 72 L11 52" strokeWidth="21" />
        <path d="M34 48 H70 Q80 58 74 78 Q68 95 50 95 Q34 95 28 74Z" fill={E} strokeWidth="7" />
        <path d="M37 54 L31 17 M50 54 V9 M63 54 L69 17 M71 65 L88 38 M34 76 L11 52" stroke={E} strokeWidth="10" />
      </g>
      <path d="M40 66 Q50 60 64 66 M42 77 Q52 73 60 77" fill={NONE} strokeWidth="4" />
    </>
  ),
  ten: <Word size={78}>10</Word>,
  plusone: <Word size={78}>+1</Word>,
  hash: <Word size={104}>#</Word>,
  thousand: <Word size={46}>1000</Word>,
  fifteen: <Word size={46}>1500</Word>,
  bolt: <path d="M60 2 L16 57 H44 L34 98 L84 38 H55Z" fill={GOLD} />,
  hourglass: (
    <>
      <path d="M24 14 H76 C76 36 60 42 56 50 C60 58 76 64 76 86 H24 C24 64 40 58 44 50 C40 42 24 36 24 14Z" fill={E} />
      <path d="M34 30 H66 C62 38 54 40 50 48 C46 40 38 38 34 30ZM50 62 C58 66 66 72 68 82 H32 C34 72 42 66 50 62Z" fill={GOLD} stroke={NONE} />
      <path d="M16 4 H84 V15 H16ZM16 85 H84 V96 H16Z" fill={BROWN} />
    </>
  ),
  sword: <Sword />,
  slingshot: (
    <>
      <path d="M20 8 Q20 48 50 54 Q80 48 80 8 M50 54 V94" fill={NONE} strokeWidth="27" />
      <path d="M20 8 Q20 48 50 54 Q80 48 80 8 M50 54 V94" fill={NONE} stroke={BROWN} strokeWidth="14" />
      <path d="M20 14 L42 72 M80 14 L58 72" fill={NONE} strokeWidth="13" />
      <path d="M20 14 L42 72 M80 14 L58 72 M12 12 H28 M72 12 H88" fill={NONE} stroke={RED} strokeWidth="6" />
      <circle cx="50" cy="73" r="15" fill={E} />
    </>
  ),
  stopwatch: (
    <>
      <path d="M42 2 H58 V18 H42ZM76 16 L87 27 L80 34 L69 23Z" fill={GOLD} />
      <circle cx="50" cy="57" r="38" fill={E} />
      <path d="M50 57 V29 A28 28 0 0 0 26 43Z" fill={RED} stroke={NONE} />
      <path d="M50 57 V30 M50 57 L30 45" fill={NONE} />
      <circle cx="50" cy="57" r="4" fill={INK} />
    </>
  ),
  disguise: (
    <>
      <path d="M12 16 Q26 4 42 14 M58 14 Q74 4 88 16" fill={NONE} strokeWidth="10" />
      <path d="M42 40 Q36 66 38 70 Q50 82 62 70 Q64 66 58 40Z" fill={RED} />
      <circle cx="26" cy="40" r="19" fill={E} />
      <circle cx="74" cy="40" r="19" fill={E} />
      <path d="M45 40 H55" fill={NONE} />
      <circle cx="30" cy="42" r="5" fill={INK} stroke={NONE} />
      <circle cx="70" cy="42" r="5" fill={INK} stroke={NONE} />
      <path d="M50 74 C42 66 30 72 24 80 C18 86 10 84 6 78 C10 98 40 100 50 88 C60 100 90 98 94 78 C90 84 82 86 76 80 C70 72 58 66 50 74Z" fill={BROWN} />
    </>
  ),
  tower: (
    <>
      <path d="M46 14 H54 C56 44 64 72 84 96 H64 Q60 76 50 76 Q40 76 36 96 H16 C36 72 44 44 46 14Z" fill={E} />
      <path d="M50 0 V14 M36 48 H64 M28 68 H72" fill={NONE} strokeWidth="7" />
    </>
  ),
  owl: (
    <>
      <path d="M22 10 Q36 20 50 20 Q64 20 78 10 Q86 34 82 62 Q78 92 50 92 Q22 92 18 62 Q14 34 22 10Z" fill={E} />
      <path d="M20 50 Q8 66 22 84 Q34 74 30 54ZM80 50 Q92 66 78 84 Q66 74 70 54Z" fill={E_DARK} />
      <circle cx="35" cy="38" r="15" fill={GOLD} />
      <circle cx="65" cy="38" r="15" fill={GOLD} />
      <circle cx="37" cy="39" r="6" fill={INK} stroke={NONE} />
      <circle cx="63" cy="39" r="6" fill={INK} stroke={NONE} />
      <path d="M43 50 H57 L50 63Z" fill={RED} />
      <path d="M42 74 q4 5 8 0 q4 5 8 0" fill={NONE} strokeWidth="4" />
    </>
  ),
  bread: (
    <>
      <path d="M22 46 C2 40 4 10 34 10 H66 C96 10 98 40 78 46 V84 Q78 92 70 92 H30 Q22 92 22 84Z" fill={BROWN} />
      <path d="M32 40 C16 36 18 20 36 20 H64 C82 20 84 36 68 40 V82 H32Z" fill={E} stroke={NONE} />
      <path d="M40 34 a7 7 0 1 0 .1 0ZM60 58 a8 8 0 1 0 .1 0ZM42 64 a5 5 0 1 0 .1 0Z" fill={GREEN} stroke={NONE} />
    </>
  ),
  bubble: (
    <>
      <path d="M10 10 H90 V68 H52 L30 92 V68 H10Z" fill={E} />
      <text x="50" y="40" fontSize="42" className="trophy-word plain">
        HI!
      </text>
    </>
  ),
  lift: (
    <>
      <path d="M14 6 H86 V94 H14Z" fill={E_DARK} />
      <path d="M24 26 H49 V94 H24ZM51 26 H76 V94 H51Z" fill={E} strokeWidth="5" />
      <path d="M36 74 V52 M28 60 L36 50 L45 60 M64 74 V52 M56 60 L64 50 L72 60" fill={NONE} stroke={RED} strokeWidth="6" />
      <path d="M50 10 L57 19 H43Z" fill={GOLD} stroke={NONE} />
    </>
  ),
  peak: (
    <>
      <path d="M2 92 L34 40 L48 58 L62 30 L98 92Z" fill={BLUE} />
      <path d="M62 30 L49 56 L58 52 L64 60 L70 50 L77 56Z" fill={E} />
      <path d="M62 30 V0" fill={NONE} />
      <path d="M62 0 L88 8 L62 17Z" fill={RED} />
    </>
  ),
  cookie: (
    <>
      <path d="M62 10 A42 42 0 1 0 92 48 A14 14 0 0 1 76 34 A15 15 0 0 1 62 10Z" fill={BROWN} />
      <path d="M34 32 h.1 M58 48 h.1 M30 58 h.1 M52 74 h.1 M74 66 h.1 M46 18 h.1" fill={NONE} strokeWidth="13" />
      <path d="M84 8 h.1 M94 22 h.1" fill={NONE} strokeWidth="9" />
    </>
  ),
  fish: (
    <>
      <path d="M66 50 L96 22 Q90 50 96 78Z" fill={BLUE} />
      <path d="M36 28 Q50 6 64 32Z" fill={BLUE} />
      <path d="M4 50 Q32 14 74 50 Q32 88 4 50Z" fill={E} />
      <circle cx="24" cy="45" r="5" fill={INK} stroke={NONE} />
      <path d="M38 34 Q46 50 38 67 M54 44 q4 6 0 13" fill={NONE} strokeWidth="4" />
    </>
  ),
  duck: (
    <>
      <path d="M8 54 Q26 62 42 52 Q26 40 30 24 Q36 4 58 6 Q80 10 78 32 Q77 42 70 48 Q94 54 92 72 Q88 92 52 92 Q10 92 8 54Z" fill={E} />
      <path d="M76 26 Q96 24 98 34 Q90 46 75 40Z" fill={RED} />
      <circle cx="61" cy="25" r="5" fill={INK} stroke={NONE} />
      <path d="M34 64 Q44 82 66 70" fill={NONE} />
    </>
  ),
  horseshoe: (
    <>
      <path d="M26 88 C-4 40 22 8 50 8 C78 8 104 40 74 88" fill={NONE} strokeWidth="28" />
      <path d="M26 88 C-4 40 22 8 50 8 C78 8 104 40 74 88" fill={NONE} stroke={E} strokeWidth="16" />
      <path d="M17 66 h.1 M14 44 h.1 M27 20 h.1 M73 20 h.1 M86 44 h.1 M83 66 h.1" fill={NONE} strokeWidth="6" />
    </>
  ),
  ghost: (
    <>
      <path d="M16 92 V44 C16 18 32 4 50 4 C68 4 84 18 84 44 V92 L72 82 L61 94 L50 82 L39 94 L28 82Z" fill={E} />
      <circle cx="38" cy="42" r="7" fill={INK} stroke={NONE} />
      <circle cx="62" cy="42" r="7" fill={INK} stroke={NONE} />
      <path d="M40 58 Q50 72 60 58Z" fill={RED} strokeWidth="5" />
    </>
  ),
  book: (
    <>
      <path d="M4 24 L50 34 L96 24 V84 L50 94 L4 84Z" fill={RED} />
      <path d="M50 30 Q32 12 10 18 V74 Q32 70 50 86 Q68 70 90 74 V18 Q68 12 50 30Z" fill={E} />
      <path d="M50 30 V86 M20 34 Q32 32 41 40 M20 50 Q32 48 41 56 M80 34 Q68 32 59 40 M80 50 Q68 48 59 56" fill={NONE} strokeWidth="4" />
    </>
  ),
  replay: (
    <>
      <path d="M26 26 A36 36 0 1 1 14 54" fill={NONE} strokeWidth="23" />
      <path d="M26 26 A36 36 0 1 1 14 54" fill={NONE} stroke={E} strokeWidth="12" />
      <path d="M36 2 V42 L4 32Z" fill={E} />
      <path d="M42 36 L68 52 L42 68Z" fill={RED} />
    </>
  ),
  clapper: (
    <>
      <path d="M8 40 H92 V92 H8Z" fill={E} />
      <path d="M6 28 L86 4 L92 22 L12 46Z" fill={E} />
      <path d="M22 23 L36 39 M45 16 L59 32 M68 9 L82 25" fill={NONE} strokeWidth="9" />
      <text x="50" y="68" fontSize="38" className="trophy-word plain">
        2
      </text>
    </>
  ),
  candy: (
    <>
      <path d="M30 38 L4 26 L10 50 L0 70 L30 62ZM70 38 L96 26 L90 50 L100 70 L70 62Z" fill={E} />
      <circle cx="50" cy="50" r="27" fill={RED} />
      <path d="M38 26 Q56 38 44 76 M58 24 Q74 42 62 74" fill={NONE} stroke={E} strokeWidth="8" />
      <circle cx="50" cy="50" r="27" fill={NONE} />
    </>
  ),
  glove: (
    <>
      <path d="M26 66 H72 V92 H26Z" fill={E} />
      <path d="M26 68 C6 54 8 6 48 6 C84 6 94 28 86 50 Q82 64 72 68Z" fill={RED} />
      <path d="M30 30 C34 48 52 50 60 38" fill={NONE} />
      <path d="M48 70 V92" fill={NONE} strokeWidth="4" />
    </>
  ),
  burger: (
    <>
      <path d="M10 78 H90 Q90 94 74 94 H26 Q10 94 10 78Z" fill={GOLD} />
      <path d="M8 64 H92 V78 H8Z" fill={BROWN} />
      <path d="M4 52 H96 L84 66 L72 56 L60 66 L48 56 L36 66 L24 56 L14 66Z" fill={GREEN} />
      <path d="M8 50 C8 20 28 8 50 8 C72 8 92 20 92 50Z" fill={GOLD} />
      <path d="M34 26 l6 -3 M56 20 l6 3 M70 34 l5 4 M46 36 l6 -1" fill={NONE} stroke={E} strokeWidth="5" />
    </>
  ),
  gem: (
    <>
      <path d="M24 12 H76 L98 40 L50 94 L2 40Z" fill={BLUE} />
      <path d="M24 12 H50 L32 40 H2Z" fill={E} stroke={NONE} />
      <path d="M24 12 H76 L98 40 L50 94 L2 40ZM2 40 H98 M24 12 L32 40 L50 94 L68 40 L76 12 M32 40 L50 12 L68 40" fill={NONE} strokeWidth="5" />
    </>
  ),
  elephant: (
    <>
      <path d="M32 18 C8 2 -4 28 4 48 Q14 66 32 54ZM68 18 C92 2 104 28 96 48 Q86 66 68 54Z" fill={E_DARK} />
      <path d="M50 4 C74 4 78 26 74 46 Q70 56 61 58 C61 72 64 78 76 74 V86 C52 94 41 80 39 58 Q30 56 26 46 C22 26 26 4 50 4Z" fill={E} />
      <circle cx="38" cy="33" r="5" fill={INK} stroke={NONE} />
      <circle cx="62" cy="33" r="5" fill={INK} stroke={NONE} />
      <path d="M43 62 H57 M45 72 H58" fill={NONE} strokeWidth="4" />
    </>
  ),
  mic: (
    <g transform="rotate(32 50 50)">
      <path d="M36 44 H64 L58 104 H42Z" fill={E_DARK} />
      <circle cx="50" cy="20" r="28" fill={E} />
      <path d="M31 7 L64 42 M45 -7 L76 26 M69 7 L36 42 M55 -7 L24 26" fill={NONE} strokeWidth="4" />
      <path d="M30 40 H70 V54 H30Z" fill={RED} />
    </g>
  ),
  bulb: (
    <>
      <path d="M36 70 C36 58 20 52 20 32 C20 14 34 2 50 2 C66 2 80 14 80 32 C80 52 64 58 64 70Z" fill={GOLD} />
      <path d="M36 70 H64 V88 Q50 100 36 88Z" fill={E} />
      <path d="M37 79 H63 M42 68 L38 40 L50 50 L62 40 L58 68" fill={NONE} strokeWidth="4" />
    </>
  ),
  nib: (
    <>
      <path d="M50 74 L22 44 L36 4 H64 L78 44Z" fill={E} />
      <path d="M50 74 V38" fill={NONE} strokeWidth="4" />
      <circle cx="50" cy="34" r="7" fill={RED} strokeWidth="4" />
      <path d="M6 88 Q18 74 26 88 T46 88 T66 88 Q78 80 94 90" fill={NONE} />
    </>
  ),
  cap: (
    <>
      <path d="M24 48 V72 Q50 92 76 72 V48Z" fill={E_DARK} />
      <path d="M50 16 L98 40 L50 64 L2 40Z" fill={E} />
      <path d="M50 40 L86 48 V72" fill={NONE} stroke={INK} strokeWidth="8" />
      <path d="M80 70 H92 L95 92 H77Z" fill={GOLD} />
    </>
  ),
  apple: (
    <>
      <path d="M50 28 C40 16 10 18 12 52 C14 82 34 98 50 90 C66 98 86 82 88 52 C90 18 60 16 50 28Z" fill={RED} />
      <path d="M50 28 Q50 12 58 2" fill={NONE} strokeWidth="7" />
      <path d="M56 16 Q70 -2 88 6 Q78 24 56 16Z" fill={GREEN} />
      <path d="M25 46 Q26 36 34 34" fill={NONE} stroke={E} strokeWidth="7" />
    </>
  ),
  boot: (
    <>
      <path d="M28 6 H62 V46 Q92 52 94 78 H28 Q22 50 28 6Z" fill={BROWN} />
      <path d="M26 6 H64 V20 H26Z" fill={E} />
      <path d="M24 78 H96 V92 H52 L48 86 H44 V92 H24Z" fill={E_DARK} />
      <path d="M50 30 H64 M50 41 H64 M10 24 H-2 M12 44 H-4 M10 64 H0" fill={NONE} strokeWidth="5" />
    </>
  ),
  chair: (
    <>
      <path d="M22 52 V20 Q22 4 38 4 H62 Q78 4 78 20 V52Z" fill={E} />
      <path d="M41 6 V50 M59 6 V50" fill={NONE} strokeWidth="4" />
      <path d="M20 52 H80 V72 H20Z" fill={RED} />
      <path d="M4 42 Q4 32 14 32 Q24 32 24 42 V68 H76 V42 Q76 32 86 32 Q96 32 96 42 V88 H4Z" fill={E} />
    </>
  ),
  dumbbell: (
    <g transform="rotate(-24 50 50)">
      <path d="M26 44 H74 V56 H26Z" fill={E} />
      <path d="M14 22 H30 V78 H14ZM70 22 H86 V78 H70Z" fill={RED} />
      <path d="M2 34 H14 V66 H2ZM86 34 H98 V66 H86Z" fill={E} />
    </g>
  ),
}

/** Where the picture goes on each shape: its middle, and how many times its own size. */
const SPOT: Record<Form, [x: number, y: number, scale: number]> = {
  cup: [100, 76, 0.72],
  figure: [100, 82, 1.45],
  medal: [100, 128, 0.7],
  shield: [100, 98, 0.94],
  belt: [100, 134, 0.58],
}

const Plinth = () => (
  <>
    <path d="M52 158 H148 L156 194 H44Z" fill={C} />
    <path d="M124 158 H148 L156 194 H128Z" fill={C_DARK} stroke={NONE} />
    <path d="M52 158 H148 L156 194 H44Z" fill={NONE} />
    <path d="M80 168 H120 V183 H80Z" fill={M} strokeWidth="4" />
  </>
)

const FORMS: Record<Form, ReactNode> = {
  cup: (
    <>
      <g fill={NONE}>
        <path d="M44 42 C-2 32 6 98 66 102 M156 42 C202 32 194 98 134 102" strokeWidth="24" />
        <path d="M44 42 C-2 32 6 98 66 102 M156 42 C202 32 194 98 134 102" stroke={M} strokeWidth="12" />
      </g>
      <path d="M88 122 H112 L110 144 H90Z" fill={M_DARK} />
      <path d="M70 160 Q72 142 100 142 Q128 142 130 160Z" fill={M} />
      <path d="M42 24 H158 C160 88 140 128 100 128 C60 128 40 88 42 24Z" fill={M} />
      <path d="M136 27 H155 C156 86 138 125 102 125 C128 112 138 74 136 27Z" fill={M_DARK} stroke={NONE} />
      <path d="M42 24 H158 C160 88 140 128 100 128 C60 128 40 88 42 24Z" fill={NONE} />
      <path d="M56 46 C57 66 61 82 69 94" fill={NONE} stroke={M_LIGHT} strokeWidth="8" />
      <path d="M34 12 H166 V30 H34Z" fill={M_LIGHT} />
      <Plinth />
    </>
  ),
  figure: (
    <>
      <Plinth />
      <path d="M40 142 H160 V160 H40Z" fill={M_LIGHT} />
    </>
  ),
  medal: (
    <>
      <path d="M44 6 H86 L122 84 H78Z" fill={C} />
      <path d="M156 6 H114 L78 84 H122Z" fill={C_DARK} />
      <circle cx="100" cy="128" r="66" fill={M} />
      <path d="M146.700 81.300 A66 66 0 0 1 53.300 174.700Z" fill={M_DARK} stroke={NONE} />
      <circle cx="100" cy="128" r="66" fill={NONE} />
      <circle cx="100" cy="128" r="50" fill={C} strokeWidth="5" />
      <path d="M58 98 A52 52 0 0 1 82 78" fill={NONE} stroke={M_LIGHT} strokeWidth="6" transform="translate(-7 -6)" />
    </>
  ),
  shield: (
    <>
      <path d="M100 6 L180 26 V96 C180 148 144 180 100 196 C56 180 20 148 20 96 V26Z" fill={M} />
      <path d="M100 6 L180 26 V96 C180 148 144 180 100 196Z" fill={M_DARK} stroke={NONE} />
      <path d="M100 6 L180 26 V96 C180 148 144 180 100 196 C56 180 20 148 20 96 V26Z" fill={NONE} />
      <path d="M100 25 L163 41 V96 C163 137 135 163 100 177 C65 163 37 137 37 96 V41Z" fill={C} strokeWidth="5" />
      <path d="M100 28 L160 43 V96 C160 135 134 160 100 174Z" fill={C_DARK} stroke={NONE} />
    </>
  ),
  belt: (
    <>
      <path d="M0 98 Q100 126 200 98 V152 Q100 180 0 152Z" fill={C} />
      <path d="M0 136 Q100 164 200 136 V152 Q100 180 0 152Z" fill={C_DARK} stroke={NONE} />
      <path d="M0 98 Q100 126 200 98 V152 Q100 180 0 152Z" fill={NONE} />
      <path d="M8 92 L31 97 V167 L8 162ZM192 92 L169 97 V167 L192 162Z" fill={M} />
      <path d="M19.500 116 V145 M180.500 116 V145" fill={NONE} strokeWidth="6" />
      <path d="M68 90 L56 44 L82 62 L100 32 L118 62 L144 44 L132 90Z" fill={M_LIGHT} />
      <circle cx="100" cy="134" r="53" fill={M} />
      <path d="M137.500 96.500 A53 53 0 0 1 62.500 171.500Z" fill={M_DARK} stroke={NONE} />
      <circle cx="100" cy="134" r="53" fill={NONE} />
      <circle cx="100" cy="134" r="40" fill={C} strokeWidth="5" />
    </>
  ),
}

/** One trophy. Decorative: its name always sits beside it. */
export const TrophyArt = memo(function TrophyArt({ trophy, locked = false }: { trophy: Trophy; locked?: boolean }) {
  const { form, metal, shelf, emblem } = trophy
  const [x, y, scale] = SPOT[form]
  return (
    <svg className="trophy-art" viewBox="-4 -4 208 208" data-metal={metal} data-shelf={shelf} data-form={form} data-locked={locked || undefined} aria-hidden>
      <g stroke={INK} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round">
        {FORMS[form]}
        <g transform={`translate(${x} ${y}) scale(${scale}) translate(-50 -50)`}>{EMBLEMS[emblem]}</g>
      </g>
    </svg>
  )
})
