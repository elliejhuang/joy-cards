// Gives every illustration the same canvas (viewBox), centred on its own ink. Each drawing
// then draws at one common scale and sits dead centre in its box, so margins come out even
// and no drawing is scaled differently from another. Paths are not touched.
// Run after scripts/import_sheet.py, which copies the original SVGs in again.
// Usage: node scripts/normalize-illustrations.mjs
import { chromium } from 'playwright'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'illustrations')
const PAD = 4 // stroke half-width the bounding box leaves out
const files = readdirSync(root)
  .filter((d) => d.startsWith('vol'))
  .flatMap((d) => readdirSync(join(root, d)).filter((f) => f.endsWith('.svg')).map((f) => join(root, d, f)))

const browser = await chromium.launch()
const page = await browser.newPage()
const boxes = new Map()
for (const f of files) {
  await page.goto(pathToFileURL(f).href)
  boxes.set(f, await page.evaluate(() => {
    const b = document.documentElement.getBBox()
    return { x: b.x, y: b.y, w: b.width, h: b.height }
  }))
}
await browser.close()

const W = Math.max(...[...boxes.values()].map((b) => b.w)) + 2 * PAD
const H = Math.max(...[...boxes.values()].map((b) => b.h)) + 2 * PAD
for (const [f, b] of boxes) {
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const vb = [cx - W / 2, cy - H / 2, W, H].map((n) => +n.toFixed(2)).join(' ')
  const src = readFileSync(f, 'utf8')
  const out = src
    .replace(/<svg([^>]*?)\swidth="[^"]*"/, `<svg$1 width="${W.toFixed(2)}"`)
    .replace(/\sheight="[^"]*"(?=[^>]*viewBox)/, ` height="${H.toFixed(2)}"`)
    .replace(/\sviewBox="[^"]*"/, ` viewBox="${vb}"`)
  if (!/\sviewBox="/.test(src)) throw new Error(`no viewBox found in ${f}`)
  if (out !== src) writeFileSync(f, out) // already normalized: nothing to write
}
console.log(`normalized ${files.length} illustrations to a ${W.toFixed(1)} x ${H.toFixed(1)} canvas`)
