// Round 4e: Ellie, 2026-12-21, after seeing 35% / 38% / 42% mockups on a 390px upright phone.
// "38%" (and "this is for upright only, right? We already decided on the horizontal sizing").
// The 38% mockup was today's upright drawings at 0.911x (41.3% -> 37.6% of card width at 390px).
// Drawings are height-limited, so the same 0.911x reads as a different % at each phone width;
// the test checks 0.911x of today's measured fill at each upright width.
// Sideways phones (round 4c) and desktop must not change. Tile shape must not change.
// Supersedes the old joy-feedback "modest drawings 18-30%" check (Ellie chose the bigger size).
// Fill is measured as the old locked test does: tests/measure.mjs inkExtent, DPR 1, every tile.
// Baselines measured on the round-4d build before any change.
// Locked: see LOCK-round4e.sha256. Run through tests/run-round4e.sh.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { inkExtent } from './measure.mjs'

const LIVE = 'http://localhost:4189/'
const TARGET = 0.911
const UPRIGHT_TOL = 0.02 // ratio to baseline must land in 0.891-0.931
const KEEP_TOL = 0.01 // sideways and desktop: 0.99-1.01 of baseline
const BASE = {
  '360x740': { fill: 0.3684, tile: [152.0, 95.0], touch: true, upright: true },
  '375x812': { fill: 0.4013, tile: [159.5, 99.7], touch: true, upright: true },
  '390x844': { fill: 0.4132, tile: [167.0, 104.4], touch: true, upright: true },
  '844x390': { fill: 0.5134, tile: [249.3, 155.8], touch: true, upright: false },
  '812x375': { fill: 0.5070, tile: [238.7, 149.2], touch: true, upright: false },
  '1440x900': { fill: 0.5269, tile: [421.3, 263.3], touch: false, upright: false },
}

let browser
before(async () => { browser = await chromium.launch() })
after(async () => { await browser?.close() })

async function measure(key) {
  const [width, height] = key.split('x').map(Number)
  const touch = BASE[key].touch
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(LIVE)
  await page.locator('.tile').first().waitFor()
  const tiles = page.locator('.grid .tile')
  const n = await tiles.count()
  const ratios = []
  let overlaps = 0
  for (let i = 0; i < n; i++) {
    const t = tiles.nth(i)
    await t.scrollIntoViewIfNeeded()
    await page.waitForTimeout(120)
    const art = t.locator('.tile-art')
    const ink = inkExtent(await art.screenshot())
    const box = await art.boundingBox()
    if (ink.ink > 0) ratios.push(ink.width / box.width)
    const gap = await t.evaluate((el) => el.querySelector('.tile-meta').getBoundingClientRect().top - el.querySelector('.tile-illo').getBoundingClientRect().bottom)
    if (gap < -0.5) overlaps++
  }
  ratios.sort((a, b) => a - b)
  const tile = await tiles.first().boundingBox()
  await ctx.close()
  return { median: ratios[Math.floor(ratios.length / 2)], count: ratios.length, tile, overlaps }
}

describe('upright phones: drawings at 0.911x of today, nothing else moves', () => {
  for (const key of Object.keys(BASE)) {
    const b = BASE[key]
    const want = b.upright ? `${(TARGET - UPRIGHT_TOL).toFixed(3)}-${(TARGET + UPRIGHT_TOL).toFixed(3)}x` : `unchanged (${1 - KEEP_TOL}-${1 + KEEP_TOL}x)`
    test(`${key}${b.upright ? ' upright' : b.touch ? ' sideways' : ' desktop'}: drawing fill ${want} of ${(b.fill * 100).toFixed(1)}%, tile shape unchanged, drawing clear of title`, { timeout: 300000 }, async () => {
      const m = await measure(key)
      assert.ok(m.count >= 40, `only ${m.count} tiles measured`)
      const r = m.median / b.fill
      if (b.upright) assert.ok(Math.abs(r - TARGET) <= UPRIGHT_TOL, `median fill ${(m.median * 100).toFixed(2)}% is ${r.toFixed(3)}x today, want ${TARGET}x`)
      else assert.ok(Math.abs(r - 1) <= KEEP_TOL, `median fill ${(m.median * 100).toFixed(2)}% moved to ${r.toFixed(3)}x of ${(b.fill * 100).toFixed(2)}%`)
      assert.ok(Math.abs(m.tile.width - b.tile[0]) <= 0.6 && Math.abs(m.tile.height - b.tile[1]) <= 0.6, `tile is ${m.tile.width.toFixed(1)}x${m.tile.height.toFixed(1)}, was ${b.tile.join('x')}`)
      assert.equal(m.overlaps, 0, `${m.overlaps} drawings run into their titles`)
    })
  }
})
