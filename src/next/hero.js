// Hero: a flanged part printing layer by layer, seen in isometric. The nozzle traces each
// layer's walls, then its infill; the fresh layer glows blue and cools to grey as the next
// one goes down. Finished layers are cached, so a frame only redraws the few warm ones.
// Reduced motion: the finished part, nozzle parked, no loop.

const LAYERS = 36
const LAYER_H = 0.03 // in part units (part radius ≈ 1)
const LAYER_MS = 420
const HOLD_MS = 2600
const WARM = 3 // layers still cooling (drawn live)

// ---- geometry (part units, centred on 0,0) ----
function gearOutline(teeth, r, depth, n = 360) {
  const pts = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const s = Math.cos(a * teeth)
    const k = Math.max(-1, Math.min(1, s * 2.2)) // flattened tooth tops
    pts.push([Math.cos(a) * (r + depth * k), Math.sin(a) * (r + depth * k)])
  }
  return pts
}
const circle = (cx, cy, r, n = 48) => Array.from({ length: n }, (_, i) => {
  const a = -(i / n) * Math.PI * 2
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
})

// Lower half is a plain flange, the top half a narrower toothed hub: the shape changes mid-print.
function loopsFor(layer) {
  const hub = layer >= LAYERS * 0.55
  const outer = hub ? gearOutline(18, 0.62, 0.05) : gearOutline(6, 1, 0.035)
  const holes = [circle(0, 0, 0.26)]
  if (!hub) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; holes.push(circle(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.075, 24)) }
  return [outer, ...holes]
}

// Infill: parallel lines at ±45°, clipped to the loops (even-odd), joined zig-zag.
function infill(loops, angle, gap) {
  const ca = Math.cos(angle), sa = Math.sin(angle)
  const rot = loops.map((l) => l.map(([x, y]) => [x * ca + y * sa, -x * sa + y * ca]))
  const segs = []
  let flip = false
  for (let v = -1.1; v <= 1.1; v += gap) {
    const xs = []
    for (const l of rot) for (let i = 0; i < l.length; i++) {
      const [x1, y1] = l[i], [x2, y2] = l[(i + 1) % l.length]
      if ((y1 <= v && y2 > v) || (y2 <= v && y1 > v)) xs.push(x1 + ((v - y1) / (y2 - y1)) * (x2 - x1))
    }
    xs.sort((a, b) => a - b)
    const row = []
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 0.05) row.push([[xs[i] + 0.02, v], [xs[i + 1] - 0.02, v]])
    if (flip) { row.reverse(); row.forEach((s) => s.reverse()) }
    segs.push(...row)
    flip = !flip
  }
  return segs.map((s) => s.map(([x, y]) => [x * ca - y * sa, x * sa + y * ca]))
}

// A layer's toolpath as one polyline with travel moves flagged (not drawn as filament).
function toolpath(layer) {
  const loops = loopsFor(layer)
  const pts = [] // [x, y, extrude]
  for (const l of loops) { l.forEach((p, i) => pts.push([p[0], p[1], i > 0])); pts.push([l[0][0], l[0][1], true]) }
  for (const [a, b] of infill(loops, layer % 2 ? Math.PI / 4 : -Math.PI / 4, 0.12)) { pts.push([a[0], a[1], false]); pts.push([b[0], b[1], true]) }
  const len = [0]
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return { loops, pts, len, total: len[len.length - 1] }
}

