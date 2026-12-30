import { Canvas, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { PieceKind } from '../../lib/pieceShapes'
import type { Color } from '../../lib/types'
import { MATERIAL } from './geometry'
import { hasWebGL, Lights, Piece3D, reducedMotion } from './Piece3D'

/** Short pieces get a lift, so a pawn owns the stage as much as a queen. */
const SIZE: Record<PieceKind, number> = { p: 1.5, n: 1.25, b: 1.2, r: 1.42, q: 1.1, k: 1 }

function Spinner({ kind, color }: { kind: PieceKind; color: Color }) {
  const group = useRef<THREE.Group>(null)
  const born = useRef(0)
  const still = useMemo(reducedMotion, [])
  useFrame(({ clock }) => {
    const g = group.current
    if (!g || still) return
    born.current ||= clock.elapsedTime
    const age = clock.elapsedTime - born.current
    const enter = 1 - Math.exp(-age * 7)
    // Lands with a fast whirl that winds down into a slow turn.
    g.rotation.y = -0.6 + age * 0.55 - (1 - enter) * 9
    g.position.y = (1 - enter) * 3 + Math.sin(age * 1.6) * 0.03
    g.scale.setScalar((0.6 + 0.4 * enter) * SIZE[kind])
  })
  return (
    <group ref={group} rotation={[0, -0.6, 0]} scale={SIZE[kind]}>
      <Piece3D kind={kind} color={color} />
    </group>
  )
}

/** One piece on a turntable, for choosing an opening like you'd choose a fighter. */
export default function Mascot({ kind, color, id }: { kind: PieceKind; color: Color; id: string }) {
  const ok = useMemo(hasWebGL, [])
  if (!ok) return null
  return (
    <Canvas shadows="basic" dpr={[1, 2]} camera={{ fov: 26, position: [0, 2.3, 6.2] }} flat onCreated={({ camera }) => camera.lookAt(0, 0.8, 0)} aria-hidden>
      <Lights shadows />
      <Spinner key={id} kind={kind} color={color} />
      <mesh material={MATERIAL.dark} position={[0, -0.09, 0]} receiveShadow>
        <cylinderGeometry args={[0.72, 0.8, 0.18, 56]} />
      </mesh>
      <mesh material={MATERIAL.line} position={[0, -0.09, 0]}>
        <cylinderGeometry args={[0.76, 0.84, 0.25, 56]} />
      </mesh>
    </Canvas>
  )
}
