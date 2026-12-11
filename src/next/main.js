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
  return { el, api, visible: false, scrub: el.hasAttribute('data-scrub') }
})

// Nothing is pinned: the page scrolls freely. The hero scrubs with the first part of the scroll;
// every other story scene plays on its own once it is properly on screen (top above 55% of the
// viewport), at its own pace, and resets when it drops back below the screen so it replays.
// These play under Reduce Motion too (calm mode): they are short, gentle and happen once.
// Uses the large-viewport height, so the iPhone address bar showing/hiding doesn't jolt it.
const vh = () => document.documentElement.clientHeight
const PLAY_MS = { speed: 2800, lynx: 2600, place: 2200, clients: 4200 }
const heroProgress = () => Math.min(1, Math.max(0, window.scrollY / (vh() * (window.innerWidth >= 1000 ? 0.32 : 0.7))))
const ease = (t) => 1 - Math.pow(1 - t, 3)

function checkPlays() {
  for (const s of scenes) {
    if (!s.scrub || s.el.dataset.scrub === 'top' || !s.api.progress) continue
    const r = s.el.getBoundingClientRect()
    if (!s.started && r.top < vh() * 0.55 && r.bottom > vh() * 0.35) {
      s.started = performance.now()
      kick()
    } else if (s.started && r.top > vh() * 0.97) {
      s.started = 0
      s.done = false
      s.api.progress(0)
    }
  }
}

// Phones: a section fades away as the next one takes over the screen, so only one is in view.
// Driven by where the section's bottom edge sits: fully there until it climbs past 60% of the
// screen, gone by the time it reaches 25%.
const sections = [...document.querySelectorAll('main > section, .nx-scene')].filter((el, i, a) => a.indexOf(el) === i)
function fadeOut() {
  const phone = window.innerWidth < 1000
  const h = vh()
  for (const el of sections) {
    let o = 1
    if (phone) {
      const b = el.getBoundingClientRect().bottom
      o = Math.min(1, Math.max(0, (b - h * 0.25) / (h * 0.35)))
    }
    const v = o >= 1 ? '' : o.toFixed(3)
    if (el.style.opacity !== v) el.style.opacity = v
  }
}

let ticking = false
const onScroll = () => {
  ticking = false
  for (const s of scenes) {
    if (s.visible && s.api.progress && (!s.scrub || s.el.dataset.scrub === 'top')) s.api.progress(s.scrub ? heroProgress() : 1)
  }
  checkPlays()
  fadeOut()
  updateBar()
}
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll) } }, { passive: true })
// iPhone fires resize whenever the address bar slides; only a real width change re-lays scenes
let lastW = window.innerWidth
window.addEventListener('resize', () => {
  if (window.innerWidth !== lastW) { lastW = window.innerWidth; scenes.forEach((s) => s.api.resize?.()) }
  onScroll()
})

const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const s = scenes.find((x) => x.el === e.target)
    s.visible = e.isIntersecting
    if (!s.visible) continue
    if (!s.scrub) s.api.progress?.(1)
    else if (s.el.dataset.scrub === 'top') s.api.progress?.(heroProgress())
    else if (!s.started) s.api.progress?.(0)
    kick()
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
    if (s.started && !s.done) {
      const t = Math.min(1, (now - s.started) / (PLAY_MS[s.el.dataset.scene] || 2600))
      s.api.progress(ease(t))
      s.done = t >= 1
      if (!s.done) any = true
    }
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
// The section is centred in the viewport (tall ones show their middle).
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]')
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return
  const id = a.getAttribute('href').slice(1)
  const el = id && document.getElementById(id)
  if (!el || !el.matches('section')) return
  e.preventDefault()
  const top = el.getBoundingClientRect().top + window.scrollY
  const vh = window.innerHeight
  const y = top + Math.max(0, (el.offsetHeight - vh) / 2) - Math.max(0, (vh - el.offsetHeight) / 2)
  window.scrollTo({ top: Math.max(0, y), behavior: reduced ? 'auto' : 'smooth' })
  history.replaceState(null, '', `#${id}`)
})

// ---------- Entry animations: content that isn't scroll-pinned rises in as it arrives ----------
const risers = document.querySelectorAll(
  '.nx-scene:not([data-scrub]):not(.nx-hero) .nx-tag, .nx-scene:not([data-scrub]):not(.nx-hero) .nx-display, .nx-scene:not([data-scrub]):not(.nx-hero) .nx-sub, .nx-scene:not([data-scrub]):not(.nx-hero) .nx-actions, .nx-scene:not([data-scrub]) .nx-tabs, .nx-film, .nx-viewer, .nx-footer-top, .nx-footer-grid > *'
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

import('../cursor.js').then((m) => m.default())

onScroll()
updateDock()
