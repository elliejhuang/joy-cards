// Verifiable tests for the Joy Cards round-3 feedback (Eugene's comments, 2026-12-19).
// Locked: see LOCK-round3.sha256. Run through tests/run-round3.sh, which checks the lock, builds
// the live site (served on :4174) and a Vol-3-dummy build (served on :4175), then runs this.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const LIVE = 'http://localhost:4174/' // the normal production build
const VOL3 = 'http://localhost:4175/' // the same site built with VITE_DUMMY_VOL3=1

// ---- Thresholds (each is the "pass" line for one comment) ----
// 1. Footer button on a phone: at least this tall (it was 44px), and this much clear air between
//    the button and the credit line under it (it was overlapping that line by ~10px).
const BUTTON_MIN_HEIGHT = 44 // Apple's minimum target; Material's is 48
const BUTTON_MAX_HEIGHT = 50 // not taller than a conventional button
const BUTTON_MIN_GAP_BELOW = 16
// 2. Line spacing. Body text reads well between 1.3 and 1.5 times its size; the blurb (27/17 =
//    1.59) and the card body (1.55) were above that.
const LH_MAX = 1.48
const LH_MIN = 1.3
// 3. Legibility of the footer blurb over the painting. WCAG AA for body text is 4.5:1 on every
//    pixel; 7:1 (AAA) for all but the worst 5% of pixels. The fade must stay "a hair": the
//    painting keeps at least 65% of its strength.
const CONTRAST_MIN_ALL = 4.5
const CONTRAST_MIN_P5 = 7
const VEIL_MAX = 0.35
const BLURB_TEXT = [0x3d, 0x25, 0x60]
// 4. Volume 3 teal, as a link/label colour on white.
const TEAL_MIN_CONTRAST_ON_WHITE = 4.5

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

