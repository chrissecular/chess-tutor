import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Chess } from 'chess.js'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { PieceKind } from '../../lib/pieceShapes'
import type { Color } from '../../lib/types'
import { MATERIAL } from './geometry'
import { hasWebGL, Lights, Piece3D, reducedMotion } from './Piece3D'

/** Paul Morphy against the Duke and the Count, at the Paris Opera, 1858. */
const OPERA =
  'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'

interface Actor {
  kind: PieceKind
  color: Color
  home: string
}
interface Beat {
  /** Piece index -> square it goes to. */
  moves: { who: number; to: string }[]
  taken: number | null
}

const at = (square: string) => new THREE.Vector3(square.charCodeAt(0) - 100.5, 0, 4.5 - +square[1])

function choreograph(): { cast: Actor[]; beats: Beat[]; loser: number } {
  const chess = new Chess()
  const cast: Actor[] = []
  const on = new Map<string, number>()
  for (const cell of chess.board().flat()) {
    if (!cell) continue
    on.set(cell.square, cast.length)
    cast.push({ kind: cell.type, color: cell.color, home: cell.square })
  }
  const beats = OPERA.split(' ').map((san): Beat => {
    const m = chess.move(san)
    const taken = on.get(m.to) ?? null
    const who = on.get(m.from)!
    const moves = [{ who, to: m.to as string }]
    on.delete(m.from)
    on.set(m.to, who)
    if (m.isQueensideCastle() || m.isKingsideCastle()) {
      const rank = m.to[1]
      const [from, to] = m.isKingsideCastle() ? [`h${rank}`, `f${rank}`] : [`a${rank}`, `d${rank}`]
      const rook = on.get(from)!
      on.delete(from)
      on.set(to, rook)
      moves.push({ who: rook, to })
    }
    return { moves, taken }
  })
  return { cast, beats, loser: on.get('e8')! }
}

const BEAT = 1.15
const DROP = 1.9
const REST = 4

function Game() {
  const { cast, beats, loser } = useMemo(choreograph, [])
  const groups = useRef<(THREE.Group | null)[]>([])
  const still = useMemo(reducedMotion, [])
  const run = useRef({
    time: 0,
    beat: -1,
    from: cast.map((c) => at(c.home)),
    to: cast.map((c) => at(c.home)),
    fly: new Map<number, { v: THREE.Vector3; spin: THREE.Vector3 }>(),
    hit: false,
  })

  const reset = () => {
    const r = run.current
    r.time = 0
    r.beat = -1
    r.fly.clear()
    cast.forEach((c, i) => {
      r.from[i] = at(c.home)
      r.to[i] = at(c.home)
      const g = groups.current[i]
      if (!g) return
      g.visible = true
      g.rotation.set(0, turn(c), 0)
      g.position.copy(r.to[i])
      if (!still) g.position.y = 12
    })
  }
  useLayoutEffect(() => {
    reset()
    if (!still) return
    // One frozen moment from the middle of the game, for people who prefer less motion.
    const spot = cast.map((c) => at(c.home))
    beats.slice(0, 17).forEach((b) => {
      if (b.taken !== null) groups.current[b.taken]!.visible = false
      for (const m of b.moves) spot[m.who] = at(m.to)
    })
    spot.forEach((p, i) => groups.current[i]?.position.copy(p))
  })

  useFrame((_, rawDelta) => {
    if (still) return
    const delta = Math.min(rawDelta, 0.05)
    const r = run.current
    r.time += delta

    if (r.time < DROP) {
      cast.forEach((c, i) => {
        const g = groups.current[i]!
        const file = c.home.charCodeAt(0) - 97
        const wait = file * 0.05 + (c.color === 'w' ? 0 : 0.25) + (/[27]/.test(c.home[1]) ? 0 : 0.12)
        g.position.y = 12 * (1 - bounce(THREE.MathUtils.clamp((r.time - wait) / 0.95, 0, 1)))
      })
      return
    }

    const clock = (r.time - DROP) / BEAT
    const beat = Math.floor(clock)
    if (beat >= beats.length) {
      // Checkmate: the king goes over, then everyone comes back for another show.
      settle(r, beats[beats.length - 1], groups.current)
      const fall = Math.min(1, (r.time - DROP - beats.length * BEAT) / 0.9)
      const king = groups.current[loser]!
      king.rotation.z = bounce(fall) * (Math.PI / 2) * 0.96
      king.position.y = Math.sin(fall * Math.PI) * 0.2 + bounce(fall) * 0.34
      if (r.time > DROP + beats.length * BEAT + REST) reset()
    } else {
      if (beat !== r.beat) {
        if (r.beat >= 0) settle(r, beats[r.beat], groups.current)
        r.beat = beat
        r.hit = false
        for (const m of beats[beat].moves) {
          r.from[m.who] = groups.current[m.who]!.position.clone().setY(0)
          r.to[m.who] = at(m.to)
        }
      }
      const { moves, taken } = beats[beat]
      const t = Math.min(1, (clock - beat) / 0.5)
      const ease = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
      for (const { who } of moves) {
        const g = groups.current[who]!
        g.position.lerpVectors(r.from[who], r.to[who], ease)
        g.position.y = Math.sin(Math.PI * ease) * (cast[who].kind === 'n' ? 1.5 : 0.55)
      }
      if (taken !== null && t > 0.62 && !r.hit) {
        r.hit = true
        const push = r.to[moves[0].who].clone().sub(r.from[moves[0].who]).normalize()
        r.fly.set(taken, {
          v: new THREE.Vector3(push.x * 5 + (Math.random() - 0.5) * 2, 7.5, push.z * 5),
          spin: new THREE.Vector3(8 + Math.random() * 5, Math.random() * 5, -7),
        })
      }
    }

    for (const [i, f] of r.fly) {
      const g = groups.current[i]!
      f.v.y -= 19 * delta
      g.position.addScaledVector(f.v, delta)
      g.rotation.x += f.spin.x * delta
      g.rotation.y += f.spin.y * delta
      g.rotation.z += f.spin.z * delta
      if (g.position.y < -14) {
        g.visible = false
        r.fly.delete(i)
      }
    }
  })

  return cast.map((c, i) => (
    <Piece3D
      key={i}
      kind={c.kind}
      color={c.color}
      ref={(g: THREE.Group | null) => {
        groups.current[i] = g
      }}
    />
  ))
}

