// Credentials: India drawn as a single outline that traces itself as you scroll, Bengaluru
// pinned; the three credentials light up in turn.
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

export default function place(section, { reduced }) {
  const path = section.querySelector('[data-outline]')
  const pin = section.querySelector('[data-pin]')
  const creds = [...section.querySelectorAll('[data-cred]')]

  // project lon/lat into the 0–100 viewBox (equirectangular, x scaled by cos 22°)
  const k = Math.cos((22 * Math.PI) / 180)
  const xs = INDIA.map(([lon]) => lon * k), ys = INDIA.map(([, lat]) => lat)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const s = 96 / Math.max(maxX - minX, maxY - minY)
  const ox = (100 - (maxX - minX) * s) / 2, oy = (100 - (maxY - minY) * s) / 2
  const P = ([lon, lat]) => [ox + (lon * k - minX) * s, oy + (maxY - lat) * s]
  path.setAttribute('d', 'M' + INDIA.map((pt) => P(pt).map((v) => v.toFixed(2)).join(' ')).join('L') + 'Z')
  const [bx, by] = P(BENGALURU)
  pin.setAttribute('transform', `translate(${bx.toFixed(2)} ${by.toFixed(2)})`)

  return {
    progress(p) {
      path.style.strokeDashoffset = reduced ? 0 : String(1 - Math.min(1, p / 0.55))
      creds.forEach((c, i) => c.classList.toggle('is-on', reduced || p > 0.2 + i * 0.18))
    },
  }
}
