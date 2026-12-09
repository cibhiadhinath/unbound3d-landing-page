// Scroll-story controller for /next: pinned-scene progress, nav state, menu, scene lifecycle.
import './next.css'
import hero from './hero.js'
import xray from './xray.js'
import speed from './speed.js'
import lynx from './lynx.js'
import factory from './factory.js'
import india from './india.js'
import drop from './drop.js'

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const factories = { hero, xray, speed, lynx, factory, india, drop }

// ---------- Scenes ----------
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
    if (s.visible && s.api.progress) s.api.progress(reduced ? 1 : s.pinned ? progressOf(s.el) : 1)
  }
  updateNav()
}
window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll) } }, { passive: true })
window.addEventListener('resize', () => { scenes.forEach((s) => s.api.resize?.()); onScroll() })

const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    const s = scenes.find((x) => x.el === e.target)
    s.visible = e.isIntersecting
    if (s.visible) { s.api.progress?.(reduced ? 1 : s.pinned ? progressOf(s.el) : 1); kick() }
  }
}, { rootMargin: '10% 0px' })
scenes.forEach((s) => io.observe(s.el))

// One animation loop for every visible scene that animates over time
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

// ---------- Nav: active section + dark mode over dark scenes ----------
const nav = document.querySelector('[data-nav]')
const links = [...document.querySelectorAll('[data-section]')]

function updateNav() {
  const probe = (nav.getBoundingClientRect().bottom + 8)
  let dark = false
  let active = null
  for (const s of scenes) {
    const r = s.el.getBoundingClientRect()
    if (r.top <= probe && r.bottom > probe) {
      dark = s.el.classList.contains('nx-dark')
      active = s.el.id
    }
  }
  const footer = document.querySelector('.nx-footer').getBoundingClientRect()
  if (footer.top <= probe) dark = true
  nav.classList.toggle('is-dark', dark)
  links.forEach((a) => a.classList.toggle('is-active', a.dataset.section === active))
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

onScroll()
