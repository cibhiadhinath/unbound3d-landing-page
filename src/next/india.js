// India: a dot-matrix map (simplified outline). Dots light up outward from Bengaluru as you
// scroll; the second pill appears late. Reduced motion: fully lit, static.
import { fitCanvas } from './rings.js'

// Simplified mainland outline (lon, lat), clockwise from Kutch
const INDIA = [
  [68.4, 23.5], [69.5, 22.4], [70.4, 21.0], [72.1, 21.2], [72.6, 22.2], [72.9, 20.4], [72.8, 19.0], [73.2, 17.3],
  [73.6, 15.8], [74.1, 14.8], [74.6, 13.2], [75.0, 12.3], [75.6, 11.3], [76.1, 10.2], [76.5, 9.0], [77.0, 8.3],
  [77.5, 8.1], [78.1, 8.9], [78.4, 9.5], [79.3, 10.3], [79.8, 10.4], [79.9, 11.7], [80.2, 13.0], [80.3, 15.0],
  [81.2, 16.4], [82.3, 17.0], [83.4, 18.0], [84.8, 19.3], [86.0, 20.0], [86.9, 21.0], [87.4, 21.6], [88.2, 21.8],
  [88.8, 21.6], [89.1, 22.1], [88.9, 23.5], [88.6, 24.3], [88.1, 24.9], [88.5, 25.6], [89.8, 25.9], [89.9, 25.3],
  [90.6, 25.2], [92.0, 25.1], [92.4, 24.3], [91.9, 23.6], [91.7, 22.9], [92.3, 23.0], [92.6, 21.9], [93.3, 23.0],
  [93.4, 24.0], [94.2, 23.9], [94.6, 25.1], [95.2, 26.0], [95.0, 26.6], [96.0, 27.3], [97.1, 27.8], [97.3, 28.2],
  [96.2, 29.1], [95.4, 29.0], [94.6, 29.3], [93.0, 28.3], [91.6, 27.8], [91.7, 26.8], [89.8, 26.7], [88.8, 27.1],
  [88.8, 28.0], [88.1, 27.9], [88.0, 26.4], [86.0, 26.6], [84.6, 27.2], [84.1, 27.5], [83.3, 27.4], [82.0, 27.9],
  [80.9, 28.6], [80.1, 28.8], [80.5, 29.7], [81.1, 30.2], [79.4, 31.0], [78.8, 31.4], [78.7, 32.6], [79.2, 33.0],
  [78.9, 34.3], [77.8, 35.5], [76.8, 35.7], [75.9, 36.6], [74.5, 37.0], [73.8, 36.7], [74.1, 35.4], [73.6, 34.6],
  [74.2, 34.1], [74.1, 33.0], [74.6, 32.6], [75.3, 32.2], [74.6, 31.0], [74.0, 30.4], [73.4, 29.9], [72.8, 28.9],
  [71.8, 27.9], [70.6, 28.0], [69.6, 27.1], [70.1, 26.4], [70.2, 25.3], [71.0, 24.4], [69.3, 24.3],
]
const BENGALURU = [77.59, 12.97]

const inside = (x, y, poly) => {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

export default function india(section, { reduced }) {
  const canvas = section.querySelector('canvas')
  const late = section.querySelector('[data-pill-late]')
  const { state, resize } = fitCanvas(canvas)
  let p = reduced ? 1 : 0

  // dot grid in lon/lat (0.62° spacing), with distance from Bengaluru for the reveal
  const STEP = 0.62
  const dots = []
  const k = Math.cos((22 * Math.PI) / 180) // equirectangular x-scale at the map's middle latitude
  for (let lat = 6; lat <= 37.5; lat += STEP) {
    for (let lon = 67.5; lon <= 97.8; lon += STEP / k) {
      if (inside(lon, lat, INDIA)) {
        const d = Math.hypot((lon - BENGALURU[0]) * k, lat - BENGALURU[1])
        dots.push([lon, lat, d])
      }
    }
  }
  const maxD = Math.max(...dots.map((d) => d[2]))

  const draw = (now) => {
    const { ctx, w, h } = state
    if (!w) return
    ctx.clearRect(0, 0, w, h)
    const lonSpan = (97.8 - 67.5) * k, latSpan = 37.5 - 6
    const S = Math.min(w / lonSpan, h / latSpan) * 0.94
    const ox = (w - lonSpan * S) / 2, oy = (h - latSpan * S) / 2
    const X = (lon) => ox + (lon - 67.5) * k * S
    const Y = (lat) => oy + (37.5 - lat) * S
    const r = Math.max(1.1, STEP * S * 0.3)
    const reach = (0.08 + p * 1.05) * maxD

    for (const [lon, lat, d] of dots) {
      const on = d <= reach
      const edge = on && d > reach - maxD * 0.08
      ctx.fillStyle = on ? (edge ? 'rgba(47,107,255,0.95)' : 'rgba(47,107,255,0.55)') : 'rgba(17,17,19,0.16)'
      const s = on ? r * 1.15 : r
      ctx.fillRect(X(lon) - s, Y(lat) - s, s * 2, s * 2)
    }

    // Bengaluru pin with a pulse
    const bx = X(BENGALURU[0]), by = Y(BENGALURU[1])
    const pulse = reduced ? 0.5 : (now / 1400) % 1
    ctx.beginPath(); ctx.arc(bx, by, 6 + pulse * 22, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(47,107,255,${0.55 * (1 - pulse)})`; ctx.lineWidth = 1.5; ctx.stroke()
    ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2)
    ctx.fillStyle = '#111113'; ctx.fill()
    ctx.beginPath(); ctx.arc(bx, by, 2.2, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'; ctx.fill()
  }

  new ResizeObserver(() => { resize(); draw(performance.now()) }).observe(canvas)

  return {
    progress(v) { p = reduced ? 1 : Math.min(1, v / 0.75); late.classList.toggle('is-on', reduced || v > 0.55); if (reduced) draw(0) },
    frame(now) { draw(now) },
    resize() { resize(); draw(performance.now()) },
  }
}