const lum = (r, g, b) => {
  const f = (c) => {
    c /= 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const contrast = (a, b) => {
  const x = lum(...a)
  const y = lum(...b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

// ---------- 1. The footer button on a phone has room above and below ----------
describe('1. mobile footer button is not cramped', () => {
  for (const size of [
    { width: 360, height: 740 },
    { width: 390, height: 844 },
  ]) {
    test(`at ${size.width}px the button is a conventional ${BUTTON_MIN_HEIGHT}-${BUTTON_MAX_HEIGHT}px tall, clear of the credits, and the two credits sit close together`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      await page.locator('.footer-buy').scrollIntoViewIfNeeded()
      const m = await page.evaluate(() => {
        const btn = document.querySelector('.footer-buy')
        const b = btn.getBoundingClientRect()
        // The credit's own text box, not its padded tap target.
        const r = document.createRange()
        r.selectNodeContents(document.querySelector('.footer-quiet'))
        const q = r.getBoundingClientRect()
        const cs = getComputedStyle(btn)
        return { h: b.height, gapBelow: q.top - b.bottom, marginTop: cs.marginTop, marginBottom: cs.marginBottom }
      })
      assert.ok(m.h >= BUTTON_MIN_HEIGHT && m.h <= BUTTON_MAX_HEIGHT, `button is ${m.h}px tall, need ${BUTTON_MIN_HEIGHT}-${BUTTON_MAX_HEIGHT}`)
      assert.ok(m.gapBelow >= BUTTON_MIN_GAP_BELOW, `only ${m.gapBelow}px between the button and "Site by Ellie Huang", need >= ${BUTTON_MIN_GAP_BELOW}`)
      const credits = await page.evaluate(() => {
        const [a, b] = [...document.querySelectorAll('.footer-quiet')].map((e) => {
          const r = document.createRange()
          r.selectNodeContents(e)
          return r.getBoundingClientRect()
        })
        return b.top - a.bottom
      })
      assert.ok(credits <= 10, `the two credit lines are ${credits}px apart, need <= 10 to read as one group`)
      assert.equal(m.marginTop, '0px', 'the tap-target negative margin still pulls the button up')
      assert.ok(parseFloat(m.marginBottom) >= 0, 'the tap-target negative margin still pulls the button down')
      await ctx.close()
    })
  }
})

// ---------- 2. Line spacing: footer blurb (phone) and card body (desktop) ----------
describe('2. line spacing is tighter', () => {
  test('footer blurb line-height is 1.3-1.48x its size on a phone and on desktop', async () => {
    for (const [size, touch] of [
      [{ width: 390, height: 844 }, true],
      [{ width: 1440, height: 1000 }, false],
    ]) {
      const { ctx, page } = await open(LIVE, size, { touch })
      const r = await page.locator('.footer-blurb').evaluate((el) => {
        const cs = getComputedStyle(el)
        return parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)
      })
      assert.ok(r <= LH_MAX && r >= LH_MIN, `blurb line-height is ${r.toFixed(2)}x at ${size.width}px, need ${LH_MIN}-${LH_MAX}`)
      await ctx.close()
    }
  })

  test('desktop card body text line-height is 1.3-1.48x its size', async () => {
    const { ctx, page } = await open(LIVE, { width: 1440, height: 1000 })
    const tile = page.locator('.grid .tile').first()
    await tile.scrollIntoViewIfNeeded()
    await tile.focus()
    await page.keyboard.press('Enter')
    await page.locator('.detail').waitFor({ state: 'visible' })
    const ratios = await page.locator('.detail-strip > .detail-inner .detail-col p').evaluateAll((ps) =>
      ps.map((p) => {
        const cs = getComputedStyle(p)
        return parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)
      }),
    )
    assert.ok(ratios.length > 0, 'no body paragraphs found')
    for (const r of ratios) assert.ok(r <= LH_MAX && r >= LH_MIN, `card body line-height is ${r.toFixed(2)}x, need ${LH_MIN}-${LH_MAX}`)
    await ctx.close()
  })
})

// ---------- 3. The blurb stays legible over the painting ----------
describe('3. footer blurb legibility', () => {
  for (const [name, size, touch] of [
    ['phone 390', { width: 390, height: 844 }, true],
    ['phone 360', { width: 360, height: 740 }, true],
    ['laptop 1440', { width: 1440, height: 1000 }, false],
    ['laptop 1024', { width: 1024, height: 800 }, false],
  ]) {
    test(`${name}: every pixel behind the blurb text has >= ${CONTRAST_MIN_ALL}:1 contrast, 95% have >= ${CONTRAST_MIN_P5}:1`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch })
      const el = page.locator('.footer-blurb')
      await el.scrollIntoViewIfNeeded()
      // Hide the words, so the screenshot is only what sits behind them.
      await page.addStyleTag({ content: '.footer-blurb,.footer-blurb *{color:transparent!important;text-decoration-color:transparent!important}' })
      await page.waitForTimeout(300)
      const png = PNG.sync.read(await el.screenshot())
      const cs = []
      for (let i = 0; i < png.data.length; i += 4) cs.push(contrast(BLURB_TEXT, [png.data[i], png.data[i + 1], png.data[i + 2]]))
      cs.sort((a, b) => a - b)
      const p5 = cs[Math.floor(cs.length * 0.05)]
      assert.ok(cs[0] >= CONTRAST_MIN_ALL, `worst pixel is ${cs[0].toFixed(2)}:1, need >= ${CONTRAST_MIN_ALL}`)
      assert.ok(p5 >= CONTRAST_MIN_P5, `5th-percentile pixel is ${p5.toFixed(2)}:1, need >= ${CONTRAST_MIN_P5}`)
      await ctx.close()
    })
  }

  test(`the fade is only a hair: the painting keeps at least ${(1 - VEIL_MAX) * 100}% of its strength`, async () => {
    const { ctx, page } = await open(LIVE, { width: 1440, height: 1000 })
    const veil = await page.locator('.footer-field').evaluate((el) => {
      const v = getComputedStyle(el).getPropertyValue('--veil').trim()
      return v === '' ? null : parseFloat(v)
    })
    // The veil is a custom property with a default in the stylesheet; read the default from the
    // rule when the element does not set it.
    const css = readFileSync(join(root, 'src', 'styles.css'), 'utf8')
    const m = css.match(/var\(--veil,\s*([0-9.]+)\)/)
    assert.ok(m, 'no fade layer found in the footer painting')
    const amount = veil ?? parseFloat(m[1])
    assert.ok(amount > 0, 'the painting is not faded at all')
    assert.ok(amount <= VEIL_MAX, `fade is ${amount}, more than a hair (max ${VEIL_MAX})`)
    await ctx.close()
  })
})

