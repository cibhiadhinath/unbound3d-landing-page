// Fleet film: a muted, looping product film of the Lynx 350. It loads only when the section is
// near, plays while it's on screen and pauses when it isn't; phones get the 960 px encode.
// A Pause/Play control is always available. It plays for everyone (the Pause control covers reduced-motion visitors).
export default function fleet(section, { reduced }) {
  const video = section.querySelector('video')
  const toggle = section.querySelector('[data-film-toggle]')
  const time = section.querySelector('[data-film-time]')
  const small = window.matchMedia('(max-width: 899px)').matches
  let loaded = false
  let userPaused = false
  let onScreen = false

  if (small) video.poster = video.dataset.posterSm

  const load = () => {
    if (loaded) return
    loaded = true
    video.src = small ? video.dataset.srcSm : video.dataset.srcLg
    video.preload = 'auto'
  }

  const sync = () => {
    toggle.textContent = video.paused ? 'Play' : 'Pause'
    toggle.setAttribute('aria-pressed', String(!video.paused))
  }
  const play = () => { load(); video.play().then(sync).catch(sync) }

  toggle.addEventListener('click', () => {
    if (video.paused) { userPaused = false; play() } else { userPaused = true; video.pause(); sync() }
  })
  video.addEventListener('timeupdate', () => {
    const s = Math.floor(video.currentTime)
    time.textContent = `00:${String(s).padStart(2, '0')}`
  })
  video.addEventListener('pause', sync)
  video.addEventListener('play', sync)

  // start fetching a little before it scrolls into view
  new IntersectionObserver(([e]) => { if (e.isIntersecting) load() }, { rootMargin: '600px 0px' }).observe(section)
  new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting
    if (onScreen && !userPaused) play()
    else if (!onScreen && !video.paused) video.pause()
  }, { threshold: 0.3 }).observe(video)

  sync()
  return {}
}
