// Drop your CAD: a wireframe part rotates in a bracketed drop zone. Dropping or choosing a file
// (it never leaves the browser) prints it solid layer by layer and offers the Hanzof quote link.
import { makePart, render, camera, fitCanvas, gearR } from './rings.js'

export default function drop(section, { reduced }) {
  const canvas = section.querySelector('canvas')
  const zone = section.querySelector('[data-dropzone]')
  const input = section.querySelector('[data-file]')
  const pick = section.querySelector('[data-pick]')
  const quote = section.querySelector('[data-quote]')
  const title = section.querySelector('[data-drop-title]')
  const fileName = section.querySelector('[data-file-name]')
  const { state, resize } = fitCanvas(canvas)

  const wire = makePart({ axis: 'y', pos: 0, length: 0.9, radius: 0.36, profile: gearR(12, 0.1), taper: (t) => 0.95 - 0.18 * t, twist: 0.9, slices: 44, points: 120,
    style: { wire: true, stroke: 'rgba(235,238,245,0.5)', lineWidth: 0.7 } })
  const solid = makePart({ axis: 'y', pos: 0, length: 0.9, radius: 0.36, profile: gearR(12, 0.1), taper: (t) => 0.95 - 0.18 * t, twist: 0.9, slices: 44, points: 120,
    style: { fill: (it) => { const k = 224 + Math.round(it.ring.t * 22); return `rgb(${k},${k},${k + 3})` }, stroke: 'rgba(17,17,19,0.35)', lineWidth: 0.8 } })

  let yaw = -0.5
  let printing = 0 // 0 = idle wireframe, 0..1 printing, 1 = done
  let started = false

  const draw = () => {
    const { ctx, w, h } = state
    if (!w) return
    ctx.clearRect(0, 0, w, h)
    const S = Math.min(w, h) * 0.95
    const cam = camera(yaw, 0.42, S, w / 2, h * 0.76)
    // build plate
    ctx.fillStyle = 'rgba(255,255,255,0.05)'
    ctx.beginPath()
    ;[[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(([x, z], i) => {
      const P = [0, 0, 0]
      const X = x * cam.cy_ + z * cam.sy_, Z = -x * cam.sy_ + z * cam.cy_
      P[0] = cam.cx + X * cam.S; P[1] = cam.cy - (-0.46 * cam.cp - Z * cam.sp) * cam.S
      i ? ctx.lineTo(P[0], P[1]) : ctx.moveTo(P[0], P[1])
    })
    ctx.closePath(); ctx.fill()
    wire.pos = solid.pos = 0
    render(ctx, [wire], cam)
    if (started) render(ctx, [solid], cam, { progress: printing })
  }

  const start = (name) => {
    fileName.lastChild.textContent = ` ${name}`
    title.textContent = 'We make it real.'
    started = true
    printing = reduced ? 1 : 0
    quote.hidden = false
    pick.textContent = 'Try another file'
    draw()
  }

  pick.addEventListener('click', () => input.click())
  input.addEventListener('change', () => { if (input.files[0]) start(input.files[0].name) })
  ;['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('is-over') }))
  ;['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove('is-over') }))
  zone.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) start(f.name) })

  new ResizeObserver(() => { resize(); draw() }).observe(canvas)

  return {
    frame(now, dt) {
      if (reduced) return draw()
      yaw += dt * 0.00025
      if (started && printing < 1) printing = Math.min(1, printing + dt / 2600)
      draw()
    },
    resize() { resize(); draw() },
  }
}
