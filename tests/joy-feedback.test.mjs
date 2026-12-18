// Verifiable tests for the Joy Cards art and phone-card round (locked; see LOCK.sha256).
// Run through tests/run-locked.sh, which checks the lock, builds, serves on :4174, and runs these.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright'
import { BASE, openTile, closeCard, measureOpenCard, inkExtent } from './measure.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const baseline = JSON.parse(readFileSync(join(here, 'baseline-ink.json'), 'utf8'))

// Even margin, in px, each side of a drawing in the full-card view: the panel's own padding.
const MARGIN = 26
// Each width's largest drawing must be at least this share of its baseline (before) size.
const LARGEST_FLOOR = 1.0
// Card headings on a phone: 16px is the standard card-title size (Material 3 Title Medium is
// 16/24; the readable minimum is 14px).
const TITLE_MIN_PX = 16
// At most this share of phone titles may run past two lines.
const TITLE_OVER_TWO_MAX = 0.05
// On a phone a tile must still read as a card: landscape, at least this wide for its height.
const TILE_ASPECT_MIN = 1.2
// Drawings sit smaller in a phone tile (Ellie's call): the median drawing fills between these
// shares of the tile's art box, so it has air round it.
// Ellie asked for drawings 75% smaller on a phone tile. Measured at 5-10% of the tile at 360-390px.
// Drawings on a phone tile are 75% of their unscaled size (measured unscaled at 0.28-0.35).
const TILE_FILL_MIN = 0.18
const TILE_FILL_MAX = 0.3

const PHONE = [
  { width: 360, height: 740 },
  { width: 375, height: 667 },
  { width: 390, height: 844 },
]

let browser
before(async () => {
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
})

async function phone(size) {
  const ctx = await browser.newContext({
    viewport: size,
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const page = await ctx.newPage()
  await page.goto(BASE)
  return { ctx, page }
}

async function desktop(width) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(BASE)
  return { ctx, page }
}

const visible = (loc) => loc.first().isVisible()

// ---------- A. Art: even margins, one common scale, as big as before ----------
describe('A. full-card art', () => {
  test('every drawing uses the same canvas, so every drawing is drawn at the same scale', () => {
    const dir = join(root, 'public', 'illustrations')
    const files = ['vol1', 'vol2'].flatMap((v) => readdirSync(join(dir, v)).filter((f) => f.endsWith('.svg')).map((f) => join(dir, v, f)))
    assert.equal(files.length, 72)
    const sizes = new Set(
      files.map((f) => {
        const head = readFileSync(f, 'utf8').slice(0, 400)
        const m = head.match(/viewBox="([^"]+)"/)
        assert.ok(m, `no viewBox in ${f}`)
        return m[1].split(/\s+/).slice(2).join(' ')
      }),
    )
    assert.equal(sizes.size, 1, `drawings have ${sizes.size} different canvas sizes`)
  })

  for (const width of [1024, 1280, 1440]) {
    test(`every card has even margins of at least ${MARGIN}px at ${width}px wide`, { timeout: 900000 }, async () => {
      const { ctx, page } = await desktop(width)
      const n = await page.locator('.grid .tile').count()
      assert.equal(n, 72, 'expected all 72 cards in the grid')
      const failures = []
      for (let i = 0; i < n; i++) {
        await openTile(page, i)
        const m = await measureOpenCard(page)
        assert.ok(m.ink > 0, `no drawing found for "${m.title}" (did the art load?)`)
        const problems = []
        if (m.left < MARGIN) problems.push(`left ${m.left}px`)
        if (m.right < MARGIN) problems.push(`right ${m.right}px`)
        if (Math.abs(m.left - m.right) > 2) problems.push(`uneven: left ${m.left}px, right ${m.right}px`)
        if (problems.length) failures.push(`${m.title}: ${problems.join(', ')}`)
        await closeCard(page)
      }
      await ctx.close()
      assert.deepEqual(failures, [], `${failures.length} card(s) with uneven or short margins`)
    })

    test(`the largest drawing is at least as big as before at ${width}px wide`, { timeout: 900000 }, async () => {
      const { ctx, page } = await desktop(width)
      const n = await page.locator('.grid .tile').count()
      let largest = 0
      let title = ''
      for (let i = 0; i < n; i++) {
        await openTile(page, i)
        const m = await measureOpenCard(page)
        if (m.width > largest) ((largest = m.width), (title = m.title))
        await closeCard(page)
      }
      await ctx.close()
      const before = Math.max(...Object.values(baseline[width]).map((b) => b.width))
      assert.ok(
        largest >= LARGEST_FLOOR * before,
        `largest drawing is ${largest}px ("${title}"), was ${before}px before`,
      )
    })
  }
})

