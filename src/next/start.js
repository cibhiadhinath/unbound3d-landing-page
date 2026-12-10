// Start a quote: three rows of choices build a WhatsApp message an engineer can act on.
// Works with any subset of choices; the summary and progress dots show what's picked.
const WA = 'https://wa.me/917558150570'

export default function start(section) {
  const form = section.querySelector('[data-starter]')
  const summary = section.querySelector('[data-summary]')
  const wa = section.querySelector('[data-wa]')
  const dots = [...section.querySelectorAll('[data-step-dot]')]

  const read = () => {
    const get = (n) => form.querySelector(`input[name="${n}"]:checked`)
    return { part: get('part'), material: get('material'), qty: get('qty') }
  }

  const update = () => {
    const { part, material, qty } = read()
    const picked = [part, material, qty].filter(Boolean).length
    dots.forEach((d, i) => d.classList.toggle('is-on', i < picked))

    const what = part ? part.value : 'part'
    const mat = material?.value ? ` in ${material.value}` : ''
    const amount = qty ? `, quantity ${qty.value}` : ''
    const line = `${what[0].toUpperCase()}${what.slice(1)}${mat}${amount}`
    summary.textContent = picked ? `${line}.${picked < 3 ? ' Add the rest, or send as is.' : ' Ready to send.'}` : 'Pick one option in each row.'
    summary.classList.toggle('is-ready', picked === 3)

    const text = `Hi Unbound3D, I'd like a quote. ${line}.`
    wa.href = `${WA}?text=${encodeURIComponent(text)}`
    if (picked === 3) { wa.classList.remove('is-shine'); void wa.offsetWidth; wa.classList.add('is-shine') }
  }

  form.addEventListener('change', update)
  form.addEventListener('submit', (e) => e.preventDefault())
  update()
  return {}
}
