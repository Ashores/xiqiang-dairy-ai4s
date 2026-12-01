import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

type XYZ = [number, number, number]
type PlantOptions = {
  reducedMotion: boolean
  expanded?: boolean
  onAnchor?: (x: number, y: number) => void
  onZoom?: (zoom: number) => void
  onInspect?: () => void
  onContextLoss?: () => void
}

export type PlantView = {
  dispose: () => void
  resetView: () => void
  zoomBy: (factor: number) => void
}

const TAU = Math.PI * 2
const point = ([x, y, z]: XYZ) => new THREE.Vector3(x, y, z)
const vertical = new THREE.Vector3(0, 1, 0)

function coated(color: string, metalness: number, roughness: number) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness })
}

function luminous(color: string, strength: number) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: strength,
    metalness: 0.28,
    roughness: 0.36,
  })
}

// Broad softboxes and narrow window mullions give the curved steel a readable reflection offline.
function studioReflection(renderer: THREE.WebGLRenderer) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const background = ctx.createLinearGradient(0, 0, 0, 512)
  background.addColorStop(0, '#c1e3cf')
  background.addColorStop(0.24, '#889e98')
  background.addColorStop(0.55, '#223e38')
  background.addColorStop(0.71, '#253a36')
  background.addColorStop(1, '#091c18')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, 1024, 512)
  for (const [left, width, top, height, color] of [
    [14, 78, 101, 185, '#e5fff0'],
    [96, 5, 101, 185, '#93b0a8'],
    [148, 67, 48, 233, '#103a30'],
    [192, 11, 56, 222, '#b4fff0'],
    [250, 151, 120, 180, '#edf6ef'],
    [294, 4, 118, 183, '#415451'],
    [351, 6, 118, 183, '#56655c'],
    [406, 34, 95, 230, '#10251f'],
    [485, 78, 107, 167, '#b5cebd'],
    [581, 23, 125, 149, '#23362f'],
    [670, 100, 90, 184, '#ccebdd'],
    [776, 47, 98, 190, '#254139'],
    [847, 90, 73, 227, '#97b6a6'],
    [945, 37, 121, 167, '#0d221e'],
  ] as [number, number, number, number, string][]) {
    ctx.fillStyle = color
    ctx.fillRect(left, top, width, height)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.colorSpace = THREE.SRGBColorSpace
  const generator = new THREE.PMREMGenerator(renderer)
  const environment = generator.fromEquirectangular(texture)
  texture.dispose()
  generator.dispose()
  return environment
}

function roundedRoute(nodes: XYZ[], radius = 0.17) {
  const vertices = nodes.map(point)
  const result = new THREE.CurvePath<THREE.Vector3>()
  let last = vertices[0]
  for (let i = 1; i < vertices.length - 1; i++) {
    const corner = vertices[i]
    const before = vertices[i - 1].clone().sub(corner)
    const after = vertices[i + 1].clone().sub(corner)
    const trim = Math.min(radius, before.length() * 0.4, after.length() * 0.4)
    const start = corner.clone().add(before.normalize().multiplyScalar(trim))
    const end = corner.clone().add(after.normalize().multiplyScalar(trim))
    result.add(new THREE.LineCurve3(last, start))
    result.add(new THREE.QuadraticBezierCurve3(start, corner, end))
    last = end
  }
  result.add(new THREE.LineCurve3(last, vertices[vertices.length - 1]))
  return result
}

