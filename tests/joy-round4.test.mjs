// Verifiable tests for the Joy Cards round-4 feedback (Eugene's email, 2026-12-21).
// Locked: see LOCK-round4.sha256. Run through tests/run-round4.sh, which checks the lock, builds
// the live site (served on :4184) and a Vol-3-dummy build (served on :4185), then runs this.
//
// Lines from the email with nothing to build (the Safari bar he no longer sees, the Vol 3
// preview, "Happy solstice!") have no test.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const LIVE = 'http://localhost:4184/' // the normal production build
const VOL3 = 'http://localhost:4185/' // the same site built with VITE_DUMMY_VOL3=1

// ---- Thresholds ----
// 1. Footer button on a phone. On the site Eugene saw, the gap under the button (to the credit
//    line, the page's very last line of text) was 32px and the gap over it (to the blurb's last
//    line) 19px. He liked the bottom one: the top should grow to match it. Both gaps are measured
//    text-box to button edge, the same way.
const GAP_MIN = 28 // neither gap shrinks back toward the cramped 19px
const GAP_MATCH = 3 // "match": within 3px of each other
const BUTTON_MIN_HEIGHT = 44
const BUTTON_MAX_HEIGHT = 50
// 2. Cards to sticker: ~140px today ("a bit more space than we need"). A clear cut, but the
//    footer still has to read as its own section.
const STICKER_GAP_MAX = 100
const STICKER_GAP_MIN = 48
// 3. The phone's top "Buy the books": white fill, purple outline, purple label.
const FILL_MIN_LUMINANCE = 0.9
const OUTLINE_MIN_WIDTH = 1.5
const LABEL_MIN_CONTRAST = 4.5
const SOLID_PURPLE = 'rgb(106, 38, 207)' // #6a26cf, the pill as it is today

const PHONES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
]
// Sideways phones. 812x375 is Eugene's (his screenshot is 2436px wide at 3x); 812x330 is the
// same phone with Safari's bars taking their share of the height.
const SIDEWAYS = [
  { width: 812, height: 375 },
  { width: 812, height: 330 },
  { width: 852, height: 393 },
  { width: 932, height: 430 },
  { width: 667, height: 375 },
]

let browser
before(async () => {
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
})

async function open(url, viewport, { touch = false } = {}) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    isMobile: touch,
    hasTouch: touch,
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  await page.goto(url)
  await page.locator('.tile').first().waitFor()
  return { ctx, page }
}

const lum = ([r, g, b]) => {
  const f = (c) => {
    c /= 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const contrast = (a, b) => {
  const x = lum(a)
  const y = lum(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number)
const isPurple = ([r, g, b]) => b > r && r > g && b - g > 100

// ---------- 1. Footer button: as much air above as below ----------
describe('1. phone footer button: top breathing room matches the room under it', () => {
  for (const size of PHONES) {
    test(`${size.width}px: gap above (blurb) and below (credits) are both >= ${GAP_MIN}px and within ${GAP_MATCH}px of each other`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      await page.locator('.footer-buy').scrollIntoViewIfNeeded()
      const m = await page.evaluate(() => {
        const textBox = (el) => {
          const r = document.createRange()
          r.selectNodeContents(el)
          return [...r.getClientRects()].filter((x) => x.width > 0)
        }
        const blurbBottom = Math.max(...textBox(document.querySelector('.footer-blurb')).map((r) => r.bottom))
        const btn = document.querySelector('.footer-buy').getBoundingClientRect()
        const creditTop = Math.min(...[...document.querySelectorAll('.footer-quiet')].flatMap((el) => textBox(el)).map((r) => r.top))
        return { above: btn.top - blurbBottom, below: creditTop - btn.bottom, h: btn.height }
      })
      assert.ok(m.above >= GAP_MIN, `gap above the button is ${m.above.toFixed(1)}px (want >= ${GAP_MIN})`)
      assert.ok(m.below >= GAP_MIN, `gap below the button is ${m.below.toFixed(1)}px (want >= ${GAP_MIN})`)
      assert.ok(Math.abs(m.above - m.below) <= GAP_MATCH, `above ${m.above.toFixed(1)}px vs below ${m.below.toFixed(1)}px do not match`)
      assert.ok(m.h >= BUTTON_MIN_HEIGHT && m.h <= BUTTON_MAX_HEIGHT, `button is ${m.h}px tall`)
      await ctx.close()
    })
  }
})

// ---------- 2. Less space between the cards and the sticker ----------
describe('2. less space between the last cards and the Joy Lab sticker', () => {
  for (const [size, touch] of [...PHONES.map((s) => [s, true]), [{ width: 812, height: 375 }, true], [{ width: 932, height: 430 }, true]]) {
    test(`${size.width}x${size.height}: last card to sticker is ${STICKER_GAP_MIN}-${STICKER_GAP_MAX}px`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch })
      const gap = await page.evaluate(() => {
        const last = Math.max(...[...document.querySelectorAll('.grid .tile')].map((t) => t.getBoundingClientRect().bottom))
        return document.querySelector('.footer-sticker img').getBoundingClientRect().top - last
      })
      assert.ok(gap <= STICKER_GAP_MAX, `gap is ${gap.toFixed(1)}px (want <= ${STICKER_GAP_MAX})`)
      assert.ok(gap >= STICKER_GAP_MIN, `gap is ${gap.toFixed(1)}px (want >= ${STICKER_GAP_MIN}, footer still its own section)`)
      await ctx.close()
    })
  }
})