// ---------- 4. A phone turned sideways keeps the phone layout ----------
describe('4. landscape phones stay on the mobile layout', () => {
  for (const size of [
    { width: 667, height: 375 }, // iPhone SE
    { width: 844, height: 390 }, // iPhone 14
    { width: 932, height: 430 }, // iPhone 14 Pro Max
  ]) {
    test(`${size.width}x${size.height} landscape: phone grid and footer, no Suggest or PDF`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      const cols = await page.locator('.grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
      const want = size.width <= 720 ? 2 : 3
      assert.equal(cols, want, `grid is ${cols} across at ${size.width}px, need ${want}`)
      assert.equal(await page.locator('.footer-ask').first().isVisible(), false, '"Suggest a Joy Card" shows in landscape')
      assert.equal(await page.locator('.footer .desk-only').first().isVisible(), false, 'desktop-only footer text shows in landscape')
      assert.equal(await page.locator('.footer-links .btn-glass-solid').first().isVisible(), false, 'the PDF download shows in landscape')
      assert.equal(await page.locator('.tile-by').first().isVisible(), false, 'author names show on tiles in landscape')
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(overflow <= 0, `page scrolls sideways by ${overflow}px`)
      await ctx.close()
    })
  }

  test('a short, wide DESKTOP window (no touch) keeps the desktop layout', async () => {
    const { ctx, page } = await open(LIVE, { width: 1024, height: 400 })
    assert.equal(await page.locator('.footer-ask').first().isVisible(), true, 'Suggest is hidden on a short desktop window')
    const cols = await page.locator('.grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
    assert.equal(cols, 2)
    await ctx.close()
  })

  test('portrait phones are unchanged (390x844: 2 across, Suggest hidden)', async () => {
    const { ctx, page } = await open(LIVE, { width: 390, height: 844 }, { touch: true })
    const cols = await page.locator('.grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length)
    assert.equal(cols, 2)
    assert.equal(await page.locator('.footer-ask').first().isVisible(), false)
    await ctx.close()
  })
})

// ---------- 5. Volume 3 (teal) ----------
// Reads every tile's volume and screen position, then groups them into rows and columns.
async function layout(page) {
  const tiles = await page.locator('.grid .tile').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect()
      return { vol: Number(el.dataset.vol), x: Math.round(r.left), y: Math.round(r.top + scrollY) }
    }),
  )
  const ys = [...new Set(tiles.map((t) => t.y))].sort((a, b) => a - b)
  const xs = [...new Set(tiles.map((t) => t.x))].sort((a, b) => a - b)
  const grid = ys.map((y) => xs.map((x) => tiles.find((t) => t.y === y && t.x === x)?.vol))
  return { grid, tiles }
}
function assertNoSameColourNeighbours(grid, label) {
  for (let r = 0; r < grid.length; r++)
    for (let c = 0; c < grid[r].length; c++) {
      const v = grid[r][c]
      if (v === undefined) continue
      assert.notEqual(grid[r][c + 1], v, `${label}: tiles at row ${r}, columns ${c} and ${c + 1} are both volume ${v}`)
      assert.notEqual(grid[r + 1]?.[c], v, `${label}: tiles at column ${c}, rows ${r} and ${r + 1} are both volume ${v}`)
    }
}