function buildPlant() {
  const root = new THREE.Group()
  const metal = coated('#c2d2c9', 0.88, 0.25)
  const chrome = coated('#dae7de', 0.88, 0.19)
  const ribs = coated('#607d70', 0.8, 0.3)
  const cast = coated('#456a5c', 0.67, 0.33)
  const charcoal = coated('#1a322a', 0.52, 0.45)
  const deck = coated('#37544b', 0.58, 0.38)
  const foundation = coated('#15332b', 0.4, 0.45)
  const grout = coated('#607f6d', 0.38, 0.5)
  const copper = coated('#d5a477', 0.58, 0.34)
  const paint = coated('#387c6a', 0.48, 0.31)
  const mint = luminous('#67e8ba', 0.4)
  const lens = luminous('#d3ffeb', 0.7)
  const screen = luminous('#73e7bf', 0.65)
  const bins = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const tankLabels: THREE.CanvasTexture[] = []
  const freeMaterials: THREE.Material[] = []
  const tempMatrix = new THREE.Matrix4()
  const euler = new THREE.Euler()
  const rotation = new THREE.Quaternion()
  const one = new THREE.Vector3(1, 1, 1)

  function put(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    location: XYZ = [0, 0, 0],
    angles: XYZ = [0, 0, 0],
    scale = one,
  ) {
    rotation.setFromEuler(euler.set(...angles))
    tempMatrix.compose(point(location), rotation, scale)
    geometry.applyMatrix4(tempMatrix)
    if (!bins.has(material)) bins.set(material, [])
    bins.get(material)!.push(geometry)
  }
  function box(location: XYZ, size: XYZ, m = metal, angles: XYZ = [0, 0, 0]) {
    put(new THREE.BoxGeometry(...size), m, location, angles)
  }
  function rod(from: XYZ, to: XYZ, r: number, m = chrome, radialSegments = 10) {
    const a = point(from),
      b = point(to),
      delta = b.clone().sub(a)
    const length = delta.length()
    if (length < 0.001) return
    const g = new THREE.CylinderGeometry(r, r, length, radialSegments)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(vertical, delta.normalize()))
    const mid = a.lerp(b, 0.5)
    put(g, m, [mid.x, mid.y, mid.z])
  }
  function cylinder(location: XYZ, r: number, height: number, m = chrome, segments = 32) {
    put(new THREE.CylinderGeometry(r, r, height, segments), m, location)
  }
  function ring(location: XYZ, r: number, thickness: number, m = ribs, flat = true) {
    put(new THREE.TorusGeometry(r, thickness, 6, 48), m, location, flat ? [Math.PI / 2, 0, 0] : [0, 0, 0])
  }
  function pipe(nodes: XYZ[], r: number, m = chrome, curveRadius = 0.17) {
    const path = roundedRoute(nodes, curveRadius)
    put(new THREE.TubeGeometry(path, Math.max(16, nodes.length * 7), r, 10, false), m)
    return path
  }
  function wheel(x: number, y: number, z: number, r: number, m = copper) {
    ring([x, y, z], r, 0.019, m, false)
    rod([x, y, z - 0.1], [x, y, z + 0.025], 0.038, chrome)
    for (let i = 0; i < 3; i++) {
      const a = (i * TAU) / 3
      rod([x, y, z], [x + r * Math.cos(a), y + r * Math.sin(a), z], 0.012, m)
    }
  }
  function contactFoot(x: number, z: number, top: number) {
    cylinder([x, 0.16, z], 0.15, 0.065, charcoal, 16)
    cylinder([x, 0.23, z], 0.108, 0.12, chrome, 16)
    rod([x, 0.24, z], [x, top, z], 0.091, ribs, 14)
  }
  function printedTag(x: number, y: number, z: number, text: string) {
    const surface = document.createElement('canvas')
    surface.width = 256
    surface.height = 90
    const ctx = surface.getContext('2d')!
    ctx.fillStyle = '#2c4036'
    ctx.fillRect(0, 0, 256, 90)
    ctx.strokeStyle = '#9db7a5'
    ctx.lineWidth = 4
    ctx.strokeRect(3, 3, 250, 84)
    ctx.font = 'bold 48px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ecfdf0'
    ctx.fillText(text, 128, 47)
    const texture = new THREE.CanvasTexture(surface)
    texture.colorSpace = THREE.SRGBColorSpace
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.235), material)
    tag.position.set(x, y, z)
    root.add(tag)
    tankLabels.push(texture)
    freeMaterials.push(material)
  }

  // Millimetre-scale details are consolidated by material at the end, keeping the twin inexpensive to draw.
  box([0, -0.005, 0.08], [16.75, 0.26, 5.95], foundation)
  box([0, 0.119, 0.08], [16.68, 0.025, 5.88], deck)
  for (let i = -8; i <= 8; i++) {
    box([i, 0.137, 0.08], [0.014, 0.009, 5.85], charcoal)
  }
  for (let i = -2; i <= 2; i++) {
    box([0, 0.137, i], [16.65, 0.009, 0.014], charcoal)
  }
  for (const z of [-2.78, 2.92]) {
    box([0, 0.15, z], [16.45, 0.014, 0.044], ribs)
  }
  for (const x of [-8.19, 8.19]) {
    box([x, 0.149, 0.07], [0.04, 0.013, 5.69], ribs)
  }
  for (let i = -16; i <= 16; i++) {
    const x = i * 0.49
    box([x, 0.15, 2.8], [0.025, 0.011, i % 4 === 0 ? 0.175 : 0.078], grout)
  }

  function tank(x: number, z: number, r: number, side: number, id: string, selected = false) {
    const bottom = 0.71,
      shoulder = bottom + side,
      top = shoulder + 0.44
    const points = [
      [0.1, bottom - 0.12],
      [0.23, bottom - 0.1],
      [r * 0.62, bottom + 0.17],
      [r * 0.89, bottom + 0.35],
      [r * 0.975, bottom + 0.45],
      [r, bottom + 0.53],
      [r, shoulder],
      [r * 0.993, shoulder + 0.08],
      [r * 0.956, shoulder + 0.16],
      [r * 0.87, shoulder + 0.25],
      [r * 0.74, shoulder + 0.33],
      [r * 0.52, shoulder + 0.4],
      [r * 0.28, top],
      [0.11, top + 0.015],
    ].map(([a, b]) => new THREE.Vector2(a, b))
    put(new THREE.LatheGeometry(points, 72), metal, [x, 0, z])
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2
      contactFoot(x + Math.cos(a) * r * 0.82, z + Math.sin(a) * r * 0.82, 1.22)
    }
    for (const y of [bottom + 0.54, shoulder - 0.1, shoulder + 0.045]) {
      ring([x, y, z], r + 0.012, 0.021, ribs)
    }
    for (const y of [bottom + 1.04, (shoulder + bottom + 0.6) * 0.5 + 0.28]) {
      ring([x, y, z], r + 0.003, 0.009, chrome)
    }
    cylinder([x, top + 0.045, z], 0.34, 0.08, ribs)
    cylinder([x, top + 0.105, z], 0.35, 0.063, chrome)
    cylinder([x, top + 0.19, z], 0.175, 0.13, cast)
    cylinder([x, top + 0.3, z], 0.115, 0.15, chrome)
    cylinder([x, top + 0.4, z], 0.14, 0.069, ribs)
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6
      cylinder([x + Math.cos(a) * 0.3, top + 0.15, z + Math.sin(a) * 0.3], 0.024, 0.05, cast, 6)
    }
    const portX = x - 0.5
    pipe(
      [
        [portX, top - 0.04, z],
        [portX, top + 0.25, z],
        [portX, top + 0.25, z - 0.36],
      ],
      0.052,
    )
    const glassX = x - r * 0.48,
      glassZ = z + r * 0.89
    for (const y of [1.56, 2.44]) {
      rod([glassX, y, glassZ], [glassX, y, glassZ + 0.12], 0.05, ribs)
    }
    rod([glassX, 1.55, glassZ + 0.12], [glassX, 2.45, glassZ + 0.12], 0.032, paint)
    rod([glassX, 1.61, glassZ + 0.159], [glassX, 2.25, glassZ + 0.159], 0.011, mint)
    printedTag(x + 0.15, 2.76, z + r + 0.008, id)
    // Fixed access ladder and arched handholds on the right-hand side.
    const ladderX = x + r + 0.12,
      sideZ = z - 0.05
    for (const offset of [-0.205, 0.205]) {
      const zz = sideZ + offset
      pipe(
        [
          [ladderX, 0.38, zz],
          [ladderX, shoulder + 0.43, zz],
          [ladderX - 0.18, shoulder + 0.6, zz],
          [ladderX - 0.31, shoulder + 0.45, zz],
        ],
        0.026,
      )
      for (const y of [1.19, shoulder - 0.42]) {
        rod([ladderX - 0.26, y, zz], [ladderX, y, zz], 0.029, ribs)
      }
    }
    for (let y = 0.53; y < shoulder + 0.28; y += 0.31) {
      rod([ladderX, y, sideZ - 0.205], [ladderX, y, sideZ + 0.205], 0.023)
    }
    pipe(
      [
        [x, bottom - 0.07, z],
        [x, 0.45, z],
        [x, 0.45, 1.54],
      ],
      0.078,
    )
    pipe(
      [
        [x + 0.28, 1.27, z + r * 0.93],
        [x + 0.28, 1.27, 1.12],
        [x + 0.28, 0.75, 1.12],
        [x + 0.28, 0.75, 2.02],
      ],
      0.058,
    )
    rod([x + 0.28, 0.76, 1.64], [x + 0.28, 1.02, 1.64], 0.052, cast)
    wheel(x + 0.28, 1.03, 1.72, 0.14, selected ? mint : copper)
    cylinder([x - r * 0.73, top + 0.01, z + 0.18], 0.07, 0.21, cast, 16)
    cylinder([x - r * 0.73, top + 0.15, z + 0.18], 0.062, 0.075, selected ? mint : lens, 16)
    return top
  }
  tank(-4.45, -0.45, 1.07, 2.82, 'F-01')
  const activeTop = tank(-0.9, -0.45, 1.25, 3.13, 'F-02', true)
  tank(2.64, -0.45, 1.08, 2.8, 'F-03')

  // Rear service gantry, grated walkway and continuous safety rails.
  box([-0.7, 2.87, -2.25], [11.6, 0.13, 0.93], charcoal)
  for (let x = -6.44; x < 5.07; x += 0.22) {
    box([x, 2.952, -2.25], [0.045, 0.032, 0.84], ribs)
  }
  for (const x of [-6.38, -3.65, -0.9, 1.85, 4.87]) {
    box([x, 1.49, -2.53], [0.12, 2.67, 0.11], cast)
    rod([x, 2.91, -2.66], [x, 3.78, -2.66], 0.035)
    rod([x - 0.3, 2.44, -2.53], [x, 2.83, -2.53], 0.054, ribs)
  }
  for (const h of [3.31, 3.76]) {
    rod([-6.39, h, -2.66], [4.92, h, -2.66], 0.034)
    rod([4.92, h, -2.66], [4.92, h, -1.94], 0.034)
  }
  for (let i = 0; i < 10; i++) {
    const y = 0.34 + i * 0.285
    const z = 0.66 - i * 0.3
    box([-6.7, y, z], [0.88, 0.06, 0.25], ribs)
  }
  for (const x of [-7.14, -6.26]) {
    rod([x, 0.16, 0.94], [x, 2.86, -1.97], 0.068, cast)
    for (const f of [0, 0.5, 1]) {
      const y = 0.39 + f * 2.53,
        z = 0.73 - f * 2.76
      rod([x, y, z], [x, y + 0.69, z], 0.03)
    }
    rod([x, 1.08, 0.73], [x, 3.6, -2.03], 0.034)
  }

  // Twin product / wash headers. Their geometry is also used by the moving data packets.
  const productRoute = pipe(
    [
      [-7.6, 0.42, 1.03],
      [-7.6, 0.42, 1.62],
      [5.6, 0.42, 1.62],
      [5.6, 0.42, 0.7],
      [6.15, 0.42, 0.7],
      [6.15, 1.47, 0.7],
    ],
    0.09,
  )
  const washRoute = pipe(
    [
      [-6.9, 0.39, 2.18],
      [-6.9, 0.74, 2.18],
      [6.52, 0.74, 2.18],
      [6.52, 0.74, 1.26],
      [6.52, 1.44, 1.26],
    ],
    0.074,
    ribs,
  )
  for (let x = -6.0; x < 5.5; x += 1.9) {
    for (const [z, h] of [
      [1.62, 0.42],
      [2.18, 0.74],
    ]) {
      box([x, h * 0.53, z], [0.1, h * 0.8, 0.1], cast)
      rod([x - 0.042, h, z], [x + 0.045, h, z], 0.128, ribs, 14)
      box([x, 0.157, z], [0.32, 0.03, 0.26], charcoal)
    }
  }
  const overhead = pipe(
    [
      [-6.9, 2.75, -2.15],
      [-6.9, 4.41, -2.15],
      [4.78, 4.41, -2.15],
      [4.78, 2.0, -2.15],
      [5.37, 2.0, -2.15],
      [5.37, 1.85, -2.15],
      [5.37, 1.85, -1.13],
    ],
    0.072,
  )
  pipe(
    [
      [-6.6, 3.18, -2.35],
      [-6.6, 4.15, -2.35],
      [4.53, 4.15, -2.35],
      [4.53, 1.48, -2.35],
      [6.63, 1.48, -2.35],
      [6.63, 1.48, -1.13],
    ],
    0.058,
    ribs,
  )
  for (const [x, y] of [
    [-4.45, 3.85],
    [-0.9, 4.15],
    [2.64, 3.8],
  ]) {
    pipe(
      [
        [x + 0.43, 4.41, -2.15],
        [x + 0.43, 4.41, -1.25],
        [x + 0.43, y, -1.03],
      ],
      0.047,
    )
  }

  // Gasketed plate exchanger, drive motors, front work panel.
  box([6.13, 0.24, -0.56], [2.66, 0.18, 2.46], charcoal)
  for (const x of [5.34, 6.62]) {
    box([x, 0.48, -0.64], [0.15, 0.42, 1.12], ribs)
    box([x, 1.3, -0.63], [0.15, 1.56, 1.14], paint)
  }
  for (let x = 5.49; x < 6.59; x += 0.083) {
    box([x, 1.3, -0.63], [0.048, 1.3, 0.91], chrome)
  }
  for (const y of [0.7, 1.89]) {
    for (const z of [-1.17, -0.08]) {
      rod([5.11, y, z], [6.87, y, z], 0.043, chrome)
      rod([5.19, y, z], [5.3, y, z], 0.077, cast, 6)
    }
  }
  const highPoints = [1.9, 2.14, 2.38]
  highPoints.forEach((peak, i) => {
    const x = 6.94 + i * 0.29
    pipe(
      [
        [x, 0.4, -1.25],
        [x, peak, -1.25],
        [x, peak, 0.13],
        [x, 0.66, 0.13],
      ],
      0.06,
    )
    box([x, 0.31, -1.25], [0.24, 0.24, 0.25], cast)
  })
  for (const x of [-6.95, -5.65]) {
    box([x, 0.23, 1.56], [1.0, 0.16, 0.67], charcoal)
    rod([x - 0.36, 0.53, 1.56], [x + 0.17, 0.53, 1.56], 0.205, cast, 24)
    for (let q = 0; q < 5; q++) {
      const xx = x - 0.29 + q * 0.086
      rod([xx, 0.53, 1.56], [xx + 0.025, 0.53, 1.56], 0.224, ribs, 20)
    }
    rod([x + 0.16, 0.53, 1.56], [x + 0.36, 0.53, 1.56], 0.246, chrome, 20)
    box([x - 0.07, 0.78, 1.57], [0.25, 0.11, 0.2], cast)
  }
  box([7.22, 0.24, 1.59], [0.92, 0.16, 0.55], charcoal)
  box([7.22, 0.93, 1.53], [0.79, 1.28, 0.4], ribs)
  box([7.22, 0.99, 1.744], [0.71, 1.08, 0.035], metal)
  box([7.2, 1.21, 1.771], [0.39, 0.26, 0.024], charcoal)
  box([7.2, 1.21, 1.789], [0.29, 0.165, 0.012], screen)
  for (let i = 0; i < 3; i++) {
    rod([7.04 + i * 0.12, 0.93, 1.77], [7.04 + i * 0.12, 0.93, 1.8], 0.036, i === 2 ? copper : mint, 12)
  }
  box([7.49, 0.87, 1.784], [0.029, 0.16, 0.035], charcoal)

  for (const [material, originals] of bins) {
    const normalized = originals.map((geometry) => (geometry.index ? geometry.toNonIndexed() : geometry))
    const combined = mergeGeometries(normalized)!
    const mesh = new THREE.Mesh(combined, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
    for (const geometry of new Set([...normalized, ...originals])) geometry.dispose()
  }
  return {
    root,
    routes: [productRoute, overhead, washRoute],
    anchor: new THREE.Vector3(-0.36, activeTop + 0.12, -0.04),
    destroy() {
      for (const obj of root.children) if (obj instanceof THREE.Mesh) obj.geometry.dispose()
      for (const material of [...bins.keys(), ...freeMaterials]) material.dispose()
      tankLabels.forEach((texture) => texture.dispose())
    },
  }
}

