// Fleet: tiles of the real Lynx 350 photo with an illustrative status overlay. Scrolling runs the
// jobs forward (layer counters and progress bars); each tile is at a different point in its job.
const JOBS = [
  { id: 'Lynx 350 · 01', layers: 412, start: 0.15 },
  { id: 'Lynx 350 · 02', layers: 268, start: 0.55 },
  { id: 'Lynx 350 · 03', layers: 590, start: 0.0 },
  { id: 'Lynx 350 · 04', layers: 334, start: 0.32 },
]

export default function fleet(section, { reduced }) {
  const grid = section.querySelector('[data-fleet]')
  const tpl = grid.querySelector('template')
  const narrow = window.matchMedia('(max-width: 999px)')

  const tiles = JOBS.map((job) => {
    const node = tpl.content.firstElementChild.cloneNode(true)
    node.querySelector('img').alt = `${job.id} printing`
    node.querySelector('.nx-tile-id').textContent = job.id
    node.querySelector('.nx-tile-layer em').textContent = job.layers
    grid.append(node)
    return {
      job, node,
      layer: node.querySelector('.nx-tile-layer b'),
      bar: node.querySelector('.nx-tile-bar i'),
      state: node.querySelector('.nx-tile-state'),
    }
  })

  return {
    progress(p) {
      tiles.forEach((t, i) => {
        t.node.hidden = narrow.matches && i > 3
        const prog = reduced ? 0.6 : Math.min(1, t.job.start + p * 0.9)
        const done = prog >= 1
        t.layer.textContent = done ? t.job.layers : Math.floor(prog * t.job.layers)
        t.bar.style.transform = `scaleX(${prog})`
        t.state.classList.toggle('is-done', done)
        t.state.lastChild.textContent = done ? ' Done' : ' Printing'
      })
    },
  }
}
