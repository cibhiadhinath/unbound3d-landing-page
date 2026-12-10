// Nozzle cursor (mouse and trackpad only). A crosshair sits exactly on the pointer; a
import './cursor.css'
// ring trails it slightly and wraps around links and buttons; the pointer leaves a short
// fading extrusion line; a small X/Y readout rides alongside. Text fields keep the normal
// I-beam. Reduced motion: no trail and no lag, the crosshair and hover ring stay.
export default function cursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

  const root = document.createElement('div')
  root.className = 'cx'
  root.setAttribute('aria-hidden', 'true')
  root.innerHTML = '<span class="cx-ring"></span><span class="cx-dot"></span><span class="cx-xy"></span>'
  const trail = document.createElement('canvas')
  trail.className = 'cx-trail'
  trail.setAttribute('aria-hidden', 'true')
  document.body.append(trail, root)
  const ring = root.querySelector('.cx-ring')
  const dot = root.querySelector('.cx-dot')
  const xy = root.querySelector('.cx-xy')
  const tctx = trail.getContext('2d')
  document.documentElement.classList.add('has-cx')

  const HOT = 'a, button, label, summary, select, [role="button"], input[type="radio"], input[type="checkbox"], input[type="submit"]'
  const TEXT = 'input:not([type="radio"]):not([type="checkbox"]):not([type="submit"]), textarea, [contenteditable="true"]'
  let mx = -100, my = -100, rx = -100, ry = -100, rw = 34, rh = 34, tw = 34, th = 34, rr = 17, tr = 17
  let target = null
  let raf = 0
  const pts = []

  const sizeTrail = () => {
    const d = Math.min(2, devicePixelRatio || 1)
    trail.width = innerWidth * d; trail.height = innerHeight * d
    tctx.setTransform(d, 0, 0, d, 0, 0)
  }
  sizeTrail()
  addEventListener('resize', sizeTrail)

  function aim() {
    if (target) {
      const r = target.getBoundingClientRect()
      const pad = 6
      tw = r.width + pad * 2; th = r.height + pad * 2
      tr = Math.min(parseFloat(getComputedStyle(target).borderRadius) + pad || 12, th / 2)
      return [r.left + r.width / 2, r.top + r.height / 2]
    }
    tw = th = 34; tr = 17
    return [mx, my]
  }

  function tick(now) {
    raf = 0
    const [ax, ay] = aim()
    const k = reduced ? 1 : 0.22
    rx += (ax - rx) * k; ry += (ay - ry) * k
    rw += (tw - rw) * k; rh += (th - rh) * k; rr += (tr - rr) * k
    ring.style.transform = `translate(${rx - rw / 2}px, ${ry - rh / 2}px)`
    ring.style.width = `${rw}px`; ring.style.height = `${rh}px`; ring.style.borderRadius = `${rr}px`

    tctx.clearRect(0, 0, innerWidth, innerHeight)
    while (pts.length && now - pts[0].t > 380) pts.shift()
    if (pts.length > 1) {
      tctx.lineCap = 'round'; tctx.lineJoin = 'round'
      for (let i = 1; i < pts.length; i++) {
        const a = 1 - (now - pts[i].t) / 380
        tctx.strokeStyle = `rgba(122, 167, 255, ${a * 0.55})`
        tctx.lineWidth = 1 + a * 1.6
        tctx.beginPath(); tctx.moveTo(pts[i - 1].x, pts[i - 1].y); tctx.lineTo(pts[i].x, pts[i].y); tctx.stroke()
      }
    }
    const settling = Math.abs(ax - rx) + Math.abs(ay - ry) + Math.abs(tw - rw) + Math.abs(th - rh) > 0.3
    if (settling || pts.length) raf = requestAnimationFrame(tick)
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick) }

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    mx = e.clientX; my = e.clientY
    dot.style.transform = `translate(${mx}px, ${my}px)`
    xy.style.transform = `translate(${mx + 16}px, ${my + 14}px)`
    xy.textContent = `X ${String(Math.round(mx)).padStart(4, '0')}  Y ${String(Math.round(my + scrollY)).padStart(5, '0')}`
    const el = e.target instanceof Element ? e.target : null
    const text = el?.closest(TEXT)
    root.classList.toggle('is-text', !!text)
    const hot = text ? null : el?.closest(HOT)
    if (hot !== target) { target = hot; root.classList.toggle('is-hot', !!hot) }
    root.classList.add('is-on')
    if (!reduced && !target && !text) pts.push({ x: mx, y: my, t: performance.now() })
    kick()
  }, { passive: true })
  addEventListener('scroll', () => { if (target) kick() }, { passive: true })
  document.addEventListener('pointerdown', () => root.classList.add('is-down'))
  document.addEventListener('pointerup', () => root.classList.remove('is-down'))
  document.documentElement.addEventListener('pointerleave', () => { root.classList.remove('is-on'); pts.length = 0; kick() })
}