function makeGlow() {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(209,255,225,0.95)')
  g.addColorStop(0.18, 'rgba(117,255,211,0.91)')
  g.addColorStop(0.5, 'rgba(51,252,173,0.3)')
  g.addColorStop(1, 'rgba(23,225,160,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(canvas)
}

/**
 * Render into a transparent surface. No external textures, fonts, services or model files are used.
 * The renderer is owned by its React caller and can be torn down when the dashboard route changes.
 */
export function createPlantRenderer(host: HTMLDivElement, options: PlantOptions): PlantView {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'low-power' })
  if (!context) throw new Error('WebGL 2 unavailable')
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  const environment = studioReflection(renderer)
  scene.environment = environment.texture
  scene.environmentIntensity = 1.17
  scene.add(new THREE.HemisphereLight(0xd9f7e8, 0x315044, 1.37))
  const key = new THREE.DirectionalLight(0xf4ffed, 2.85)
  key.position.set(-5.7, 11, 7.8)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -10.5, right: 10.5, top: 8.8, bottom: -8.8, near: 0.5, far: 35 })
  key.shadow.normalBias = 0.025
  key.shadow.bias = -0.00025
  scene.add(key)
  const rim = new THREE.DirectionalLight(0x71e6be, 2.08)
  rim.position.set(3, 6, -7)
  scene.add(rim)
  const sideLight = new THREE.DirectionalLight(0x9fcec4, 0.85)
  sideLight.position.set(8, 3.4, 4)
  scene.add(sideLight)
  const model = buildPlant()
  scene.add(model.root)
  const camera = new THREE.OrthographicCamera(-10, 10, 3.6, -3.6, 0.1, 100)
  camera.position.set(9, 8.0, 19)
  camera.lookAt(0, 1.55, -0.1)
  camera.updateMatrixWorld()
  const orbit = options.expanded ? new OrbitControls(camera, canvas) : undefined
  if (orbit) {
    orbit.target.set(0, 1.55, -0.1)
    orbit.enablePan = false
    orbit.enableDamping = false
    orbit.rotateSpeed = 0.64
    orbit.zoomSpeed = 0.78
    orbit.minZoom = 0.65
    orbit.maxZoom = 2.2
    orbit.minPolarAngle = Math.PI * 0.3
    orbit.maxPolarAngle = Math.PI * 0.47
    orbit.update()
    camera.updateMatrixWorld()
    orbit.saveState()
  }
  model.root.updateMatrixWorld(true)
  const bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  const v = new THREE.Vector3()
  for (const object of model.root.children) {
    if (!(object instanceof THREE.Mesh)) continue
    const pos = object.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(object.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
      bounds.minX = Math.min(bounds.minX, v.x)
      bounds.maxX = Math.max(bounds.maxX, v.x)
      bounds.minY = Math.min(bounds.minY, v.y)
      bounds.maxY = Math.max(bounds.maxY, v.y)
    }
  }
  const glowTexture = makeGlow()
  const glowMaterial = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0x8bffbf,
    transparent: true,
    opacity: 0.83,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  const trailMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
  const sparks = model.routes.flatMap((route, index) =>
    [0.13, 0.65].map((start) => {
      const sprite = new THREE.Sprite(glowMaterial)
      sprite.scale.setScalar(index === 0 ? 0.42 : 0.32)
      scene.add(sprite)
      const colors = []
      for (let i = 0; i < 8; i++) {
        const fade = (1 - i / 7) ** 1.8
        colors.push(0.39 * fade, 0.95 * fade, 0.65 * fade)
      }
      const trail = new THREE.BufferGeometry()
      trail.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(8 * 3), 3))
      trail.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
      const line = new THREE.Line(trail, trailMaterial)
      line.frustumCulled = false
      scene.add(line)
      return { sprite, trail, route, phase: start + index * 0.12, speed: 0.04 + index * 0.009 }
    }),
  )
  const tracePoint = new THREE.Vector3()
  let active = true,
    frame = 0,
    stopped = false,
    last = 0,
    seen = true,
    elapsed = 0
  function render(now: number) {
    frame = 0
    if (stopped || !active || !seen || document.hidden) return
    if (options.reducedMotion || now - last >= 34) {
      if (last > 0 && !options.reducedMotion) elapsed += Math.min(0.15, (now - last) / 1000)
      last = now
      for (const spark of sparks) {
        const t = (spark.phase + elapsed * spark.speed) % 1
        spark.sprite.position.copy(spark.route.getPointAt(t))
        spark.sprite.position.y += 0.085
        spark.sprite.position.z += 0.06
        const attr = spark.trail.getAttribute('position')
        for (let i = 0; i < 8; i++) {
          spark.route.getPointAt(Math.max(0, t - i * 0.003), tracePoint)
          attr.setXYZ(i, tracePoint.x, tracePoint.y + 0.085, tracePoint.z + 0.06)
        }
        attr.needsUpdate = true
      }
      renderer.render(scene, camera)
    }
    if (!options.reducedMotion) frame = requestAnimationFrame(render)
  }
  function start() {
    if (!frame && !stopped && active && seen && !document.hidden) frame = requestAnimationFrame(render)
  }
  const labelPosition = new THREE.Vector3()
  function updateView() {
    camera.updateMatrixWorld()
    labelPosition.copy(model.anchor).project(camera)
    options.onAnchor?.((0.5 + labelPosition.x / 2) * 100, (0.5 - labelPosition.y / 2) * 100)
    options.onZoom?.(Math.round(camera.zoom * 100))
    if (!stopped && active && seen && !document.hidden) {
      renderer.render(scene, camera)
      if (!options.reducedMotion) start()
    }
  }
  orbit?.addEventListener('change', updateView)
  function update() {
    const width = host.clientWidth,
      height = host.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    const aspect = width / height
    const centerX = (bounds.minX + bounds.maxX) / 2
    const centerY = (bounds.minY + bounds.maxY) / 2 + 0.11
    const halfHeight = Math.max(
      (bounds.maxY - bounds.minY) / 2 + 0.28,
      ((bounds.maxX - bounds.minX) / 2 + 0.36) / aspect,
    )
    camera.left = centerX - halfHeight * aspect
    camera.right = centerX + halfHeight * aspect
    camera.top = centerY + halfHeight
    camera.bottom = centerY - halfHeight
    camera.updateProjectionMatrix()
    updateView()
  }
  const resize = new ResizeObserver(update)
  resize.observe(host)
  const inView =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
          seen = entry.isIntersecting
          if (seen) start()
        })
      : null
  inView?.observe(host)
  function lost(event: Event) {
    event.preventDefault()
    active = false
    cancelAnimationFrame(frame)
    options.onContextLoss?.()
  }
  renderer.domElement.addEventListener('webglcontextlost', lost)
  document.addEventListener('visibilitychange', start)
  // Only an actual tap / click selects a vessel. A drag starting on the tank or a pinch remains navigation.
  const pickMaterial = new THREE.MeshBasicMaterial()
  const pickTargets = options.expanded
    ? [
        [-4.45, 1.07, 3.22],
        [-0.9, 1.25, 3.54],
        [2.64, 1.08, 3.2],
      ].map(([x, radius, height]) => {
        const proxy = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 28), pickMaterial)
        proxy.position.set(x, 0.87 + height / 2, -0.45)
        proxy.updateMatrixWorld()
        return proxy
      })
    : []
  const ray = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let press: { id: number; x: number; y: number } | undefined
  function pointerDown(event: PointerEvent) {
    if (press || !event.isPrimary || event.button !== 0) {
      press = undefined
      return
    }
    press = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }
  function pointerMove(event: PointerEvent) {
    if (
      press &&
      (event.pointerId !== press.id || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5)
    ) {
      press = undefined
    }
  }
  function pointerUp(event: PointerEvent) {
    const isTap =
      press &&
      event.pointerId === press.id &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 5
    press = undefined
    if (!isTap) return
    const area = canvas.getBoundingClientRect()
    pointer.set(
      (2 * (event.clientX - area.left)) / area.width - 1,
      1 - (2 * (event.clientY - area.top)) / area.height,
    )
    ray.setFromCamera(pointer, camera)
    if (ray.intersectObjects(pickTargets, false)[0]?.object === pickTargets[1]) options.onInspect?.()
  }
  function cancelPress() {
    press = undefined
  }
  if (orbit) {
    canvas.addEventListener('pointerdown', pointerDown)
    canvas.addEventListener('pointermove', pointerMove)
    canvas.addEventListener('pointerup', pointerUp)
    canvas.addEventListener('pointercancel', cancelPress)
  }
  update()
  if (options.reducedMotion) render(performance.now())
  function dispose() {
    stopped = true
    cancelAnimationFrame(frame)
    resize.disconnect()
    inView?.disconnect()
    orbit?.removeEventListener('change', updateView)
    orbit?.dispose()
    canvas.removeEventListener('pointerdown', pointerDown)
    canvas.removeEventListener('pointermove', pointerMove)
    canvas.removeEventListener('pointerup', pointerUp)
    canvas.removeEventListener('pointercancel', cancelPress)
    pickTargets.forEach((mesh) => mesh.geometry.dispose())
    pickMaterial.dispose()
    renderer.domElement.removeEventListener('webglcontextlost', lost)
    document.removeEventListener('visibilitychange', start)
    model.destroy()
    glowTexture.dispose()
    glowMaterial.dispose()
    trailMaterial.dispose()
    sparks.forEach((spark) => spark.trail.dispose())
    environment.dispose()
    key.shadow.map?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
  }
  return {
    dispose,
    resetView() {
      if (!orbit || !active) return
      orbit.reset()
      updateView()
    },
    zoomBy(factor) {
      if (!orbit || !active) return
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, orbit.minZoom, orbit.maxZoom)
      camera.updateProjectionMatrix()
      orbit.update()
      updateView()
    },
  }
}
