import * as THREE from 'three'
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PIECES, type PieceKind } from '../../lib/pieceShapes'

type Pt = [radius: number, height: number]

/** Points along a quadratic curve, for waists and flares. */
const bend = (a: Pt, pull: Pt, b: Pt, n = 10): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const mix = (k: 0 | 1) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * pull[k] + t ** 2 * b[k]
    return [mix(0), mix(1)]
  })
/** Points around an ellipse on the axis, from angle `from` (degrees up from straight down) to the top. */
const dome = (y: number, rx: number, ry: number, from: number, to = 180, n = 16): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / n) * Math.PI) / 180
    return [Math.max(0, Math.sin(angle) * rx), y - Math.cos(angle) * ry]
  })

/** Lathe profiles, on a board whose squares are 1 wide. */
const FOOT: Pt[] = [[0, 0], [0.38, 0], ...bend([0.38, 0], [0.43, 0.07], [0.38, 0.14], 5), [0.33, 0.16]]
const collar = (y: number, r: number): Pt[] => bend([r * 0.7, y - 0.04], [r * 1.35, y + 0.01], [r * 0.7, y + 0.06], 6)
const PROFILE: Record<Exclude<PieceKind, 'n'>, Pt[]> = {
  p: [...FOOT, ...bend([0.31, 0.17], [0.15, 0.26], [0.14, 0.55]), ...collar(0.59, 0.27), ...dome(0.86, 0.235, 0.23, 38)],
  r: [...FOOT, ...bend([0.32, 0.17], [0.2, 0.3], [0.22, 0.76]), ...bend([0.22, 0.76], [0.32, 0.8], [0.33, 0.9], 5), [0.33, 1.02], [0.24, 1.02], [0.24, 0.96], [0, 0.96]],
  b: [...FOOT, ...bend([0.31, 0.17], [0.15, 0.28], [0.145, 0.73]), ...collar(0.78, 0.29), ...dome(1.09, 0.235, 0.29, 40)],
  q: [...FOOT, ...bend([0.33, 0.17], [0.16, 0.32], [0.155, 0.87]), ...collar(0.93, 0.31), ...bend([0.17, 1.0], [0.2, 1.26], [0.35, 1.42]), [0.27, 1.4], ...bend([0.2, 1.38], [0.12, 1.44], [0, 1.45], 5)],
  k: [...FOOT, ...bend([0.34, 0.17], [0.17, 0.32], [0.165, 0.91]), ...collar(0.97, 0.32), ...bend([0.18, 1.04], [0.2, 1.24], [0.31, 1.44]), ...bend([0.31, 1.44], [0.24, 1.56], [0, 1.58], 8)],
}

const plain = (g: THREE.BufferGeometry) => {
  const flat = g.index ? g.toNonIndexed() : g
  for (const name of Object.keys(flat.attributes)) if (name !== 'position' && name !== 'normal') flat.deleteAttribute(name)
  return flat
}

function build(kind: PieceKind): THREE.BufferGeometry {
  if (kind === 'n') return knight()
  const parts = [plain(new THREE.LatheGeometry(PROFILE[kind].map(([x, y]) => new THREE.Vector2(x, y)), 40))]
  if (kind === 'r') {
    for (let i = 0; i < 6; i++) {
      const block = new THREE.BoxGeometry(0.12, 0.13, 0.2)
      block.translate(0.275, 1.06, 0)
      block.rotateY((i * Math.PI) / 3)
      parts.push(plain(block))
    }
  }
  if (kind === 'q') {
    for (let i = 0; i < 8; i++) {
      const pearl = new THREE.SphereGeometry(0.075, 14, 12)
      pearl.translate(0.32, 1.47, 0)
      pearl.rotateY((i * Math.PI) / 4)
      parts.push(plain(pearl))
    }
    parts.push(plain(new THREE.SphereGeometry(0.09, 16, 14).translate(0, 1.52, 0)))
  }
  if (kind === 'k') {
    parts.push(plain(new THREE.BoxGeometry(0.11, 0.34, 0.11).translate(0, 1.72, 0)))
    parts.push(plain(new THREE.BoxGeometry(0.3, 0.11, 0.11).translate(0, 1.75, 0)))
  }
  if (kind === 'b') parts.push(plain(new THREE.SphereGeometry(0.075, 16, 14).translate(0, 1.44, 0)))
  return mergeGeometries(parts)
}

/** The same silhouette the 2D board uses, given depth and stood on a turned base. */
function knight(): THREE.BufferGeometry {
  const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${PIECES.n.body}"/></svg>`)
  const body = new THREE.ExtrudeGeometry(paths[0].toShapes(), {
    depth: 13,
    bevelEnabled: true,
    bevelThickness: 7,
    bevelSize: 5,
    bevelOffset: -5,
    bevelSegments: 4,
    curveSegments: 10,
  })
  body.translate(-50, -91, -6.5)
  body.scale(0.0145, -0.0145, 0.0145)
  // Mirroring in Y turns the faces inside out, so flip the winding back.
  const p = body.attributes.position
  for (let i = 0; i < p.count; i += 3) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    p.setXYZ(i, p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1))
    p.setXYZ(i + 1, x, y, z)
  }
  body.translate(0.02, 0.06, 0)
  body.computeVertexNormals()
  const foot = new THREE.LatheGeometry([...FOOT, [0.3, 0.2] as Pt, [0, 0.22] as Pt].map(([x, y]) => new THREE.Vector2(x, y)), 40)
  return mergeGeometries([plain(body), plain(foot)])
}

/** The silhouette grown along its normals; drawn inside out, it reads as an ink outline. */
function outline(source: THREE.BufferGeometry, width: number): THREE.BufferGeometry {
  const bare = new THREE.BufferGeometry()
  bare.setAttribute('position', source.attributes.position.clone())
  const g = mergeVertices(bare, 1e-3)
  g.computeVertexNormals()
  const p = g.attributes.position
  const n = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) + n.getX(i) * width, p.getY(i) + n.getY(i) * width, p.getZ(i) + n.getZ(i) * width)
  }
  return g
}

const cache = new Map<PieceKind, { body: THREE.BufferGeometry; line: THREE.BufferGeometry }>()
export function pieceGeometry(kind: PieceKind) {
  let entry = cache.get(kind)
  if (!entry) {
    const body = build(kind)
    cache.set(kind, (entry = { body, line: outline(body, 0.03) }))
  }
  return entry
}

/** Three flat steps of light instead of a gradient. */
const steps = new THREE.DataTexture(new Uint8Array([120, 200, 255]), 3, 1, THREE.RedFormat)
steps.minFilter = steps.magFilter = THREE.NearestFilter
steps.needsUpdate = true

const toon = (color: string) => new THREE.MeshToonMaterial({ color, gradientMap: steps })
export const MATERIAL = {
  w: toon('#fff3d6'),
  b: toon('#3d342f'),
  light: toon('#fdf4de'),
  dark: toon('#3f5fe0'),
  ink: new THREE.MeshBasicMaterial({ color: '#17120f' }),
  line: new THREE.MeshBasicMaterial({ color: '#17120f', side: THREE.BackSide }),
}
