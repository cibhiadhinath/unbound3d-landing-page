// X-ray: illustrative parts drawn as isometric extrusions. Wireframe everywhere; inside a lens
// that follows the pointer (or drifts on its own) the solid, shaded part shows through.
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
    name: 'Arm and motor mount',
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
    name: 'Mounting bracket',
    pieces: [
      piece(rect(0, 0, 150, 84, 0, 6), 0, 10, { holes: [[55, 28, 5.5], [55, -28, 5.5], [10, 28, 5.5], [10, -28, 5.5]] }),
      piece(rect(-66, 0, 18, 84, 0, 2), 10, 78),
      piece(rect(-20, 0, 74, 9), 10, 40),
      piece(circle(34, 0, 13), 10, 14, { holes: [[34, 0, 6]], accent: true }),
    ],
  },
  robotics: {
    name: 'Arm link',
    pieces: [
      piece(rect(0, 0, 100, 38, 0, 4), 0, 20, { holes: [[0, 0, 8]] }),
      piece(circle(-70, 0, 30), 0, 20, { holes: [[-70, 0, 12]] }),
      piece(circle(70, 0, 30), 0, 20, { holes: [[70, 0, 12]] }),
      piece(circle(-70, 0, 19), 20, 12, { holes: [[-70, 0, 9]], accent: true }),
      piece(circle(70, 0, 19), 20, 12, { holes: [[70, 0, 9]], accent: true }),
    ],
  },
  ev: {
    name: 'Battery cell tray',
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

export default function xray(section, { reduced }) {
  const canvas = section.querySelector('canvas')
  const tag = section.querySelector('[data-lens-tag]')
  const tagPart = section.querySelector('[data-lens-part]')
  const tagHint = section.querySelector('[data-lens-hint]')
  const tabs = [...section.querySelectorAll('[data-xray]')]
  const { state, resize } = fitCanvas(canvas)
  const touch = window.matchMedia('(hover: none)').matches
  tagHint.textContent = touch ? 'drag' : 'hover'

  let key = 'drone'
  let spin = 0.35
  let lens = { x: 0, y: 0 }
  let aim = null
  let lastPointer = -1e9
  let cycleStart = performance.now()
  let userPicked = false
  const CYCLE = 7000

  const select = (k, byUser) => {
    key = k
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.xray === k)))
    tagPart.textContent = PARTS[k].name
    cycleStart = performance.now()
    if (byUser) userPicked = true
  }
  tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.xray, true)))
  select('drone')

  const setAim = (e) => {
    const r = canvas.getBoundingClientRect()
    aim = { x: e.clientX - r.left, y: e.clientY - r.top }
    lastPointer = performance.now()
  }
  canvas.addEventListener('pointermove', setAim)
  canvas.addEventListener('pointerdown', setAim)

  // project (x, y, z) after spinning the part in plan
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
    // fit using a rotation-independent radius so the part doesn't pulse in size while spinning
    const radius = Math.max(maxX - minX, (maxY - minY) * 1.25)
    const k = Math.min(w / radius, h / (radius * 0.72)) * 0.86
    return { k, cx: w / 2 - ((minX + maxX) / 2) * k, cy: h / 2 - ((minY + maxY) / 2) * k }
  }

  const tracePoly = (ctx, pts) => { pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath() }

  const drawPart = (ctx, pieces, rot, view, solid) => {
    // back-to-front: lower pieces first, then by plan depth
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
        // side walls facing the viewer
        const faces = []
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n
          const [x1, y1] = p.outline[i], [x2, y2] = p.outline[j]
          // outward normal in plan, spun
          let nx = y2 - y1, ny = -(x2 - x1)
          const c = Math.cos(rot), s = Math.sin(rot)
          const rx = nx * c - ny * s, ry = nx * s + ny * c
          if (rx + ry <= 0) continue
          faces.push({ i, j, shade: rx > ry ? 0 : 1, d: (bot[i][2] + bot[j][2]) / 2 })
        }
        faces.sort((a, b) => a.d - b.d)
        for (const f of faces) {
          ctx.beginPath()
          tracePoly(ctx, [bot[f.i], bot[f.j], top[f.j], top[f.i]])
          ctx.fillStyle = p.accent ? (f.shade ? '#2a52c9' : '#3a64e0') : (f.shade ? '#6f747e' : '#9298a3')
          ctx.fill()
        }
        // top face with holes (even-odd)
        ctx.beginPath()
        tracePoly(ctx, top)
        for (const [hx, hy, hr] of p.holes) tracePoly(ctx, circle(hx, hy, hr, 24).map(([x, y]) => proj(x, y, p.z0 + p.h, rot, view)))
        ctx.fillStyle = p.accent ? '#5a86ff' : '#d4d7dd'
        ctx.fill('evenodd')
        ctx.strokeStyle = 'rgba(0,0,0,0.22)'
        ctx.lineWidth = 0.8
        ctx.stroke()
      } else {
        ctx.lineWidth = 0.9
        ctx.strokeStyle = p.accent ? 'rgba(109,152,255,0.85)' : 'rgba(235,236,240,0.55)'
        ctx.beginPath(); tracePoly(ctx, top); ctx.stroke()
        for (const [hx, hy, hr] of p.holes) { ctx.beginPath(); tracePoly(ctx, circle(hx, hy, hr, 24).map(([x, y]) => proj(x, y, p.z0 + p.h, rot, view))); ctx.stroke() }
        ctx.strokeStyle = 'rgba(235,236,240,0.18)'
        ctx.beginPath(); tracePoly(ctx, bot); ctx.stroke()
        // vertical edges at every few vertices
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
    drawPart(ctx, pieces, spin, view, false)

    // lens: follow the pointer for 2.5 s after it moves, otherwise drift over the part
    const R = Math.max(70, Math.min(130, Math.min(w, h) * 0.24))
    if (!lens.x && !lens.y) lens = { x: w / 2, y: h / 2 }
    let target
    if (aim && now - lastPointer < 2500) target = aim
    else if (reduced) target = { x: w / 2, y: h / 2 }
    else {
      const t = now / 1000
      target = { x: w / 2 + Math.cos(t * 0.55) * w * 0.16, y: h / 2 + Math.sin(t * 0.8) * h * 0.14 }
    }
    lens.x += (target.x - lens.x) * 0.14
    lens.y += (target.y - lens.y) * 0.14

    ctx.save()
    ctx.beginPath(); ctx.arc(lens.x, lens.y, R, 0, TAU); ctx.clip()
    ctx.fillStyle = 'rgba(24,25,32,0.96)'; ctx.fillRect(lens.x - R, lens.y - R, R * 2, R * 2)
    drawPart(ctx, pieces, spin, view, true)
    ctx.restore()
    ctx.beginPath(); ctx.arc(lens.x, lens.y, R, 0, TAU)
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1; ctx.stroke()
    // ticks
    ctx.beginPath()
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { ctx.moveTo(lens.x + dx * (R - 8), lens.y + dy * (R - 8)); ctx.lineTo(lens.x + dx * (R + 6), lens.y + dy * (R + 6)) }
    ctx.stroke()

    const tx = Math.min(w - 170, Math.max(4, lens.x + R * 0.72))
    const ty = Math.max(4, lens.y - R - 10)
    tag.style.transform = `translate(${tx}px, ${ty}px)`
  }

  new ResizeObserver(() => { resize(); draw(performance.now()) }).observe(canvas)

  return {
    frame(now, dt) {
      if (!reduced) spin += dt * 0.00012
      // auto-advance tabs until the visitor picks one
      const p = Math.min(1, (now - cycleStart) / CYCLE)
      tabs.forEach((t) => t.querySelector('i').style.setProperty('--p', t.getAttribute('aria-selected') === 'true' ? (userPicked ? 1 : p) : 0))
      if (!userPicked && !reduced && p >= 1) {
        const i = tabs.findIndex((t) => t.dataset.xray === key)
        select(tabs[(i + 1) % tabs.length].dataset.xray)
      }
      draw(now)
    },
    resize() { resize(); draw(performance.now()) },
  }
}
