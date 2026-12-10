// Inspect: illustrative parts drawn as isometric extrusions. A horizontal scan line splits the
// view: wireframe above it, the solid shaded part below. Drag (or hover) to move the line;
// otherwise it sweeps slowly. Tabs switch parts and auto-advance until one is picked.
import { fitCanvas } from './rings.js'

const TAU = Math.PI * 2
const C30 = Math.cos(Math.PI / 6)
const S30 = 0.5

// ---------- Shapes (mm). Each piece: outline polygon, extruded from z0 by h, optional round holes ----------
const circle = (cx, cy, r, n = 28) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((i / n) * TAU), cy + r * Math.sin((i / n) * TAU)])
const rect = (cx, cy, w, h, ang = 0, rad = 0) => {
  const pts = []
  const corners = [[w / 2 - rad, h / 2 - rad, 0], [-w / 2 + rad, h / 2 - rad, 1], [-w / 2 + rad, -h / 2 + rad, 2], [w / 2 - rad, -h / 2 + rad, 3]]
  for (const [x, y, q] of corners) {
    const steps = rad ? 6 : 1
    for (let i = 0; i < steps; i++) {
      const a = (q + i / Math.max(1, steps - 1)) * (Math.PI / 2)
      pts.push([x + (rad ? rad * Math.cos(a) : 0), y + (rad ? rad * Math.sin(a) : 0)])
    }
  }
  const c = Math.cos(ang), s = Math.sin(ang)
  return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c])
}
const piece = (outline, z0, h, opts = {}) => ({ outline, z0, h, holes: opts.holes || [], accent: !!opts.accent })

const PARTS = {
  drone: {
    name: 'Drone frame',
    height: 21,
    pieces: (() => {
      const ps = [piece(rect(0, 0, 74, 74, 0, 10), 0, 4, { holes: [[22, 22, 2.6], [-22, 22, 2.6], [22, -22, 2.6], [-22, -22, 2.6], [0, 0, 9]] })]
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2
        const ax = Math.cos(a), ay = Math.sin(a)
        ps.push(piece(rect(ax * 62, ay * 62, 96, 18, a, 4), 0, 4))
        ps.push(piece(circle(ax * 104, ay * 104, 17), 0, 4, { holes: [[ax * 104, ay * 104, 3.5], ...[0, 1, 2, 3].map((q) => [ax * 104 + 9 * Math.cos(q * Math.PI / 2), ay * 104 + 9 * Math.sin(q * Math.PI / 2), 1.6])] }))
        ps.push(piece(circle(ax * 104, ay * 104, 12.5), 4, 11, { accent: true }))
      }
      for (const [x, y] of [[18, 18], [-18, 18], [18, -18], [-18, -18]]) ps.push(piece(circle(x, y, 3, 16), 4, 14))
      ps.push(piece(rect(0, 0, 52, 52, 0, 8), 18, 3, { holes: [[0, 0, 7]] }))
      return ps
    })(),
  },
  defence: {
    name: 'Defence bracket',
    height: 88,
    pieces: [
      piece(rect(0, 0, 150, 84, 0, 6), 0, 10, { holes: [[55, 28, 5.5], [55, -28, 5.5], [10, 28, 5.5], [10, -28, 5.5]] }),
      piece(rect(-66, 0, 18, 84, 0, 2), 10, 78),
      piece(rect(-20, 0, 74, 9), 10, 40),
      piece(circle(34, 0, 13), 10, 14, { holes: [[34, 0, 6]], accent: true }),
    ],
  },
  robotics: {
    name: 'Robot arm link',
    height: 32,
    pieces: [
      piece(rect(0, 0, 100, 38, 0, 4), 0, 20, { holes: [[0, 0, 8]] }),
      piece(circle(-70, 0, 30), 0, 20, { holes: [[-70, 0, 12]] }),
      piece(circle(70, 0, 30), 0, 20, { holes: [[70, 0, 12]] }),
      piece(circle(-70, 0, 19), 20, 12, { holes: [[-70, 0, 9]], accent: true }),
      piece(circle(70, 0, 19), 20, 12, { holes: [[70, 0, 9]], accent: true }),
    ],
  },
  ev: {
    name: 'EV cell tray',
    height: 22.5,
    pieces: (() => {
      const holes = []
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) holes.push([-62.5 + i * 25, -37.5 + j * 25, 9])
      return [
        piece(rect(0, 0, 170, 110, 0, 8), 0, 20, { holes }),
        piece(rect(-97, 0, 24, 34, 0, 4), 0, 6, { holes: [[-100, 0, 4.5]] }),
        piece(rect(97, 0, 24, 34, 0, 4), 0, 6, { holes: [[100, 0, 4.5]] }),
        piece(rect(0, -25, 150, 5), 20, 2.5, { accent: true }),
        piece(rect(0, 25, 150, 5), 20, 2.5, { accent: true }),
      ]
    })(),
  },
}

