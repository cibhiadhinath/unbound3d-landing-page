// Lynx 350: scroll zooms the printer toward its hotend while the spec notes appear.
import { smoothstep } from './rings.js'

export default function lynx(section, { reduced }) {
  const zoom = section.querySelector('[data-lynx-zoom]')
  const notes = [...section.querySelectorAll('[data-note]')]
  const narrow = () => window.matchMedia('(max-width: 900px)').matches

  return {
    progress(p) {
      const max = narrow() ? 0.45 : 0.6 // source image is ~500 px: keep the zoom sharp
      const z = reduced ? 0 : smoothstep(0.12, 0.7, p)
      zoom.style.transform = `scale(${1 + max * z})`
      notes.forEach((n, i) => n.classList.toggle('is-on', reduced || p > 0.3 + i * 0.13))
    },
  }
}
