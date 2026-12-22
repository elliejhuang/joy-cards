// Dev-only: finds, per drawing, the stroke width that makes its lines ~10% heavier (ink area
// x1.10 when drawn as a mask at tile size), and saves it to scripts/bold-widths.json for
// bold-illustrations.mjs. A fixed width over-thickens drawings with fine hatching, so each file
// gets its own. Re-run when drawings are added: node scripts/calibrate-bold.mjs
import { chromium } from 'playwright'
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const TARGET = 1.1
const root = process.cwd()
const src = join(root, 'public/illustrations')
const files = []
const walk = (d) => readdirSync(d).forEach((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : n.endsWith('.svg') && files.push(join(d, n))))
walk(src)

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 300, height: 180 }, deviceScaleFactor: 3 })).newPage()
await page.setContent('<div id="m" style="width:260px;height:140px;background:#000;mask-size:contain;mask-repeat:no-repeat;mask-position:center"></div>')
const ink = async (svg) => {
  await page.evaluate(async (svg) => {
    const url = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)))
    await new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = url })
    document.getElementById('m').style.maskImage = `url("${url}")`
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  }, svg)
  const buf = await page.locator('#m').screenshot({ omitBackground: true })
  const { PNG } = await import('pngjs')
  const d = PNG.sync.read(buf).data
  let s = 0
  for (let k = 3; k < d.length; k += 4) s += d[k] / 255
  return s
}
const withStroke = (svg, w) => svg.replace(/<svg\b/, `<svg stroke="#000" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`)

const widths = {}
for (const f of files) {
  const svg = readFileSync(f, 'utf8')
  const base = await ink(svg)
  const vb = svg.match(/viewBox="([^"]+)"/)[1].trim().split(/[\s,]+/).map(Number)
  let lo = 0, hi = Math.max(vb[2], vb[3]) / 40
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2
    ;((await ink(withStroke(svg, mid))) / base < TARGET ? (lo = mid) : (hi = mid))
  }
  widths[f.slice(src.length + 1)] = +((lo + hi) / 2).toFixed(4)
}
await browser.close()
writeFileSync(join(root, 'scripts/bold-widths.json'), JSON.stringify(widths, null, 2) + '\n')
console.log(`calibrated ${files.length} drawings`)
