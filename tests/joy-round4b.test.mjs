// Round 4b: Ellie's follow-up on the sideways-phone drawings (2026-12-21).
// "Is that the most updated drawing size? ... show me it 1.1 times bigger, and slightly thicker
// lines, also 10% thicker."
// Locked: see LOCK-round4b.sha256. Run through tests/run-round4b.sh.
//
// Baselines below were measured on the newest drawing size (Ellie's origin/main commit 8c58381,
// which dropped the phone tiles' 75% drawing scale), on a sideways phone.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

const LIVE = 'http://localhost:4186/'

const BASE_ILLO_H = { 844: 118, 932: 136 } // drawing box height, px, at the newest size
const SCALE_MIN = 1.08 // "1.1 times bigger"
const SCALE_MAX = 1.15
const LINE_MIN = 1.06 // "10% thicker" lines: ink area per drawing grows ~10%
const LINE_MAX = 1.18
const CARD_RATIO = 640 / 400

let browser
before(async () => {
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
})

async function open(viewport, touch = true, dpr = 1) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(LIVE)
  await page.locator('.tile').first().waitFor()
  return { ctx, page }
}

describe('A. the newest drawing size is in (no 75% shrink on phone tiles)', () => {
  for (const vp of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    test(`${vp.width}x${vp.height}: tile drawings are not scaled down`, async () => {
      const { ctx, page } = await open(vp)
      const t = await page.locator('.grid .tile-illo').first().evaluate((el) => getComputedStyle(el).transform)
      if (t !== 'none') {
        const a = Number(t.match(/matrix\(([^,]+)/)[1])
        assert.ok(a >= 1, `tile drawing is scaled by ${a}`)
      }
      await ctx.close()
    })
  }
})

describe('B. sideways phone: drawings 1.1x bigger, same card shape, clear of the title', () => {
  for (const w of [844, 932]) {
    const vp = { width: w, height: w === 844 ? 390 : 430 }
    test(`${w}x${vp.height}: drawing box is ${SCALE_MIN}-${SCALE_MAX}x the newest size, card stays 640:400, no overlap`, async () => {
      const { ctx, page } = await open(vp)
      const tiles = await page.locator('.grid .tile').evaluateAll((els) =>
        els.slice(0, 12).map((el) => {
          const r = (s) => el.querySelector(s).getBoundingClientRect()
          const title = el.querySelector('.tile-title')
          const range = document.createRange()
          range.selectNodeContents(title)
          const tt = Math.min(...[...range.getClientRects()].map((x) => x.top))
          return { tile: el.getBoundingClientRect(), illo: r('.tile-illo'), art: r('.tile-art'), titleTop: tt }
        }),
      )
      for (const [i, t] of tiles.entries()) {
        const scale = t.illo.height / BASE_ILLO_H[w]
        assert.ok(scale >= SCALE_MIN && scale <= SCALE_MAX, `tile ${i}: drawing box ${t.illo.height.toFixed(1)}px tall = ${scale.toFixed(3)}x`)
        const ratio = t.tile.width / t.tile.height
        assert.ok(Math.abs(ratio - CARD_RATIO) / CARD_RATIO < 0.01, `tile ${i}: card ratio ${ratio.toFixed(3)} is not 640:400`)
        assert.ok(t.illo.top >= t.tile.top - 0.5 && t.illo.left >= t.tile.left - 0.5 && t.illo.right <= t.tile.right + 0.5, `tile ${i}: drawing box runs past the card edge`)
        assert.ok(t.illo.bottom <= t.titleTop + 0.5, `tile ${i}: drawing box (bottom ${t.illo.bottom.toFixed(1)}) runs into the title (top ${t.titleTop.toFixed(1)})`)
      }
      await ctx.close()
    })
  }
})

// Renders a drawing as the site does (a CSS mask over a flat colour) and counts ink pixels.
async function inkOf(page, url) {
  const id = 'probe-' + Math.random().toString(36).slice(2)
  await page.evaluate(
    ([id, url]) =>
      new Promise((res) => {
        const img = new Image()
        img.onload = img.onerror = () => {
          const d = document.createElement('div')
          d.id = id
          Object.assign(d.style, { position: 'fixed', left: '0', top: '0', width: '260px', height: '140px', zIndex: 99999, background: '#fff' })
          const m = document.createElement('div')
          Object.assign(m.style, { width: '100%', height: '100%', background: '#000', maskImage: `url("${url}")`, webkitMaskImage: `url("${url}")`, maskSize: 'contain', webkitMaskSize: 'contain', maskRepeat: 'no-repeat', webkitMaskRepeat: 'no-repeat', maskPosition: 'center', webkitMaskPosition: 'center' })
          d.appendChild(m)
          document.body.appendChild(d)
          requestAnimationFrame(() => requestAnimationFrame(res))
        }
        img.src = url
      }),
    [id, url],
  )
  const png = PNG.sync.read(await page.locator('#' + id).screenshot())
  await page.evaluate((id) => document.getElementById(id).remove(), id)
  let ink = 0
  for (let k = 0; k < png.data.length; k += 4) ink += (255 - png.data[k]) / 255
  return ink
}

describe('C. sideways phone: lines about 10% thicker; upright phone keeps the original lines', () => {
  test(`844x390: each tile draws a thickened file, ${LINE_MIN}-${LINE_MAX}x the ink of the original`, async () => {
    const { ctx, page } = await open({ width: 844, height: 390 }, true, 3)
    await page.locator('.grid').scrollIntoViewIfNeeded()
    // Drawings load lazily: bring the last sampled tile on screen so all 12 have loaded.
    await page.locator('.grid .tile').nth(11).scrollIntoViewIfNeeded()
    await page.waitForTimeout(800)
    const pairs = await page.locator('.grid .tile').evaluateAll((els) =>
      els.slice(0, 12).map((el) => ({ used: getComputedStyle(el.querySelector('.tile-illo')).maskImage })),
    )
    const originals = await page.evaluate(() => [...document.querySelectorAll('.grid .tile-illo')].slice(0, 12).map((el) => el.style.maskImage))
    const ratios = []
    for (let i = 0; i < pairs.length; i++) {
      const used = pairs[i].used.match(/url\("?([^")]+)"?\)/)?.[1]
      const orig = originals[i].match(/url\("?([^")]+)"?\)/)?.[1]
      assert.ok(used && orig, `tile ${i}: no drawing loaded`)
      assert.notEqual(new URL(used, LIVE).pathname, new URL(orig, LIVE).pathname, `tile ${i}: sideways tile uses the original file`)
      const r = (await inkOf(page, used)) / (await inkOf(page, orig))
      ratios.push(r)
      assert.ok(r >= LINE_MIN && r <= LINE_MAX, `tile ${i}: ink ratio ${r.toFixed(3)} (lines not ~10% thicker)`)
    }
    await ctx.close()
  })
  test('390x844 (upright phone): tiles draw the original files', async () => {
    const { ctx, page } = await open({ width: 390, height: 844 })
    const r = await page.locator('.grid .tile-illo').first().evaluate((el) => ({ used: getComputedStyle(el).maskImage, orig: el.style.maskImage }))
    const p = (s) => new URL(s.match(/url\("?([^")]+)"?\)/)[1], LIVE).pathname
    assert.equal(p(r.used), p(r.orig))
    await ctx.close()
  })
})
