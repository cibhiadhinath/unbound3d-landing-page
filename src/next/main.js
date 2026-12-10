// Scroll-story controller for /next: pinned-scene progress, top-bar state (layer label, active
// link, dark mode, print-progress line), menu, and one shared animation loop for visible scenes.
import './next.css'
import hero from './hero.js'
import inspect from './inspect.js'
import speed from './speed.js'
import lynx from './lynx.js'
import fleet from './fleet.js'
import place from './place.js'
import upload from './upload.js'
import clients from './clients.js'
import start from './start.js'

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const factories = { hero, inspect, speed, start, lynx, fleet, place, clients, upload }

// Reduced motion = calm mode: scroll-driven scenes still respond to the visitor's own scrolling
// (they control the pace); only motion that runs by itself (sway, spin, auto-advance) is dropped.
// Each scene module: (section, { reduced }) → { progress?(p), frame?(t, dt), resize?() }
const scenes = [...document.querySelectorAll('[data-scene]')].map((el) => {
  const api = factories[el.dataset.scene]?.(el, { reduced }) || {}
  return { el, api, visible: false, pinned: el.classList.contains('nx-pin') }
})

// Progress of a pinned section: 0 when its sticky stage reaches the top, 1 when it is about to leave
const progressOf = (el) => {
  const r = el.getBoundingClientRect()
  const travel = el.offsetHeight - window.innerHeight
  return travel <= 0 ? 1 : Math.min(1, Math.max(0, -r.top / travel))
}

let ticking = false
const onScroll = () => {
  ticking = false
  for (const s of scenes) {
    if (s.visible && s.api.progress) s.api.progress(s.pinned ? progressOf(s.el) : 1)
  }
  updateBar()
}
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll) } }, { passive: true })
window.addEventListener('resize', () => { scenes.forEach((s) => s.api.resize?.()); onScroll() })

const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const s = scenes.find((x) => x.el === e.target)
    s.visible = e.isIntersecting
    if (s.visible) { s.api.progress?.(s.pinned ? progressOf(s.el) : 1); kick() }
  }
}, { rootMargin: '10% 0px' })
scenes.forEach((s) => io.observe(s.el))

let raf = 0
let last = 0
const loop = (now) => {
  raf = 0
  const dt = last ? Math.min(64, now - last) : 16
  last = now
  let any = false
  for (const s of scenes) {
    if (s.visible && s.api.frame) { s.api.frame(now, dt); any = true }
  }
  if (any && !document.hidden) raf = requestAnimationFrame(loop)
  else last = 0
}
const kick = () => { if (!raf) raf = requestAnimationFrame(loop) }
document.addEventListener('visibilitychange', () => { if (!document.hidden) kick() })

// ---------- Top bar ----------
const bar = document.querySelector('[data-nav]')
const links = [...document.querySelectorAll('[data-section]')]
const layerNum = document.querySelector('[data-layer-num]')
const layerName = document.querySelector('[data-layer-name]')
const progress = document.querySelector('[data-progress]')
const footer = document.querySelector('.nx-footer')

