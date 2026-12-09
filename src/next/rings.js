// Tiny "ring stack" 3D renderer: a part is a stack of closed outlines (slices) along an axis,
// drawn far-to-near so the fills hide what's behind them — the same layered look as a slicer.
// World: Y is up. Camera = yaw about Y, then pitch about X, orthographic.

const TAU = Math.PI * 2

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export const gearR = (teeth, depth = 0.12) => (a) => 1 + depth * (smoothstep(-0.3, 0.3, Math.sin(a * teeth)) * 2 - 1)
export const lobeR = (lobes, depth = 0.1) => (a) => 1 + depth * Math.cos(a * lobes)
export const roundR = () => () => 1

/**
 * Build a part.
 * axis: 'x' (horizontal) or 'y' (vertical); pos: axial centre; length: along the axis;
 * radius: base radius; profile(angle, t) → multiplier; slices: number of rings.
 */
export function makePart({ axis = 'x', pos = 0, length = 0.2, radius = 0.3, profile = roundR(), taper = () => 1, twist = 0, slices, points = 96, style = {} }) {
  const n = slices || Math.max(2, Math.round(length * 55))
  const rings = []
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1)
    const pts = new Float32Array(points * 2)
    const tw = twist * t
    const sc = taper(t)
    for (let j = 0; j < points; j++) {
      const a = (j / points) * TAU
      const r = radius * sc * profile(a, t)
      pts[j * 2] = r * Math.cos(a + tw)
      pts[j * 2 + 1] = r * Math.sin(a + tw)
    }
    rings.push({ off: (t - 0.5) * length, t, pts })
  }
  return { axis, pos, length, rings, style }
}

export function camera(yaw, pitch, scale, cx, cy) {
  return { cy_: Math.cos(yaw), sy_: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch), S: scale, cx, cy }
}

// world point → [sx, sy, depth]; larger depth = nearer to the viewer
export function project(cam, x, y, z, out) {
  const X = x * cam.cy_ + z * cam.sy_
  const Z = -x * cam.sy_ + z * cam.cy_
  const Y2 = y * cam.cp - Z * cam.sp
  const Z2 = y * cam.sp + Z * cam.cp
  out[0] = cam.cx + X * cam.S
  out[1] = cam.cy - Y2 * cam.S
  out[2] = Z2
  return out
}

const P = [0, 0, 0]

function ringWorld(part, ring, j, shift) {
  const u = ring.pts[j * 2]
  const v = ring.pts[j * 2 + 1]
  const a = part.pos + (shift || 0) + ring.off
  return part.axis === 'x' ? [a, u, v] : [u, a, v]
}

/**
 * Draw parts. opts.progress (0..1) prints slices bottom-up across all rings of axis-'y' parts;
 * part.style: { fill, stroke, lineWidth, wire (stroke only), alpha }
 */
export function render(ctx, parts, cam, opts = {}) {
  const items = []
  for (const part of parts) {
    const n = part.rings.length
    const limit = opts.progress === undefined ? n : Math.floor(opts.progress * n + 1e-6)
    for (let i = 0; i < Math.min(n, limit); i++) {
      const ring = part.rings[i]
      const c = part.axis === 'x' ? [part.pos + (part.shift || 0) + ring.off, 0, 0] : [0, part.pos + ring.off, 0]
      project(cam, c[0], c[1], c[2], P)
      items.push({ part, ring, i, n, depth: P[2] })
    }
  }
  // vertical stacks print bottom-up: keep their natural order; horizontal: far → near
  items.sort((a, b) => (a.part.axis === 'y' && b.part.axis === 'y' ? a.i - b.i : a.depth - b.depth))

  for (const it of items) {
    const { part, ring } = it
    const s = part.style
    const pts = ring.pts
    const m = pts.length / 2
    ctx.beginPath()
    for (let j = 0; j <= m; j++) {
      const k = j % m
      const w = ringWorld(part, ring, k, part.shift)
      project(cam, w[0], w[1], w[2], P)
      j ? ctx.lineTo(P[0], P[1]) : ctx.moveTo(P[0], P[1])
    }
    ctx.closePath()
    ctx.globalAlpha = s.alpha ?? 1
    if (!s.wire) {
      ctx.fillStyle = typeof s.fill === 'function' ? s.fill(it) : s.fill || '#f4f4f2'
      ctx.fill()
    }
    ctx.strokeStyle = typeof s.stroke === 'function' ? s.stroke(it) : s.stroke || 'rgba(17,17,19,0.32)'
    ctx.lineWidth = s.lineWidth || 0.8
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

// Canvas sized to its CSS box at device pixel ratio (capped at 2)
export function fitCanvas(canvas) {
  const ctx = canvas.getContext('2d')
  const state = { ctx, w: 0, h: 0 }
  const resize = () => {
    const r = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    state.w = r.width
    state.h = r.height
    canvas.width = Math.max(1, Math.round(r.width * dpr))
    canvas.height = Math.max(1, Math.round(r.height * dpr))
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()
  return { state, resize }
}
