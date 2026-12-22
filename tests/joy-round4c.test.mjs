// Round 4c: Ellie's picks after reviewing round 4b (2026-12-21).
// 1. "I love the D soft tint, 10% purple wash, no outline" -> the phone's top Buy the books pill.
// 2. Sideways-phone drawings "5% smaller than your newest size (origin/main)". This supersedes
//    round 4b's item B (1.1x); 4b's B is expected to fail from here on. 4b's C (heavier lines)
//    still holds.
// Locked: see LOCK-round4c.sha256. Run through tests/run-round4c.sh.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const LIVE = 'http://localhost:4187/'

// Drawing box height on a sideways phone at Ellie's newest size (origin/main 8c58381 tile
// padding, no scale), measured 2026-12-21.
const NEWEST_H = { 844: 121.83, 932: 140.16 }
const SIZE_MIN = 0.93 // "5% smaller" = 0.95
const SIZE_MAX = 0.97
const CARD_RATIO = 640 / 400
const WASH_MIN = 0.06 // "10% purple wash"
const WASH_MAX = 0.14
const LABEL_MIN_CONTRAST = 4.5
const PAGE_BGS = [
  [255, 252, 254], // --page-top
  [253, 239, 248], // --page
]
const SOLID_PURPLE = 'rgb(106, 38, 207)'

let browser
before(async () => {
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
})
async function open(viewport, touch = true) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(LIVE)
  await page.locator('.tile').first().waitFor()
  return { ctx, page }
}
const lum = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
const parse = (s) => {
  const n = s.match(/[\d.]+/g).map(Number)
  return { rgb: n.slice(0, 3), a: n.length > 3 ? n[3] : 1 }
}
const isPurple = ([r, g, b]) => b > r && r > g && b - g > 100

describe('1. phone top "Buy the books" is option D: a ~10% purple wash, no outline', () => {
  const hero = '.hero-actions a.btn-glass:not(.btn-glass-solid)'
  for (const [vp, label] of [
    [{ width: 360, height: 740 }, '360px'],
    [{ width: 390, height: 844 }, '390px'],
    [{ width: 812, height: 375 }, 'sideways 812x375'],
  ]) {
    test(`${label}: purple wash ${WASH_MIN}-${WASH_MAX}, no visible outline, label >= ${LABEL_MIN_CONTRAST}:1`, async () => {
      const { ctx, page } = await open(vp)
      const s = await page.locator(hero).evaluate((el) => {
        const cs = getComputedStyle(el)
        return { bg: cs.backgroundColor, color: cs.color, bw: parseFloat(cs.borderTopWidth), bs: cs.borderTopStyle, bc: cs.borderTopColor, shadow: cs.boxShadow, shown: el.offsetParent !== null }
      })
      assert.ok(s.shown, 'Buy the books is hidden')
      const bg = parse(s.bg)
      assert.ok(isPurple(bg.rgb), `wash ${s.bg} is not purple`)
      assert.ok(bg.a >= WASH_MIN && bg.a <= WASH_MAX, `wash opacity ${bg.a}`)
      const bc = parse(s.bc)
      assert.ok(s.bs === 'none' || s.bw === 0 || bc.a === 0, `outline still shows: ${s.bw}px ${s.bs} ${s.bc}`)
      assert.ok(!/inset/.test(s.shadow), `inset ring still shows: ${s.shadow}`)
      const fg = parse(s.color).rgb
      assert.ok(isPurple(fg), `label ${s.color} is not purple`)
      for (const page of PAGE_BGS) {
        const under = page.map((c, i) => Math.round(bg.rgb[i] * bg.a + c * (1 - bg.a)))
        const c = contrast(fg, under)
        assert.ok(c >= LABEL_MIN_CONTRAST, `label contrast ${c.toFixed(2)}:1 on the wash`)
      }
      await ctx.close()
    })
  }
  test('desktop 1440px: top Buy pill unchanged (solid purple)', async () => {
    const { ctx, page } = await open({ width: 1440, height: 1000 }, false)
    assert.equal(await page.locator(hero).evaluate((el) => getComputedStyle(el).backgroundColor), SOLID_PURPLE)
    await ctx.close()
  })
  test('390px: footer Buy pill unchanged (solid purple; option D there is a mockup only)', async () => {
    const { ctx, page } = await open({ width: 390, height: 844 })
    assert.equal(await page.locator('.footer-buy').evaluate((el) => getComputedStyle(el).backgroundColor), SOLID_PURPLE)
    await ctx.close()
  })
})

describe('2. sideways phone: drawings 5% smaller than the newest size, heavier lines kept', () => {
  for (const w of [844, 932]) {
    const vp = { width: w, height: w === 844 ? 390 : 430 }
    test(`${w}x${vp.height}: drawing ${SIZE_MIN}-${SIZE_MAX}x of ${NEWEST_H[w]}px, card 640:400, clear of title, thickened file`, async () => {
      const { ctx, page } = await open(vp)
      const tiles = await page.locator('.grid .tile').evaluateAll((els) =>
        els.slice(0, 12).map((el) => {
          const illo = el.querySelector('.tile-illo')
          const range = document.createRange()
          range.selectNodeContents(el.querySelector('.tile-title'))
          return {
            tile: el.getBoundingClientRect().toJSON(),
            illo: illo.getBoundingClientRect().toJSON(),
            titleTop: Math.min(...[...range.getClientRects()].map((x) => x.top)),
            used: getComputedStyle(illo).maskImage,
            orig: illo.style.maskImage,
          }
        }),
      )
      for (const [i, t] of tiles.entries()) {
        const k = t.illo.height / NEWEST_H[w]
        assert.ok(k >= SIZE_MIN && k <= SIZE_MAX, `tile ${i}: drawing ${t.illo.height.toFixed(1)}px = ${k.toFixed(3)}x the newest size`)
        const ratio = t.tile.width / t.tile.height
        assert.ok(Math.abs(ratio - CARD_RATIO) / CARD_RATIO < 0.01, `tile ${i}: card ratio ${ratio.toFixed(3)}`)
        assert.ok(t.illo.bottom <= t.titleTop + 0.5, `tile ${i}: drawing runs into the title`)
        assert.ok(t.illo.top >= t.tile.top - 0.5, `tile ${i}: drawing runs past the card top`)
        if (t.orig) assert.ok(/illustrations-bold/.test(t.used), `tile ${i}: not using the heavier-line drawing (${t.used})`)
      }
      await ctx.close()
    })
  }
})