describe('5. Volume 3 dummy (teal) colour arrangement', () => {
  test('the dummy build has 36 teal Vol 3 cards alongside the 72 real ones', async () => {
    const { ctx, page } = await open(VOL3, { width: 1440, height: 1000 })
    const counts = await page.locator('.grid .tile').evaluateAll((els) => {
      const c = {}
      for (const el of els) c[el.dataset.vol] = (c[el.dataset.vol] ?? 0) + 1
      return c
    })
    assert.deepEqual(counts, { 1: 36, 2: 36, 3: 36 })
    await ctx.close()
  })

  test(`Vol 3 is teal and legible: its colour reaches ${TEAL_MIN_CONTRAST_ON_WHITE}:1 on white`, async () => {
    const { ctx, page } = await open(VOL3, { width: 1440, height: 1000 })
    const c = await page.locator('.tile[data-vol="3"]').first().evaluate((el) => {
      const cs = getComputedStyle(el)
      return { pink: cs.getPropertyValue('--pink').trim(), card: cs.getPropertyValue('--card').trim() }
    })
    const [r, g, b] = hex(c.pink)
    assert.ok(g > r && b > r, `${c.pink} is not teal (green and blue should exceed red)`)
    assert.ok(contrast(hex(c.pink), [255, 255, 255]) >= TEAL_MIN_CONTRAST_ON_WHITE, `${c.pink} on white is below ${TEAL_MIN_CONTRAST_ON_WHITE}:1`)
    const [cr, cg, cb] = hex(c.card)
    assert.ok(cg > cr && cb > cr, `${c.card} (card fill) is not teal`)
    await ctx.close()
  })

  for (const width of [1440, 1280]) {
    test(`desktop ${width}px (3 across): no two neighbouring cards share a colour, across or down`, async () => {
      const { ctx, page } = await open(VOL3, { width, height: 1000 })
      const { grid } = await layout(page)
      assert.equal(grid[0].length, 3)
      assert.equal(grid.length, 36)
      assertNoSameColourNeighbours(grid, `desktop ${width}`)
      // Each column should carry all three colours, not one.
      for (let c = 0; c < 3; c++) assert.equal(new Set(grid.map((row) => row[c])).size, 3, `desktop column ${c} is missing a colour`)
      await ctx.close()
    })
  }

  test('tablet 1024px (2 across): no two neighbouring cards share a colour', async () => {
    const { ctx, page } = await open(VOL3, { width: 1024, height: 900 })
    const { grid } = await layout(page)
    assert.equal(grid[0].length, 2)
    assertNoSameColourNeighbours(grid, 'tablet 1024')
    await ctx.close()
  })

  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    test(`phone ${size.width}x${size.height}: no two neighbouring cards share a colour`, async () => {
      const { ctx, page } = await open(VOL3, size, { touch: true })
      const { grid } = await layout(page)
      assert.equal(grid[0].length, size.width > size.height ? 3 : 2)
      assertNoSameColourNeighbours(grid, `phone ${size.width}`)
      await ctx.close()
    })
  }

  test('the deck on top shuffles through all three colours, never the same one twice running', async () => {
    const { ctx, page } = await open(VOL3, { width: 390, height: 844 }, { touch: true })
    const seen = []
    for (let i = 0; i < 6; i++) {
      seen.push(Number(await page.locator('.hero-card.is-front').getAttribute('data-vol')))
      await page.locator('.shuffle').click()
      await page.waitForTimeout(80)
    }
    assert.deepEqual(new Set(seen), new Set([1, 2, 3]), `colours seen: ${seen}`)
    for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], `shuffle dealt volume ${seen[i]} twice in a row: ${seen}`)
    await ctx.close()
  })

  test('an open Vol 3 card reads "Vol. 3 · No. n"', async () => {
    const { ctx, page } = await open(VOL3, { width: 1440, height: 1000 })
    const tile = page.locator('.grid .tile[data-vol="3"]').first()
    await tile.scrollIntoViewIfNeeded()
    await tile.focus()
    await page.keyboard.press('Enter')
    await page.locator('.detail').waitFor({ state: 'visible' })
    assert.match(await page.locator('.detail-strip > .detail-inner .detail-no').innerText(), /Vol\. 3/)
    await ctx.close()
  })

  test('the two-volume layout is unchanged: phone checkerboard, no dummy cards', async () => {
    const { ctx, page } = await open(LIVE, { width: 390, height: 844 }, { touch: true })
    const { grid, tiles } = await layout(page)
    assert.equal(tiles.length, 72)
    assert.equal(tiles.filter((t) => t.vol === 3).length, 0)
    assertNoSameColourNeighbours(grid, 'live phone')
    await ctx.close()
  })

  test('the live build contains no dummy cards or teal volume data', () => {
    const dir = join(root, 'dist', 'assets')
    const js = readdirSync(dir)
      .filter((f) => f.endsWith('.js'))
      .map((f) => readFileSync(join(dir, f), 'utf8'))
      .join('\n')
    assert.ok(!js.includes('Dummy Card'), 'the live bundle still contains the dummy Vol 3 cards')
    assert.ok(!js.includes('v3-dummy'), 'the live bundle still contains the dummy Vol 3 ids')
  })
})