/** Knights are turned three-quarters, so the camera catches the profile. */
const turn = (c: Actor) => (c.kind !== 'n' ? 0 : c.color === 'w' ? 3.55 : 0.85)

function settle(r: { to: THREE.Vector3[] }, beat: Beat, groups: (THREE.Group | null)[]) {
  for (const { who, to } of beat.moves) {
    r.to[who] = at(to)
    groups[who]!.position.copy(r.to[who])
  }
}

function bounce(t: number): number {
  const n = 7.5625
  const d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
  return n * (t -= 2.625 / d) * t + 0.984375
}

function Floor() {
  const light = useRef<THREE.InstancedMesh>(null)
  const dark = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    let l = 0
    let d = 0
    for (let i = 0; i < 64; i++) {
      const [x, z] = [i % 8, Math.floor(i / 8)]
      m.setPosition(x - 3.5, -0.1, z - 3.5)
      if ((x + z) % 2) dark.current!.setMatrixAt(d++, m)
      else light.current!.setMatrixAt(l++, m)
    }
    light.current!.instanceMatrix.needsUpdate = true
    dark.current!.instanceMatrix.needsUpdate = true
  }, [])
  const tile = useMemo(() => new THREE.BoxGeometry(1, 0.2, 1), [])
  return (
    <>
      <instancedMesh ref={light} args={[tile, MATERIAL.light, 32]} receiveShadow />
      <instancedMesh ref={dark} args={[tile, MATERIAL.dark, 32]} receiveShadow />
      <mesh material={MATERIAL.ink} position={[0, -0.22, 0]}>
        <boxGeometry args={[8.7, 0.42, 8.7]} />
      </mesh>
    </>
  )
}

function Rig({ dive }: { dive: boolean }) {
  const { camera, size } = useThree()
  const still = useMemo(reducedMotion, [])
  const pull = useRef(0)
  const look = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock, pointer }, delta) => {
    const narrow = size.width / size.height < 0.9
    const t = still ? 0 : clock.elapsedTime
    pull.current = THREE.MathUtils.damp(pull.current, dive ? 1 : 0, 5, delta)
    const angle = 0.62 + Math.sin(t * 0.12) * 0.22 + (still ? 0 : pointer.x * 0.12)
    const radius = (narrow ? 19 : 13) * (1 - pull.current * 0.82)
    const height = (narrow ? 10.5 : 6.6) + (still ? 0 : pointer.y * -0.5) - pull.current * 3.6
    camera.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius)
    look.set((narrow ? 0 : -3) * (1 - pull.current), narrow ? -1.1 : 1.1, 0)
    camera.lookAt(look)
  })
  return null
}

export default function TitleScene({ dive }: { dive: boolean }) {
  const ok = useMemo(hasWebGL, [])
  if (!ok) return null
  return (
    <Canvas shadows="basic" dpr={[1, 2]} camera={{ fov: 38 }} gl={{ alpha: true, antialias: true }} flat aria-hidden>
      <Lights shadows />
      <Rig dive={dive} />
      <Floor />
      <Game />
    </Canvas>
  )
}
