// Full-page screenshots of the secondary pages at phone and desktop widths.
const { chromium, devices } = require('playwright')
;(async () => {
  const [CH, OUT, tag, base = 'http://localhost:4173'] = process.argv.slice(2)
  const b = await chromium.launch({ executablePath: CH })
  const pages = ['hanzof', 'lynx350', 'about', 'contact', 'careers', 'procure']
  for (const [n, c] of [['phone', devices['iPhone 13']], ['desk', { viewport: { width: 1440, height: 900 } }]]) {
    const p = await (await b.newContext({ ...c, reducedMotion: 'reduce' })).newPage()
    for (const pg of pages) {
      const errs = []
      p.removeAllListeners('pageerror'); p.on('pageerror', (e) => errs.push(e.message))
      await p.goto(`${base}/${pg}`, { waitUntil: 'networkidle' })
      const H = await p.evaluate(() => document.body.scrollHeight)
      for (let y = 0; y < H; y += 600) { await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(40) }
      await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200)
      await p.screenshot({ path: `${OUT}/${tag}-${n}-${pg}.png`, fullPage: true })
      const wide = await p.evaluate(() => innerWidth - visualViewport.width)
      console.log(tag, n, pg, 'height', H, 'extra width', Math.round(wide), 'errors', errs.length)
    }
  }
  await b.close()
})()