function updateBar() {
  const probe = bar.offsetHeight + 4
  let current = null
  for (const s of scenes) {
    const r = s.el.getBoundingClientRect()
    if (r.top <= probe && r.bottom > probe) current = s.el
  }
  const dark = true // single graphite theme
  bar.classList.toggle('is-dark', !!dark)
  if (current?.dataset.layer) {
    const [num, ...name] = current.dataset.layer.split(' ')
    if (layerNum.textContent !== num) { layerNum.textContent = num; layerName.textContent = name.join(' ') }
  }
  links.forEach((a) => a.classList.toggle('is-active', a.dataset.section === current?.id))
  const max = document.documentElement.scrollHeight - window.innerHeight
  progress.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`
}

// ---------- Mobile menu ----------
const menu = document.querySelector('[data-menu]')
const sheet = document.querySelector('[data-sheet]')
const setMenu = (open) => { menu.setAttribute('aria-expanded', String(open)); sheet.classList.toggle('is-open', open) }
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'))
sheet.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false) })
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { setMenu(false); menu.focus() }
})

// ---------- Section links: land in the middle of the section, not on its top edge ----------
// Pinned scenes stop where most of the scene has played; others are centred in the viewport.
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]')
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
  const id = a.getAttribute('href').slice(1)
  const el = id && document.getElementById(id)
  if (!el || !el.matches('section')) return
  e.preventDefault()
  const top = el.getBoundingClientRect().top + window.scrollY
  const vh = window.innerHeight
  const y = el.classList.contains('nx-pin')
    ? top + (el.offsetHeight - vh) * 0.6
    : top + Math.max(0, (el.offsetHeight - vh) / 2) - Math.max(0, (vh - el.offsetHeight) / 2)
  window.scrollTo({ top: Math.max(0, y), behavior: reduced ? 'auto' : 'smooth' })
  history.replaceState(null, '', `#${id}`)
})

// ---------- Entry animations: content that isn't scroll-pinned rises in as it arrives ----------
const risers = document.querySelectorAll(
  '.nx-scene:not(.nx-pin) .nx-tag, .nx-scene:not(.nx-pin) .nx-display, .nx-scene:not(.nx-pin) .nx-sub, .nx-scene:not(.nx-pin) .nx-actions, .nx-scene:not(.nx-pin) .nx-tabs, .nx-film, .nx-viewer, .nx-footer-top, .nx-footer-grid > *'
)
const riseIO = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); riseIO.unobserve(e.target) }
}, { rootMargin: '0px 0px -8% 0px' })
risers.forEach((el) => {
  const sibs = [...el.parentElement.children].filter((x) => risers.length && [...risers].includes(x))
  el.style.setProperty('--d', `${Math.min(4, sibs.indexOf(el)) * 90}ms`)
  el.classList.add('nx-rise')
  riseIO.observe(el)
})

// ---------- Sticky quote bar: after the first screen, hidden over the starter and footer ----------
const dock = document.querySelector('[data-dock]')
const heroSec = document.getElementById('top')
const startSec = document.getElementById('start')
let dockClosed = sessionStorage.getItem('nx-dock') === 'closed'
const inView = (el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight * 0.85 && r.bottom > innerHeight * 0.15 }
function updateDock() {
  if (!dock) return
  const show = !dockClosed && heroSec.getBoundingClientRect().bottom < innerHeight * 0.4 && !inView(startSec) &&
    footer.getBoundingClientRect().top > innerHeight - 40 && !sheet.classList.contains('is-open')
  if (show && dock.hidden) dock.hidden = false
  dock.classList.toggle('is-shown', show)
}
dock?.querySelector('[data-dock-close]').addEventListener('click', () => {
  dockClosed = true
  sessionStorage.setItem('nx-dock', 'closed')
  updateDock()
})
window.addEventListener('scroll', () => requestAnimationFrame(updateDock), { passive: true })

// ---------- Buttons: a light sweep the first time each main button scrolls into view ----------
const shineIO = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) {
    setTimeout(() => e.target.classList.add('is-shine'), 250)
    setTimeout(() => e.target.classList.remove('is-shine'), 1400)
    shineIO.unobserve(e.target)
  }
}, { threshold: 0.9 })
if (!reduced) document.querySelectorAll('.nx-cta').forEach((b) => shineIO.observe(b))

// ---------- Magnetic hover for the main buttons (mouse only) ----------
if (!reduced && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  document.querySelectorAll('.nx-cta').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect()
      const x = (e.clientX - r.left - r.width / 2) * 0.18
      const y = (e.clientY - r.top - r.height / 2) * 0.3
      b.style.transform = `translate(${x}px, ${y}px)`
    })
    b.addEventListener('pointerleave', () => { b.style.transform = '' })
  })
}

onScroll()
updateDock()