// ---------- 3. Top "Buy the books" on a phone is toned down ----------
describe('3. phone top "Buy the books" is a white pill with a purple outline and purple label', () => {
  const hero = '.hero-actions a.btn-glass:not(.btn-glass-solid)'
  for (const [size, label] of [...PHONES.map((s) => [s, `${s.width}px`]), [{ width: 812, height: 375 }, 'sideways 812x375']]) {
    test(`${label}: inverted colours`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      const s = await page.locator(hero).evaluate((el) => {
        const cs = getComputedStyle(el)
        return { bg: cs.backgroundColor, color: cs.color, bw: parseFloat(cs.borderTopWidth), bstyle: cs.borderTopStyle, bc: cs.borderTopColor, visible: el.offsetParent !== null }
      })
      assert.ok(s.visible, 'Buy the books is hidden')
      assert.ok(lum(rgb(s.bg)) >= FILL_MIN_LUMINANCE, `fill is ${s.bg}, not white`)
      assert.ok(s.bstyle !== 'none' && s.bw >= OUTLINE_MIN_WIDTH, `outline is ${s.bw}px ${s.bstyle}`)
      assert.ok(isPurple(rgb(s.bc)), `outline colour ${s.bc} is not purple`)
      assert.ok(isPurple(rgb(s.color)), `label colour ${s.color} is not purple`)
      assert.ok(contrast(rgb(s.color), rgb(s.bg)) >= LABEL_MIN_CONTRAST, `label contrast ${contrast(rgb(s.color), rgb(s.bg)).toFixed(2)}:1`)
      await ctx.close()
    })
  }
  test('desktop 1440px: the top Buy pill is unchanged (solid purple, white label)', async () => {
    const { ctx, page } = await open(LIVE, { width: 1440, height: 1000 })
    const s = await page.locator(hero).evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color }))
    assert.equal(s.bg, SOLID_PURPLE)
    assert.equal(s.color, 'rgb(255, 255, 255)')
    await ctx.close()
  })
  test('390px: the footer Buy pill is unchanged (solid purple, the one Eugene approved)', async () => {
    const { ctx, page } = await open(LIVE, { width: 390, height: 844 }, { touch: true })
    const bg = await page.locator('.footer-buy').evaluate((el) => getComputedStyle(el).backgroundColor)
    assert.equal(bg, SOLID_PURPLE)
    await ctx.close()
  })
})

// ---------- 4. Sideways phone stays on the phone layout ----------
describe('4. a phone turned sideways gets the phone layout, not a squeezed desktop', () => {
  for (const size of SIDEWAYS) {
    test(`${size.width}x${size.height}: card grid is not one column, no Suggest, no PDF`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      const r = await page.evaluate(() => {
        const shown = (s) => [...document.querySelectorAll(s)].some((el) => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden')
        return {
          cols: getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length,
          suggest: shown('.cards-head .btn-pink') || shown('.footer-ask'),
          pdf: shown('.hero-actions .btn-glass-solid') || shown('.footer-links .btn-glass-solid'),
        }
      })
      assert.ok(r.cols >= 2, `grid is ${r.cols} column(s) across`)
      assert.equal(r.suggest, false, '"Suggest a Joy Card" shows')
      assert.equal(r.pdf, false, 'the PDF download shows')
      await ctx.close()
    })
  }
})

// ---------- 5. Colours cascade down to the right ----------
async function layout(page) {
  const tiles = await page.locator('.grid .tile').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { vol: Number(el.dataset.vol), x: Math.round(r.left), y: Math.round(r.top + scrollY) }
    }),
  )
  const ys = [...new Set(tiles.map((t) => t.y))].sort((a, b) => a - b)
  const xs = [...new Set(tiles.map((t) => t.x))].sort((a, b) => a - b)
  return ys.map((y) => xs.map((x) => tiles.find((t) => t.y === y && t.x === x)?.vol))
}
// Down-right cascade: the tile below-right of any tile is the same colour. Three across (one
// column per colour) the shift wraps, so the last column continues in the first; two across it
// cannot wrap (three colours, two columns), so only the true diagonal is checked.
function assertCascadesRight(grid, label) {
  const n = grid[0].length
  const wrap = n === 3
  let checked = 0
  for (let r = 0; r + 1 < grid.length; r++)
    for (let c = 0; c < n; c++) {
      if (!wrap && c + 1 >= n) continue
      const a = grid[r][c]
      const b = grid[r + 1][(c + 1) % n]
      if (a === undefined || b === undefined) continue
      assert.equal(b, a, `${label}: row ${r} col ${c} is vol ${a} but row ${r + 1} col ${(c + 1) % n} is vol ${b} (should cascade down-right)`)
      checked++
    }
  assert.ok(checked > 20, `${label}: only ${checked} pairs checked`)
}

describe('5. three-colour grid cascades down to the right', () => {
  for (const [size, touch, want] of [
    [{ width: 1440, height: 1000 }, false, 3],
    [{ width: 1280, height: 1000 }, false, 3],
    [{ width: 844, height: 390 }, true, 3],
    [{ width: 932, height: 430 }, true, 3],
    [{ width: 1024, height: 900 }, false, 2],
    [{ width: 390, height: 844 }, true, 2],
  ]) {
    test(`${size.width}x${size.height} (${want} across): every row shifts one to the right`, async () => {
      const { ctx, page } = await open(VOL3, size, { touch })
      const grid = await layout(page)
      assert.equal(grid[0].length, want, `grid is ${grid[0].length} across`)
      assert.equal(new Set(grid.flat()).size, 3, 'not all three volumes are in the grid')
      assertCascadesRight(grid, `${size.width}x${size.height}`)
      await ctx.close()
    })
  }
})
