// Customers: the names start as outlines (unprinted) and print solid one by one as you scroll;
// the name being printed is blue, and the counter ticks up. Without JS every name is solid.
import { smoothstep } from './rings.js'

export default function clients(section) {
  const items = [...section.querySelectorAll('[data-clients] li')]
  const count = section.querySelector('[data-clients-count]')
  const N = items.length
  let shown = -1

  return {
    progress(p) {
      const n = Math.round(smoothstep(0.06, 0.82, p) * N)
      if (n === shown) return
      shown = n
      items.forEach((li, i) => {
        li.classList.toggle('is-on', i < n)
        li.classList.toggle('is-cur', i === n - 1 && n < N)
      })
      count.textContent = String(n).padStart(2, '0')
    },
  }
}
