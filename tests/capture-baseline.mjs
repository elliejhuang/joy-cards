// Run once, on the code before the feedback changes, to record each card's current ink
// widths. The floor test compares against these, so art can't quietly shrink.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright'
import { BASE, openTile, closeCard, measureOpenCard } from './measure.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const WIDTHS = [1024, 1280, 1440]
const browser = await chromium.launch()
const out = {}
for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(BASE)
  const n = await page.locator('.grid .tile').count()
  out[width] = {}
  for (let i = 0; i < n; i++) {
    await openTile(page, i)
    const m = await measureOpenCard(page)
    out[width][m.title] = { left: m.left, right: m.right, width: m.width, ink: m.ink, w: m.w }
    await closeCard(page)
  }
  await ctx.close()
  console.log(`width ${width}: ${n} cards measured`)
}
await browser.close()
writeFileSync(join(here, 'baseline-ink.json'), JSON.stringify(out, null, 2) + '\n')
console.log('wrote baseline-ink.json')