export default function hero(section, { reduced }) {
  const canvas = section.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const read = {
    layer: section.querySelector('[data-r-layer]'), z: section.querySelector('[data-r-z]'),
    x: section.querySelector('[data-r-x]'), y: section.querySelector('[data-r-y]'),
  }
  const paths = Array.from({ length: LAYERS }, (_, i) => toolpath(i))
  const cache = document.createElement('canvas')
  const cctx = cache.getContext('2d')
  let cached = 0 // layers baked into the cache
  let bedDone = false
  let W = 0, H = 0, dpr = 1, S = 1, ox = 0, oy = 0
  let start = performance.now()

  // isometric projection: part units → canvas px
  const P = (x, y, z) => [ox + (x - y) * 0.866 * S, oy + (x + y) * 0.5 * S - z * S]

  function layout() {
    const r = canvas.getBoundingClientRect()
    if (!r.width || (Math.round(r.width) === W && Math.round(r.height) === H)) return false
    W = Math.round(r.width); H = Math.round(r.height); dpr = Math.min(2, devicePixelRatio || 1)
    canvas.width = cache.width = W * dpr; canvas.height = cache.height = H * dpr
    S = Math.min(W / 3.7, (H - 60) / 3.05)
    ox = W / 2; oy = H / 2 + 0.315 * S + 30
    cached = 0; bedDone = false; cctx.setTransform(1, 0, 0, 1, 0, 0); cctx.clearRect(0, 0, cache.width, cache.height)
    return true
  }

  const shade = (layer, warmth) => {
    // grey filament, blue while hot (warmth 1 → 0)
    const g = 150 + Math.round((layer / LAYERS) * 40)
    const mix = (a, b) => Math.round(a + (b - a) * warmth)
    return [`rgb(${mix(g, 132)},${mix(g + 6, 170)},${mix(g + 16, 246)})`, `rgba(${mix(20, 24)},${mix(22, 52)},${mix(28, 120)},0.9)`]
  }

  function slab(c, layer, warmth) {
    const z = layer * LAYER_H
    const [fill, edge] = shade(layer, warmth)
    c.beginPath()
    for (const l of paths[layer].loops) {
      l.forEach(([x, y], i) => { const [sx, sy] = P(x, y, z); i ? c.lineTo(sx, sy) : c.moveTo(sx, sy) })
      c.closePath()
    }
    c.fillStyle = fill
    c.fill('evenodd')
    c.lineWidth = 1
    c.strokeStyle = edge
    c.stroke()
  }

  function bed(c) {
    const n = 8, e = 1.15
    c.lineWidth = 1
    for (let i = 0; i <= n; i++) {
      const t = -e + (2 * e * i) / n
      c.strokeStyle = i === n / 2 ? 'rgba(122,167,255,0.22)' : 'rgba(255,255,255,0.07)'
      c.beginPath(); c.moveTo(...P(t, -e, 0)); c.lineTo(...P(t, e, 0)); c.stroke()
      c.beginPath(); c.moveTo(...P(-e, t, 0)); c.lineTo(...P(e, t, 0)); c.stroke()
    }
  }

  function bake(upTo) {
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (!bedDone) { bed(cctx); bedDone = true }
    for (; cached < upTo; cached++) slab(cctx, cached, 0)
  }

  function nozzle(x, y, z) {
    const [sx, sy] = P(x, y, z)
    const k = Math.max(0.8, Math.min(1.6, S / 120))
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 24 * k)
    g.addColorStop(0, 'rgba(122,167,255,0.5)'); g.addColorStop(1, 'rgba(122,167,255,0)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 24 * k, 0, Math.PI * 2); ctx.fill()
    ctx.save(); ctx.translate(sx, sy); ctx.scale(k, k)
    // hotend: nozzle cone, heater block with its blue cartridge, heat-break going up
    ctx.fillStyle = '#d7dbe3'
    ctx.beginPath(); ctx.moveTo(0, -1.5); ctx.lineTo(-6, -12); ctx.lineTo(6, -12); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#2a2f39'; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1 / k
    ctx.fillRect(-15, -31, 30, 19); ctx.strokeRect(-15, -31, 30, 19)
    ctx.fillStyle = '#4d8eff'; ctx.fillRect(-10, -24, 6, 4)
    ctx.fillStyle = '#3a404c'; ctx.fillRect(-3.5, -64, 7, 33)
    ctx.restore()
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill()
  }

  let lastRead = ''
  function readout(layer, x, y) {
    const s = `${String(layer + 1).padStart(2, '0')}/${LAYERS}|${((layer + 1) * 0.3).toFixed(2)}|${(x * 60).toFixed(2)}|${(y * 60).toFixed(2)}`
    if (s === lastRead) return
    lastRead = s
    const [l, z, X, Y] = s.split('|')
    read.layer.textContent = l; read.z.textContent = z; read.x.textContent = X; read.y.textContent = Y
  }

  function draw(now) {
    layout()
    if (!W) return
    let t = reduced ? Infinity : now - start
    const printMs = LAYERS * LAYER_MS
    if (t > printMs + HOLD_MS) { start = now; t = 0; cached = 0; bedDone = false; cctx.setTransform(1, 0, 0, 1, 0, 0); cctx.clearRect(0, 0, cache.width, cache.height) }
    const done = t >= printMs
    const cur = done ? LAYERS - 1 : Math.floor(t / LAYER_MS)
    const frac = done ? 1 : (t % LAYER_MS) / LAYER_MS

    bake(Math.max(0, cur - WARM))
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(cache, 0, 0)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (let i = cached; i < cur; i++) slab(ctx, i, done ? 0 : Math.max(0, 1 - (cur - i - 1 + frac) / WARM))

    // current layer: walls and infill laid so far, then the nozzle at the head
    const path = paths[cur]
    const z = cur * LAYER_H
    const goal = frac * path.total
    let hx = path.pts[0][0], hy = path.pts[0][1]
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.strokeStyle = done ? shade(cur, 0)[0] : '#7aa7ff'
    ctx.lineWidth = Math.max(1.2, S * 0.022)
    ctx.beginPath()
    for (let i = 1; i < path.pts.length; i++) {
      const [x0, y0] = path.pts[i - 1]
      let [x1, y1, ext] = path.pts[i]
      if (path.len[i] > goal) {
        const k = (goal - path.len[i - 1]) / (path.len[i] - path.len[i - 1] || 1)
        x1 = x0 + (x1 - x0) * k; y1 = y0 + (y1 - y0) * k
      }
      if (ext) { ctx.moveTo(...P(x0, y0, z)); ctx.lineTo(...P(x1, y1, z)) }
      hx = x1; hy = y1
      if (path.len[i] > goal) break
    }
    ctx.stroke()
    if (done) { slab(ctx, cur, 0); hx = 1.15; hy = -1.15 }
    nozzle(hx, hy, z + LAYER_H)
    readout(cur, hx, hy)
  }

  new ResizeObserver(() => { if (layout()) draw(performance.now()) }).observe(canvas)
  return {
    frame: reduced ? undefined : (now) => draw(now),
    progress: reduced ? () => draw(performance.now()) : undefined,
  }
}