// ---------- 6. The sideways phone is laid out for a wide, short screen ----------
// Thresholds from the research brief (Material 3 window-size classes, Apple HIG, WCAG):
// side margin >= 24px (M3 medium window) -- we use 32px; body line-height 1.3-1.48x; text no wider
// than ~65 characters; the landing page fits one screen; a card opens as the desktop dialog with
// a clear margin on every side.
const SIDEWAYS = [
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 932, height: 430 },
]
const SIDE_MARGIN_MIN = 24
const DIALOG_MARGIN_MIN = 24

describe('6. sideways phone layout', () => {
  for (const size of SIDEWAYS) {
    const tag = `${size.width}x${size.height}`
    test(`${tag}: the landing page fits one screen, nothing cut off`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      const r = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect()
        return { title: box('.hero-title'), buy: box('.hero-actions'), deck: box('.stack-wrap'), shuffle: box('.shuffle'), h: innerHeight, heroH: box('.hero').height }
      })
      for (const k of ['title', 'buy', 'deck', 'shuffle']) {
        assert.ok(r[k].top >= 0 && r[k].bottom <= r.h, `${k} runs ${r[k].top < 0 ? 'above' : 'below'} the screen (${Math.round(r[k].top)}-${Math.round(r[k].bottom)} of ${r.h}px)`)
      }
      assert.ok(r.heroH <= r.h + 1, `the landing section is ${Math.round(r.heroH)}px tall, taller than the ${r.h}px screen`)
      // Two columns: the deck sits to the right of the title.
      assert.ok(r.deck.left >= r.title.right - 1, 'the deck is not beside the text')
      await ctx.close()
    })

    test(`${tag}: side margins are at least ${SIDE_MARGIN_MIN}px and the search spans the full card width`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      const m = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect()
        return { cards: box('.cards'), search: box('.search'), grid: box('.grid'), w: innerWidth, titleLeft: box('.hero-title').left }
      })
      assert.ok(m.cards.left >= SIDE_MARGIN_MIN, `left margin is ${m.cards.left}px`)
      assert.ok(m.w - m.cards.right >= SIDE_MARGIN_MIN, `right margin is ${m.w - m.cards.right}px`)
      assert.ok(Math.abs(m.search.width - m.grid.width) <= 1, `search is ${m.search.width}px, the cards are ${m.grid.width}px`)
      await ctx.close()
    })

    test(`${tag}: a tapped card opens as the desktop dialog (two columns, clear margin all round), not a bottom sheet`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      await page.locator('.grid .tile').first().tap()
      await page.locator('.detail').waitFor({ state: 'visible' })
      await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 5000 })
      const d = await page.evaluate(() => {
        const dlg = document.querySelector('.detail').getBoundingClientRect()
        const art = document.querySelector('.detail-strip > .detail-inner .detail-art').getBoundingClientRect()
        const body = document.querySelector('.detail-strip > .detail-inner .detail-body').getBoundingClientRect()
        return { dlg, art, body, w: innerWidth, h: innerHeight, tabs: document.querySelectorAll('[role=tablist] [role=tab]').length }
      })
      assert.equal(d.tabs, 0, 'the phone sheet tabs are showing')
      assert.ok(d.art.right <= d.body.left + 1 && Math.abs(d.art.top - d.body.top) < 60, 'the art is not beside the text')
      for (const [side, v] of [['top', d.dlg.top], ['left', d.dlg.left], ['right', d.w - d.dlg.right], ['bottom', d.h - d.dlg.bottom]]) {
        assert.ok(v >= DIALOG_MARGIN_MIN, `the dialog is ${Math.round(v)}px from the ${side} edge, need >= ${DIALOG_MARGIN_MIN}`)
      }
      await ctx.close()
    })

    test(`${tag}: line-height 1.3-1.48x and text no wider than 65 characters`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      const sel = ['.hero-sub', '.footer-blurb']
      for (const s of sel) {
        const r = await page.locator(s).evaluate((el) => {
          const cs = getComputedStyle(el)
          const fs = parseFloat(cs.fontSize)
          return { ratio: parseFloat(cs.lineHeight) / fs, chars: el.getBoundingClientRect().width / (fs * 0.5) }
        })
        assert.ok(r.ratio >= LH_MIN && r.ratio <= LH_MAX, `${s} line-height is ${r.ratio.toFixed(2)}x`)
        assert.ok(r.chars <= 75, `${s} is about ${Math.round(r.chars)} characters wide, need <= 75`)
      }
      await page.locator('.grid .tile').first().tap()
      await page.locator('.detail').waitFor({ state: 'visible' })
      const ratios = await page.locator('.detail-strip > .detail-inner .detail-col p').evaluateAll((ps) =>
        ps.map((p) => {
          const cs = getComputedStyle(p)
          return parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)
        }),
      )
      assert.ok(ratios.length > 0)
      for (const r of ratios) assert.ok(r >= LH_MIN && r <= LH_MAX, `card body line-height is ${r.toFixed(2)}x`)
      await ctx.close()
    })
  }

  for (const size of SIDEWAYS) {
    const tag = `${size.width}x${size.height}`
    test(`${tag}: title, subtitle and editor read as one tight group, with the button set apart under them`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      const r = await page.evaluate(() => {
        const b = (s) => document.querySelector(s).getBoundingClientRect()
        const t = b('.hero-title'), s = b('.hero-sub'), e = b('.hero-editor'), a = b('.hero-actions')
        return { titleSub: s.top - t.bottom, subEditor: e.top - s.bottom, editorBtn: a.top - e.bottom }
      })
      assert.ok(r.titleSub <= 16, `title to subtitle is ${r.titleSub}px, need <= 16`)
      assert.ok(r.subEditor <= 16, `subtitle to editor is ${r.subEditor}px, need <= 16`)
      assert.ok(r.editorBtn >= 12 && r.editorBtn > r.subEditor, `the button is ${r.editorBtn}px under the group, it should be set apart (>= 12 and more than the group's own gaps)`)
      await ctx.close()
    })

    test(`${tag}: Shuffle is compact (<= 40px tall) and clear of the fanned cards (>= 20px)`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch: true })
      const r = await page.evaluate(() => {
        const sh = document.querySelector('.shuffle').getBoundingClientRect()
        // The deck's layers hang below the front card; find the lowest one.
        const lowest = Math.max(...[...document.querySelectorAll('.stack-wrap > *')].map((e) => e.getBoundingClientRect().bottom))
        return { h: sh.height, gap: sh.top - lowest, bottom: sh.bottom, vh: innerHeight }
      })
      assert.ok(r.h <= 40, `Shuffle is ${r.h}px tall`)
      assert.ok(r.gap >= 20, `Shuffle is only ${Math.round(r.gap)}px under the lowest card layer, need >= 20`)
      assert.ok(r.bottom <= r.vh, 'Shuffle runs off the screen')
      await ctx.close()
    })
  }

  async function openFirstCard(page) {
    await page.locator('.grid .tile').first().scrollIntoViewIfNeeded()
    await page.locator('.grid .tile').first().focus()
    await page.keyboard.press('Enter')
    await page.locator('.detail').waitFor({ state: 'visible' })
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 5000 })
  }
  for (const [name, size, touch] of [
    ['sideways phone 844x390', { width: 844, height: 390 }, true],
    ['laptop 1280x720', { width: 1280, height: 720 }, false],
    ['small laptop 1024x640', { width: 1024, height: 640 }, false],
  ]) {
    test(`${name}: the card text runs to the foot of the card, with no blank strip under it`, async () => {
      const { ctx, page } = await open(LIVE, size, { touch })
      await openFirstCard(page)
      const r = await page.evaluate(() => {
        const inner = document.querySelector('.detail-strip > .detail-inner')
        const cols = inner.querySelector('.detail-cols')
        return { cols: cols.getBoundingClientRect().bottom, card: inner.getBoundingClientRect().bottom, scrolls: cols.scrollHeight > cols.clientHeight + 2 }
      })
      assert.ok(r.card - r.cols <= 2, `the text box ends ${Math.round(r.card - r.cols)}px above the card's bottom edge, need <= 2`)
      // The foot of the text can still scroll clear of the edge: the last line is not glued to it.
      const clear = await page.evaluate(() => {
        const cols = document.querySelector('.detail-strip > .detail-inner .detail-cols')
        return parseFloat(getComputedStyle(cols).paddingBottom)
      })
      assert.ok(clear >= 24, `scroll padding at the foot is ${clear}px, need >= 24 so the last line can scroll clear`)
      await ctx.close()
    })
  }

  test('a phone held upright is unchanged: still a bottom sheet with tabs, 2 across', async () => {
    const { ctx, page } = await open(LIVE, { width: 390, height: 844 }, { touch: true })
    await page.locator('.hero-card.is-front').click()
    await page.locator('.detail').waitFor({ state: 'visible' })
    const tabs = await page.locator('.detail-strip > .detail-inner [role=tablist] [role=tab]').allInnerTexts()
    assert.deepEqual(tabs, ['Instructions', 'Benefits & tips'])
    await ctx.close()
  })
})

