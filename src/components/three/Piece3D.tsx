import type { ThreeElements } from '@react-three/fiber'
import type { PieceKind } from '../../lib/pieceShapes'
import type { Color } from '../../lib/types'
import { MATERIAL, pieceGeometry } from './geometry'

export function Piece3D({ kind, color, ...group }: { kind: PieceKind; color: Color } & ThreeElements['group']) {
  const { body, line } = pieceGeometry(kind)
  return (
    <group {...group}>
      <mesh geometry={body} material={MATERIAL[color]} castShadow />
      <mesh geometry={line} material={MATERIAL.line} />
    </group>
  )
}

export function Lights({ shadows }: { shadows?: boolean }) {
  return (
    <>
      <ambientLight intensity={1.1} />
      <directionalLight
        position={[-5, 9, 6]}
        intensity={2.4}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-bias={-0.0008}
        shadow-normalBias={0.03}
      />
    </>
  )
}

let webgl: boolean | undefined
/** Not every browser has WebGL. Without it the page simply goes without the 3D. Asked once. */
export function hasWebGL(): boolean {
  if (webgl === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2')
      webgl = !!gl
      gl?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      webgl = false
    }
  }
  return webgl
}
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
