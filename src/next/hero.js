// Hero: a drivetrain assembly drawn as slices. It starts exploded along its shaft and comes
// together as you scroll; the pointer tilts it slightly. Reduced motion: assembled, still.
import { makePart, render, camera, fitCanvas, gearR, lobeR, smoothstep } from './rings.js'

const BLUE_FILL = '#dfe7ff'
const BLUE_EDGE = 'rgba(47, 107, 255, 0.85)'

export default function hero(section, { reduced }) {
  const canvas = section.querySelector('canvas')
  const step = section.querySelector('[data-hero-step]')
  const label = section.querySelector('[data-hero-label]')
  const hint = section.querySelector('.nx-scroll-hint')
  const { state, resize } = fitCanvas(canvas)

  const steel = (it) => { const k = 232 - Math.round(it.ring.t * 18); return `rgb(${k},${k},${k + 2})` }
  const parts = [
    { pos: -1.0, explode: -2.15, p: { length: 0.16, radius: 0.36, profile: lobeR(8, 0.06) } },
    { pos: -0.74, explode: -1.55, p: { length: 0.12, radius: 0.22 } },
    { pos: -0.42, explode: -0.95, p: { length: 0.2, radius: 0.46, profile: gearR(26, 0.07) } },
    { pos: -0.16, explode: -0.32, p: { length: 0.08, radius: 0.16 } },
    { pos: 0.1, explode: 0.3, p: { length: 0.22, radius: 0.3, profile: gearR(16, 0.1) }, accent: true },
    { pos: 0.4, explode: 0.95, p: { length: 0.12, radius: 0.22 } },
    { pos: 0.7, explode: 1.55, p: { length: 0.1, radius: 0.38, profile: lobeR(6, 0.14) } },
    { pos: 0.98, explode: 2.15, p: { length: 0.16, radius: 0.27, profile: lobeR(12, 0.04) } },
  ].map((d) => {
    const part = makePart({ axis: 'x', pos: 0, points: 64, ...d.p, style: {
      fill: d.accent ? BLUE_FILL : steel,
      stroke: d.accent ? BLUE_EDGE : 'rgba(17,17,19,0.5)',
      lineWidth: 0.8,
    } })
    return { ...d, part }
  })
  const shaft = makePart({ axis: 'x', pos: 0, length: 2.3, radius: 0.055, slices: 34, points: 20, style: { fill: '#e9e9e6', stroke: 'rgba(17,17,19,0.22)', lineWidth: 0.6 } })

  let frameCount = 0
  let explode = reduced ? 0 : 1
  let target = explode
  let tiltX = 0, tiltY = 0, aimX = 0, aimY = 0

  section.addEventListener('pointermove', (e) => {
    const r = section.getBoundingClientRect()
    aimX = ((e.clientX - r.left) / r.width - 0.5) * 2
    aimY = ((e.clientY - r.top) / r.height - 0.5) * 2
  })
  section.addEventListener('pointerleave', () => { aimX = 0; aimY = 0 })

  const draw = (time) => {
    const { ctx, w, h } = state
    if (!w) return
    ctx.clearRect(0, 0, w, h)
    const spread = 1 + explode * 1.15
    const narrow = w < 640
    const idle = reduced ? 0 : Math.sin(time / 2600) * 0.06
    const yaw = (narrow ? -0.95 : -0.62) + idle + tiltX * 0.16 // phones: look further down the shaft
    // fit the shaft's projected length (it shortens as yaw turns it towards the viewer)
    const projLen = 2.3 * spread * Math.abs(Math.cos(yaw)) + 1.1
    const S = Math.min((w * 0.94) / projLen, h / 1.3, w / (narrow ? 2.6 : 4.6))
    const cam = camera(yaw, 0.26 + tiltY * 0.08, S, w / 2, h / 2)

    parts.forEach((d) => { d.part.shift = d.pos + (d.explode - d.pos) * explode })
    shaft.shift = 0
    shaft.rings.forEach((r) => { r.off = (r.t - 0.5) * 2.3 * spread })
    render(ctx, [shaft, ...parts.map((d) => d.part)], cam)
  }

  const setLabel = (p) => {
    const i = p < 0.34 ? 0 : p < 0.68 ? 1 : 2
    step.textContent = `0${i + 1}`
    label.textContent = ['Exploded view', 'Assembling', 'Assembled'][i]
    if (hint) hint.style.opacity = p > 0.05 ? '0' : '1'
  }

  new ResizeObserver(() => { resize(); draw(performance.now()) }).observe(canvas)

  return {
    progress(p) {
      target = 1 - smoothstep(0.08, 0.78, p)
      setLabel(p)
      if (reduced) { explode = 0; draw(0) }
    },
    frame(now) {
      if (reduced) return
      const moving = Math.abs(target - explode) > 0.001 || Math.abs(aimX - tiltX) > 0.002 || Math.abs(aimY - tiltY) > 0.002
      explode += (target - explode) * 0.12
      tiltX += (aimX - tiltX) * 0.06
      tiltY += (aimY - tiltY) * 0.06
      // while settled, the slow idle sway only needs ~30 fps
      if (moving || (frameCount++ & 1) === 0) draw(now)
    },
    resize() { resize(); draw(performance.now()) },
  }
}
