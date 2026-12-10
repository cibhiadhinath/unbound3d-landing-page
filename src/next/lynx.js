// Lynx 350: specs appear one by one as you scroll, each tied to a numbered point on the photo.
// Desktop draws leader lines from each spec to its point; phones show numbered dots + a list.
export default function lynx(section, { reduced }) {
  const stage = section.querySelector('[data-lynx-stage]')
  const photo = stage.querySelector('.nx-lynx-photo')
  const specs = [...stage.querySelectorAll('[data-spec]')]
  const dots = [...stage.querySelectorAll('[data-dot]')]
  const svg = stage.querySelector('.nx-leaders')
  const NS = 'http://www.w3.org/2000/svg'
  const phoneMQ = window.matchMedia('(max-width: 999px)')
  let phone = phoneMQ.matches
  phoneMQ.addEventListener('change', (m) => { phone = m.matches })
  const lines = specs.map(() => {
    const l = document.createElementNS(NS, 'line')
    l.setAttribute('pathLength', '1')
    svg.append(l)
    return l
  })

  const layout = () => {
    if (getComputedStyle(svg).display === 'none') return
    const s = stage.getBoundingClientRect()
    const ph = photo.getBoundingClientRect()
    specs.forEach((li, i) => {
      const [fx, fy] = li.dataset.anchor.split(',').map(Number)
      const r = li.getBoundingClientRect()
      const left = li.classList.contains('is-left')
      lines[i].setAttribute('x1', (left ? r.right : r.left) - s.left)
      lines[i].setAttribute('y1', r.top - s.top + r.height / 2)
      lines[i].setAttribute('x2', ph.left - s.left + fx * ph.width)
      lines[i].setAttribute('y2', ph.top - s.top + fy * ph.height)
    })
  }
  new ResizeObserver(layout).observe(stage)

  return {
    progress(p) {
      specs.forEach((li, i) => {
        // phones: specs arrive soon after the scene pins so the screen is never empty
        const on = phone ? p > 0.02 + i * 0.1 : p > 0.12 + i * 0.17
        li.classList.toggle('is-on', on)
        dots[i].classList.toggle('is-on', on)
        lines[i].classList.toggle('is-on', on)
      })
      layout()
    },
    resize: layout,
  }
}
