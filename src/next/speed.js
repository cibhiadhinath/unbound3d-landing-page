// Speed: a working day from upload to quote, scrubbed by scroll. Headline words fill in,
// the clock runs 09:00 → 15:00 (6 business hours) and the three steps light up in turn.
export default function speed(section) {
  const title = section.querySelector('[data-words]')
  const clock = section.querySelector('[data-clock]')
  const steps = [...section.querySelectorAll('[data-step]')]

  // Wrap each word in a span; words after the <br> are the accent line
  const lines = title.innerHTML.split(/<br\s*\/?>/i)
  title.innerHTML = lines.map((line, li) => line.trim().split(/\s+/).map((w) => `<span class="w${li ? ' is-accent' : ''}">${w}</span>`).join(' ')).join('<br>')
  const words = [...title.querySelectorAll('.w')]

  const fmt = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(Math.floor(mins % 60)).padStart(2, '0')}`

  return {
    progress(p) {
      const wp = Math.min(1, p / 0.45)
      words.forEach((w, i) => w.classList.toggle('is-on', wp * words.length > i + 0.2))
      const t = Math.min(1, Math.max(0, (p - 0.2) / 0.65))
      clock.textContent = fmt(9 * 60 + t * 6 * 60)
      steps.forEach((s, i) => s.classList.toggle('is-on', t >= [0, 0.4, 0.98][i] && p > 0.18))
    },
  }
}