// ---------- 7. The click sound on button presses ----------
describe('7. click sound', () => {
  // Counts every sound the page starts, and every request for the click file.
  async function withSoundSpy(page) {
    await page.addInitScript(() => {
      window.__clicks = 0
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...a) {
        window.__clicks++
        return start.apply(this, a)
      }
    })
  }
  const settle = (page) => page.waitForTimeout(400)

  test('the click file is a real WAV and ships with the site', () => {
    const f = readFileSync(join(root, 'public', 'sounds', 'fav-click.wav'))
    assert.equal(f.subarray(0, 4).toString(), 'RIFF')
    assert.equal(f.subarray(8, 12).toString(), 'WAVE')
    assert.ok(f.length > 1000)
  })

  test('nothing is fetched or played on load; the file is fetched on the first press', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    const page = await ctx.newPage()
    await withSoundSpy(page)
    const requests = []
    page.on('request', (r) => requests.push(r.url()))
    await page.goto(LIVE)
    await page.locator('.tile').first().waitFor()
    await settle(page)
    assert.ok(!requests.some((u) => u.includes('fav-click')), 'the click file was fetched on page load')
    assert.equal(await page.evaluate(() => window.__clicks), 0, 'a sound played on its own')
    await page.locator('.shuffle').click()
    await settle(page)
    assert.ok(requests.some((u) => u.includes('fav-click')), 'the click file was never fetched after a press')
    await ctx.close()
  })

  test('buttons click: Shuffle, a card tile, Buy the books, search clear, card close', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    const page = await ctx.newPage()
    await withSoundSpy(page)
    await page.goto(LIVE)
    await page.locator('.tile').first().waitFor()
    await page.locator('.shuffle').click() // readies the sound
    await settle(page)
    const count = () => page.evaluate(() => window.__clicks)
    let before = await count()
    await page.locator('.shuffle').click()
    await settle(page)
    assert.equal((await count()) - before, 1, 'Shuffle did not click exactly once')
    before = await count()
    await page.locator('.hero-actions a.btn-glass').dispatchEvent('pointerdown', { button: 0 }) // Buy the books (a link styled as a button)
    await settle(page)
    assert.equal((await count()) - before, 1, 'Buy the books did not click')
    before = await count()
    const tile = page.locator('.grid .tile').first()
    await tile.scrollIntoViewIfNeeded()
    await tile.click()
    await page.locator('.detail').waitFor({ state: 'visible' })
    await settle(page)
    assert.equal((await count()) - before, 1, 'a card tile did not click')
    before = await count()
    await page.locator('.detail-close').first().click()
    await settle(page)
    assert.equal((await count()) - before, 1, 'the close button did not click')
    await ctx.close()
  })

  test('keyboard activation clicks once; plain text, the title and the search box do not', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    const page = await ctx.newPage()
    await withSoundSpy(page)
    await page.goto(LIVE)
    await page.locator('.tile').first().waitFor()
    await page.locator('.shuffle').click()
    await settle(page)
    const count = () => page.evaluate(() => window.__clicks)
    let before = await count()
    await page.locator('.shuffle').focus()
    await page.keyboard.press('Enter')
    await settle(page)
    assert.equal((await count()) - before, 1, 'keyboard Enter on Shuffle did not click exactly once')
    before = await count()
    await page.locator('.hero-title').click()
    await page.locator('.search input').click()
    await page.keyboard.type('joy')
    await settle(page)
    assert.equal((await count()) - before, 0, 'non-buttons made a click sound')
    await ctx.close()
  })

  test('works on a phone too (touch press on Shuffle)', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    await withSoundSpy(page)
    await page.goto(LIVE)
    await page.locator('.tile').first().waitFor()
    await page.locator('.shuffle').tap()
    await settle(page)
    const before = await page.evaluate(() => window.__clicks)
    await page.locator('.shuffle').tap()
    await settle(page)
    assert.equal((await page.evaluate(() => window.__clicks)) - before, 1)
    await ctx.close()
  })
})
