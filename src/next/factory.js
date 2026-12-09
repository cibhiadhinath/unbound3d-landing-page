// Lights off: a corridor of printers drawn in perspective. Scrolling runs the night from 19:00
// to 07:00: the room lights switch off, windows glow, and parts grow layer by layer.
// Geometry and gradients are built once per resize; each frame only changes alphas.
import { fitCanvas, smoothstep } from './rings.js'

const DEPTHS = Array.from({ length: 9 }, (_, i) => 2.1 + i * 1.55)
const FLOOR = -1.15, TOP = 0.75, INNER = 1.35, OUTER = 2.7, DEPTH = 1.2, LAYERS = 14

export default function factory(section, { reduced }) {
  const canvas = section.querySelector('canvas')
  const clock = section.querySelector('[data-night-clock]')
  const { state, resize: fit } = fitCanvas(canvas)
  let p = reduced ? 0.6 : 0
  let geo = null

  // soft glow sprite for nozzles (drawn once)
  const glow = document.createElement('canvas')
  glow.width = glow.height = 64
  {
    const g = glow.getContext('2d')
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(170, 200, 255, 1)')
    r.addColorStop(0.35, 'rgba(90, 140, 255, 0.55)')
    r.addColorStop(1, 'rgba(47, 107, 255, 0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
  }

  const build = () => {
    const { ctx, w, h } = state
    if (!w) return
    const vpx = w / 2, vpy = h * 0.42
    const F = Math.max(w, h * 1.2) * 0.42
    const P = (X, Y, z) => [vpx + (X / z) * F, vpy - (Y / z) * F]
    const path = (pts) => { const p2 = new Path2D(); pts.forEach(([x, y], i) => (i ? p2.lineTo(x, y) : p2.moveTo(x, y))); p2.closePath(); return p2 }

    const floorDark = ctx.createLinearGradient(0, vpy, 0, h)
    floorDark.addColorStop(0, '#0b0c12'); floorDark.addColorStop(1, 'rgba(40, 42, 52, 0.55)')
    const floorLit = ctx.createLinearGradient(0, vpy, 0, h)
    floorLit.addColorStop(0, 'rgba(11, 12, 18, 0)'); floorLit.addColorStop(1, 'rgba(180, 182, 192, 0.55)')
    const [flx] = P(-INNER, FLOOR, 1.2), [frx] = P(INNER, FLOOR, 1.2)
    const floor = path([[vpx, vpy], [flx - w, h], [frx + w, h]])

    const lights = DEPTHS.slice(1).map((z) => { const [ax, ay] = P(-0.12, 1.75, z), [bx, by] = P(0.12, 1.75, z + 0.7); return [ax, ay, bx - ax, by - ay] })

    const machines = []
    for (let k = DEPTHS.length - 1; k >= 0; k--) {
      const z = DEPTHS[k]
      for (const side of [-1, 1]) {
        const xi = side * INNER, xo = side * OUTER
        const u0 = z + DEPTH * 0.14, u1 = z + DEPTH * 0.86
        const v0 = FLOOR + 0.62, v1 = TOP - 0.24
        const win = [P(xi, v0, u0), P(xi, v0, u1), P(xi, v1, u1), P(xi, v1, u0)]
        const g = ctx.createLinearGradient(win[0][0], win[2][1], win[0][0], win[0][1])
        g.addColorStop(0, 'rgba(70, 120, 255, 0.25)'); g.addColorStop(1, 'rgba(120, 160, 255, 0.75)')
        const pu0 = z + DEPTH * 0.36, pu1 = z + DEPTH * 0.64
        const base = v0 + 0.04, lh = (v1 - v0 - 0.12) / LAYERS
        const layers = Array.from({ length: LAYERS + 1 }, (_, L) => {
          const y = base + L * lh, shrink = 0.04 * Math.sin(L * 0.7)
          return [...P(xi, y, pu0 + shrink), ...P(xi, y, pu1 - shrink), ...P(xi, y, pu0), ...P(xi, y, pu1)]
        })
        const [rx0, ry0] = P(xi, FLOOR, u0), [rx1] = P(xi, FLOOR, u1)
        machines.push({
          k, side,
          front: path([P(xi, FLOOR, z), P(xo, FLOOR, z), P(xo, TOP, z), P(xi, TOP, z)]),
          inner: path([P(xi, FLOOR, z), P(xi, FLOOR, z + DEPTH), P(xi, TOP, z + DEPTH), P(xi, TOP, z)]),
          win: path(win), grad: g, layers,
          lineW: Math.max(0.6, F / z / 160), nozR: Math.max(1.2, F / z / 60),
          refl: [Math.min(rx0, rx1), ry0, Math.abs(rx1 - rx0), (ry0 - vpy) * 0.25],
          offset: ((k * 7 + (side > 0 ? 3 : 0)) % 9) * 0.035,
        })
      }
    }
    geo = { floorDark, floorLit, floor, lights, machines }
  }

  const draw = (now) => {
    const { ctx, w, h } = state
    if (!w || !geo) return
    const lights = 1 - smoothstep(0.04, 0.22, p) // room lights switch off early in the night
    const glowK = 0.35 + 0.65 * (1 - lights)
    const t = now / 1000

    // room background and haze are CSS on the stage; the canvas only paints what changes
    ctx.clearRect(0, 0, w, h)
    ctx.globalAlpha = 1; ctx.fillStyle = geo.floorDark; ctx.fill(geo.floor)
    if (lights > 0.01) { ctx.globalAlpha = lights; ctx.fillStyle = geo.floorLit; ctx.fill(geo.floor) }

    ctx.globalAlpha = 0.08 + 0.75 * lights
    ctx.fillStyle = 'rgb(235, 240, 255)'
    for (const [x, y, ww, hh] of geo.lights) ctx.fillRect(x, y, ww, hh)

    const front = `rgb(${18 + 60 * lights | 0}, ${19 + 60 * lights | 0}, ${24 + 62 * lights | 0})`
    const inner = `rgb(${26 + 90 * lights | 0}, ${27 + 90 * lights | 0}, ${33 + 92 * lights | 0})`
    for (const m of geo.machines) {
      ctx.globalAlpha = 1
      ctx.fillStyle = front; ctx.fill(m.front)
      ctx.fillStyle = inner; ctx.fill(m.inner)
      ctx.globalAlpha = glowK; ctx.fillStyle = m.grad; ctx.fill(m.win)

      const prog = Math.min(1, Math.max(0, p * 1.25 - 0.08 - m.offset))
      const n = Math.floor(prog * LAYERS)
      if (n) {
        ctx.globalAlpha = 0.85
        ctx.strokeStyle = 'rgb(225, 235, 255)'
        ctx.lineWidth = m.lineW
        ctx.beginPath()
        for (let L = 0; L < n; L++) { const q = m.layers[L]; ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]) }
        ctx.stroke()
      }
      if (prog > 0 && prog < 1 && !reduced) {
        const q = m.layers[n]
        const s = (Math.sin(t * 3 + m.k + m.side) + 1) / 2
        const nx = q[4] + (q[6] - q[4]) * s, ny = q[5] + (q[7] - q[5]) * s
        const r = m.nozR * 4
        ctx.globalAlpha = 1
        ctx.drawImage(glow, nx - r, ny - r, r * 2, r * 2)
      }
      ctx.globalAlpha = 0.08 * glowK
      ctx.fillStyle = 'rgb(80, 130, 255)'
      ctx.fillRect(m.refl[0], m.refl[1], m.refl[2], m.refl[3])
    }
    ctx.globalAlpha = 1

    // night clock: 19:00 → 07:00
    const mins = (19 * 60 + p * 12 * 60) % (24 * 60)
    const txt = `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(Math.floor((mins % 60) / 10) * 10).padStart(2, '0')}`
    if (clock.textContent !== txt) clock.textContent = txt
  }

  const resize = () => { fit(); build(); draw(performance.now()) }
  new ResizeObserver(resize).observe(canvas)

  return {
    progress(v) { p = reduced ? 0.6 : v; if (reduced) draw(0) },
    frame(now) { if (!reduced) draw(now) },
    resize,
  }
}