// ---------- B. Phone grid and card headings ----------
describe('B. phone grid and card headings', () => {
  for (const size of PHONE) {
    test(`two columns of all 72 cards at ${size.width}px, between Shuffle and the footer`, async () => {
      const { ctx, page } = await phone(size)
      assert.ok(await visible(page.locator('.grid')), 'the grid is not shown on a phone')
      const tiles = page.locator('.grid .tile')
      assert.equal(await tiles.count(), 72)
      const t0 = await tiles.nth(0).boundingBox()
      const t1 = await tiles.nth(1).boundingBox()
      assert.ok(Math.abs(t0.y - t1.y) <= 1, 'first two tiles are not on one row')
      assert.ok(t1.x > t0.x + t0.width - 1, 'second tile is not beside the first')
      assert.ok(Math.abs(t0.width - t1.width) <= 1, 'the two columns are not equal width')
      const shuffle = await page.locator('.shuffle').boundingBox()
      const g = await page.locator('.grid').boundingBox()
      const footer = await page.locator('footer.footer').boundingBox()
      assert.ok(shuffle.y + shuffle.height <= g.y + 1, 'grid starts above the Shuffle button')
      assert.ok(g.y + g.height <= footer.y + 1, 'grid runs into the footer')
      await ctx.close()
    })

    test(`the author line is gone from phone cards at ${size.width}px`, async () => {
      const { ctx, page } = await phone(size)
      const shown = await page.locator('.grid .tile-by').evaluateAll((els) => els.filter((e) => e.offsetParent !== null).length)
      assert.equal(shown, 0, 'author names still show on phone cards')
      await ctx.close()
    })

    test(`card titles are ${TITLE_MIN_PX}px or larger at ${size.width}px`, async () => {
      const { ctx, page } = await phone(size)
      const sizes = await page.$$eval('.grid .tile-title', (els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)))
      const smallest = Math.min(...sizes)
      assert.ok(smallest >= TITLE_MIN_PX, `title font is ${smallest}px, need at least ${TITLE_MIN_PX}px`)
      await ctx.close()
    })

    test(`at most ${TITLE_OVER_TWO_MAX * 100}% of titles run past two lines at ${size.width}px`, async () => {
      const { ctx, page } = await phone(size)
      // Test-only: lift the line clamp so the real line count is measured, not hidden.
      await page.addStyleTag({
        content: '.grid .tile-title{-webkit-line-clamp:unset!important;display:block!important;-webkit-box-orient:initial!important;overflow:visible!important}',
      })
      const lines = await page.$$eval('.grid .tile-title', (els) =>
        els.map((el) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
        }),
      )
      const over = lines.filter((n) => n > 2).length
      const share = over / lines.length
      assert.ok(
        share <= TITLE_OVER_TWO_MAX,
        `${over} of ${lines.length} titles (${(share * 100).toFixed(1)}%) run past two lines, limit ${TITLE_OVER_TWO_MAX * 100}%`,
      )
      await ctx.close()
    })

    test(`phone tiles alternate pink and purple both across and down at ${size.width}px`, async () => {
      const { ctx, page } = await phone(size)
      const boxes = await page.$$eval('.grid .tile', (els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return { vol: el.getAttribute('data-vol'), x: r.left, y: r.top }
        }),
      )
      const cols = [...new Set(boxes.map((b) => Math.round(b.x)))].sort((a, b) => a - b)
      assert.equal(cols.length, 2, 'expected two columns')
      const at = new Map(boxes.map((b) => [`${Math.round(b.y)}:${Math.round(b.x)}`, b.vol]))
      const rows = [...new Set(boxes.map((b) => Math.round(b.y)))].sort((a, b) => a - b)
      const bad = []
      for (const y of rows) {
        const a = at.get(`${y}:${cols[0]}`)
        const b = at.get(`${y}:${cols[1]}`)
        if (a && b && a === b) bad.push(`row at y=${y} has both ${a === '1' ? 'pink' : 'purple'}`)
      }
      for (let i = 0; i + 1 < rows.length; i++) {
        for (const x of cols) {
          const a = at.get(`${rows[i]}:${x}`)
          const b = at.get(`${rows[i + 1]}:${x}`)
          if (a && b && a === b) bad.push(`column at x=${x} has ${a === '1' ? 'pink' : 'purple'} twice in a row`)
        }
      }
      assert.deepEqual(bad.slice(0, 5), [], `${bad.length} neighbouring tiles share a colour`)
      await ctx.close()
    })

    test(`phone tiles are landscape cards with modest drawings at ${size.width}px`, { timeout: 300000 }, async () => {
      const { ctx, page } = await phone(size)
      const tiles = page.locator('.grid .tile')
      const t0 = await tiles.nth(0).boundingBox()
      assert.ok(t0.width / t0.height >= TILE_ASPECT_MIN, `tiles are ${t0.width.toFixed(0)}x${t0.height.toFixed(0)}, which is too tall to read as a card`)
      const ratios = []
      for (let i = 0; i < 72; i++) {
        const tile = tiles.nth(i)
        await tile.scrollIntoViewIfNeeded()
        // The drawing is a lazy mask: wait for it to paint before measuring.
        await page.waitForTimeout(60)
        const art = tile.locator('.tile-art')
        const png = await art.screenshot()
        const box = await art.boundingBox()
        const ink = inkExtent(png)
        if (ink.ink > 0) ratios.push(ink.width / box.width)
      }
      ratios.sort((a, b) => a - b)
      const median = ratios[Math.floor(ratios.length / 2)] ?? 0
      assert.ok(
        median >= TILE_FILL_MIN && median <= TILE_FILL_MAX,
        `median drawing fills ${(median * 100).toFixed(0)}% of its tile, need ${TILE_FILL_MIN * 100}-${TILE_FILL_MAX * 100}%`,
      )
      await ctx.close()
    })
  }
})