export default function inspect(section, { reduced }) {
  const canvas = section.querySelector('canvas')
  const label = section.querySelector('[data-scan-label]')
  const zOut = section.querySelector('[data-scan-z]')
  const tabs = [...section.querySelectorAll('[data-part]')]
  const { state, resize } = fitCanvas(canvas)

  let key = 'drone'
  let spin = 0.35
  let scan = 0.5 // 0 = top, 1 = bottom of the part's screen extent
  let aim = null
  let lastPointer = -1e9
  let cycleStart = performance.now()
  let userPicked = false
  const CYCLE = 7500

  const select = (k, byUser) => {
    key = k
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.part === k)))
    cycleStart = performance.now()
    if (byUser) userPicked = true
  }
  tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.part, true)))

  let dragging = false
  const setAim = (e) => {
    const r = canvas.getBoundingClientRect()
    aim = (e.clientY - r.top) / r.height
    lastPointer = performance.now()
  }
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || dragging) setAim(e) })
  canvas.addEventListener('pointerdown', (e) => { dragging = true; setAim(e) })
  window.addEventListener('pointerup', () => { dragging = false })

  const proj = (x, y, z, rot, view) => {
    const c = Math.cos(rot), s = Math.sin(rot)
    const X = x * c - y * s, Y = x * s + y * c
    return [view.cx + (X - Y) * C30 * view.k, view.cy + ((X + Y) * S30 - z) * view.k, X + Y]
  }

  const fitView = (pieces, rot, w, h) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    const v = { cx: 0, cy: 0, k: 1 }
    for (const p of pieces) for (const [x, y] of p.outline) for (const z of [p.z0, p.z0 + p.h]) {
      const [sx, sy] = proj(x, y, z, rot, v)
      minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy)
    }
    const radius = Math.max(maxX - minX, (maxY - minY) * 1.25)
    const k = Math.min(w / radius, h / (radius * 0.72)) * 0.84
    return { k, cx: w / 2 - ((minX + maxX) / 2) * k, cy: h / 2 - ((minY + maxY) / 2) * k, top: h / 2 - (radius * 0.36) * k, bottom: h / 2 + (radius * 0.36) * k }
  }

  const tracePoly = (ctx, pts) => { pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath() }

  const drawPart = (ctx, pieces, rot, view, solid) => {
    const order = pieces.map((p) => {
      const cx = p.outline.reduce((a, q) => a + q[0], 0) / p.outline.length
      const cy = p.outline.reduce((a, q) => a + q[1], 0) / p.outline.length
      return { p, d: proj(cx, cy, 0, rot, { cx: 0, cy: 0, k: 1 })[2] }
    }).sort((a, b) => a.p.z0 - b.p.z0 || a.d - b.d)

    for (const { p } of order) {
      const top = p.outline.map(([x, y]) => proj(x, y, p.z0 + p.h, rot, view))
      const bot = p.outline.map(([x, y]) => proj(x, y, p.z0, rot, view))
      const n = p.outline.length
      if (solid) {
        const faces = []
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          const [x1, y1] = p.outline[i], [x2, y2] = p.outline[j]
          const nx = y2 - y1, ny = -(x2 - x1)
          const c = Math.cos(rot), s = Math.sin(rot)
          const rx = nx * c - ny * s, ry = nx * s + ny * c
          if (rx + ry <= 0) continue
          faces.push({ i, j, shade: rx > ry ? 0 : 1, d: (bot[i][2] + bot[j][2]) / 2 })
        }
        faces.sort((a, b) => a.d - b.d)
        for (const f of faces) {
          ctx.beginPath(); tracePoly(ctx, [bot[f.i], bot[f.j], top[f.j], top[f.i]])
          ctx.fillStyle = p.accent ? (f.shade ? '#4e4e4e' : '#616161') : (f.shade ? '#646464' : '#8d8d8d')
          ctx.fill()
        }
        ctx.beginPath(); tracePoly(ctx, top)
        for (const [hx, hy, hr] of p.holes) tracePoly(ctx, circle(hx, hy, hr, 24).map(([x, y]) => proj(x, y, p.z0 + p.h, rot, view)))
        ctx.fillStyle = p.accent ? '#8a8a8a' : '#d3d3d3'
        ctx.fill('evenodd')
        ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.8; ctx.stroke()
      } else {
        ctx.lineWidth = 0.9
        ctx.strokeStyle = p.accent ? 'rgba(152, 152, 152, 0.9)' : 'rgba(235,236,240,0.5)'
        ctx.beginPath(); tracePoly(ctx, top); ctx.stroke()
        for (const [hx, hy, hr] of p.holes) { ctx.beginPath(); tracePoly(ctx, circle(hx, hy, hr, 24).map(([x, y]) => proj(x, y, p.z0 + p.h, rot, view))); ctx.stroke() }
        ctx.strokeStyle = 'rgba(235,236,240,0.16)'
        ctx.beginPath(); tracePoly(ctx, bot); ctx.stroke()
        const stepV = Math.max(1, Math.floor(n / 10))
        ctx.beginPath()
        for (let i = 0; i < n; i += stepV) { ctx.moveTo(bot[i][0], bot[i][1]); ctx.lineTo(top[i][0], top[i][1]) }
        ctx.stroke()
      }
    }
  }

  const draw = (now) => {
    const { ctx, w, h } = state
    if (!w) return
    ctx.clearRect(0, 0, w, h)
    const pieces = PARTS[key].pieces
    const view = fitView(pieces, spin, w, h)

    // scan position: pointer (for 2.5 s) or a slow sweep
    let target
    if (aim !== null && now - lastPointer < 2500) target = Math.min(1, Math.max(0, (aim * h - view.top) / (view.bottom - view.top)))
    else target = 0.5 + (reduced ? 0.3 : 0.42) * Math.sin(now / (reduced ? 4400 : 2200))
    scan += (target - scan) * 0.14
    const y = view.top + scan * (view.bottom - view.top)

    // above the line: wireframe
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, y); ctx.clip()
    drawPart(ctx, pieces, spin, view, false)
    ctx.restore()
    // below the line: solid
    ctx.save(); ctx.beginPath(); ctx.rect(0, y, w, h - y); ctx.clip()
    drawPart(ctx, pieces, spin, view, true)
    ctx.restore()

    // the scan line itself
    ctx.fillStyle = 'rgba(200, 200, 200, 0.12)'; ctx.fillRect(0, y - 14, w, 14)
    ctx.fillStyle = '#989898'; ctx.fillRect(0, y - 1, w, 2)
    label.style.transform = `translateY(${Math.round(y - 12)}px)`
    zOut.textContent = ((1 - scan) * PARTS[key].height).toFixed(1)
  }

  new ResizeObserver(() => { resize(); draw(performance.now()) }).observe(canvas)
  select('drone')

  return {
    frame(now, dt) {
      if (!reduced) spin += dt * 0.0001
      const p = Math.min(1, (now - cycleStart) / CYCLE)
      tabs.forEach((t) => t.querySelector('i').style.setProperty('--p', t.getAttribute('aria-selected') === 'true' ? (userPicked ? 1 : p) : 0))
      if (!userPicked && !reduced && p >= 1) {
        const i = tabs.findIndex((t) => t.dataset.part === key)
        select(tabs[(i + 1) % tabs.length].dataset.part)
      }
      draw(now)
    },
    resize() { resize(); draw(performance.now()) },
  }
}