// ---------- C. Tapping a card on a phone opens the bottom sheet with two tabs ----------
test('C. the phone sheet opens from the hero card with Instructions and Benefits & tips tabs', async () => {
  const { ctx, page } = await phone({ width: 390, height: 844 })
  await page.locator('.hero-card.is-front').click()
  const sheet = page.locator('.detail')
  await sheet.waitFor({ state: 'visible' })
  const tabs = page.locator('.detail-strip > .detail-inner [role=tablist] [role=tab]')
  assert.deepEqual(await tabs.allInnerTexts(), ['Instructions', 'Benefits & tips'])
  await tabs.nth(1).click()
  const panel = page.locator('.detail-strip > .detail-inner .tab-panel:not([data-hidden])')
  assert.match(await panel.innerText(), /Benefits/)
  const box = await sheet.boundingBox()
  assert.ok(box.y + box.height >= 844 - 2, 'the sheet does not sit on the bottom edge')
  await ctx.close()
})

// ---------- D. Phone controls ----------
describe('D. phone controls', () => {
  test('the PDF download is hidden on phones, in the hero and the footer', async () => {
    const { ctx, page } = await phone({ width: 390, height: 844 })
    const pdf = page.locator('a, button').filter({ hasText: 'Download the PDF' })
    const shown = []
    for (let i = 0; i < (await pdf.count()); i++) if (await pdf.nth(i).isVisible()) shown.push(i)
    assert.deepEqual(shown, [], 'the PDF button is showing on a phone')
    await ctx.close()
  })

  test('"Buy the books" shows on phones', async () => {
    const { ctx, page } = await phone({ width: 390, height: 844 })
    assert.ok(await visible(page.locator('a').filter({ hasText: 'Buy the books' })), '"Buy the books" is not shown on a phone')
    await ctx.close()
  })

  test('the "Edited by Eugene Korsunskiy" byline shows on phones', async () => {
    const { ctx, page } = await phone({ width: 390, height: 844 })
    assert.ok(await visible(page.locator('.hero-editor')), 'the byline is not shown on a phone')
    await ctx.close()
  })

  test('search shows on phones', async () => {
    const { ctx, page } = await phone({ width: 390, height: 844 })
    assert.ok(await visible(page.locator('.search input')), 'search is not shown on a phone')
    await ctx.close()
  })

  test('"Suggest a Joy Card" stays off phones', async () => {
    const { ctx, page } = await phone({ width: 390, height: 844 })
    const suggest = page.locator('.btn-pink').filter({ hasText: 'Suggest a Joy Card' })
    const shown = []
    for (let i = 0; i < (await suggest.count()); i++) if (await suggest.nth(i).isVisible()) shown.push(i)
    assert.deepEqual(shown, [], 'Suggest is showing on a phone')
    await ctx.close()
  })
})

// ---------- E. The phone landing is still one screen ----------
test('E. Shuffle is in view on the first phone screen, without scrolling', async () => {
  const { ctx, page } = await phone({ width: 375, height: 667 })
  const box = await page.locator('.shuffle').boundingBox()
  assert.ok(box.y + box.height <= 667, `Shuffle ends at ${Math.round(box.y + box.height)}px, below the 667px screen`)
  await ctx.close()
})

// ---------- F. Desktop regressions ----------
describe('F. desktop unchanged', () => {
  for (const [width, cols] of [
    [1440, 3],
    [1024, 2],
    [700, 1],
  ]) {
    test(`the grid is ${cols} across at ${width}px`, async () => {
      const { ctx, page } = await desktop(width)
      const count = await page.locator('.grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
      assert.equal(count, cols)
      await ctx.close()
    })
  }

  test('desktop hero still shows the PDF, Buy and the byline', async () => {
    const { ctx, page } = await desktop(1280)
    assert.ok(await visible(page.locator('.hero-actions a, .hero-actions button').filter({ hasText: 'Download the PDF' })))
    assert.ok(await visible(page.locator('.hero-actions a').filter({ hasText: 'Buy the books' })))
    assert.ok(await visible(page.locator('.hero-editor')))
    await ctx.close()
  })
})
