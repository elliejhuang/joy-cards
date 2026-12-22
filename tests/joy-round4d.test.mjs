// Round 4d: Ellie, 2026-12-21.
// 1. "Use the light purple up top, but not translucent: the colour that looks like that at 100%."
//    The 10% wash rendered as rgb(240, 229, 249) on the page, measured on the round-4c build.
// 2. "Make sure the top, bottom and side padding is the same for the footer button (I like the
//    header button better), even if the colour is different." The footer pill takes the header
//    pill's box: same padding and the same label size, so the two come out the same size.
// Supersedes round 4c's "wash opacity 0.06-0.14" check (the fill is now opaque), which is
// expected to fail from here on.
// Locked: see LOCK-round4d.sha256. Run through tests/run-round4d.sh.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const LIVE = 'http://localhost:4188/'
const WASH_LOOK = [240, 229, 249]
const COLOUR_TOL = 3 // per channel
const LABEL_MIN_CONTRAST = 4.5
const SOLID_PURPLE = 'rgb(106, 38, 207)'
const SIZES = [
  [{ width: 360, height: 740 }, '360px'],
  [{ width: 390, height: 844 }, '390px'],
  [{ width: 812, height: 375 }, 'sideways 812x375'],
]
const HERO = '.hero-actions a.btn-glass:not(.btn-glass-solid)'
const FOOT = '.footer-buy'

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
const box = (page, sel) =>
  page.locator(sel).evaluate((el) => {
    const c = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return {
      pad: [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(parseFloat),
      border: parseFloat(c.borderTopWidth),
      fs: c.fontSize, lh: c.lineHeight, fw: c.fontWeight, ls: c.letterSpacing,
      w: r.width, h: r.height,
      bg: c.backgroundColor, color: c.color, bs: c.borderTopStyle, bc: c.borderTopColor, shadow: c.boxShadow,
    }
  })

describe('1. top Buy pill: the light purple, opaque', () => {
  for (const [vp, label] of SIZES) {
    test(`${label}: solid ~rgb(240, 229, 249), no outline, purple label >= ${LABEL_MIN_CONTRAST}:1`, async () => {
      const { ctx, page } = await open(vp)
      const s = await box(page, HERO)
      const bg = parse(s.bg)
      assert.equal(bg.a, 1, `fill ${s.bg} is still translucent`)
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(bg.rgb[i] - WASH_LOOK[i]) <= COLOUR_TOL, `fill ${s.bg} is not the light purple rgb(${WASH_LOOK})`)
      assert.ok(s.bs === 'none' || s.border === 0 || parse(s.bc).a === 0, `outline shows: ${s.border}px ${s.bs}`)
      assert.ok(!/inset/.test(s.shadow), `inset ring shows: ${s.shadow}`)
      const fg = parse(s.color).rgb
      assert.ok(isPurple(fg), `label ${s.color} is not purple`)
      assert.ok(contrast(fg, bg.rgb) >= LABEL_MIN_CONTRAST, `label contrast ${contrast(fg, bg.rgb).toFixed(2)}:1`)
      await ctx.close()
    })
  }
  test('desktop 1440px: top Buy pill unchanged (solid purple)', async () => {
    const { ctx, page } = await open({ width: 1440, height: 1000 }, false)
    assert.equal((await box(page, HERO)).bg, SOLID_PURPLE)
    await ctx.close()
  })
})

describe('2. footer Buy pill has the header pill\'s padding and size, in its own colour', () => {
  for (const [vp, label] of SIZES) {
    test(`${label}: same padding, label size and box as the header pill; still solid purple`, async () => {
      const { ctx, page } = await open(vp)
      const h = await box(page, HERO)
      const f = await box(page, FOOT)
      assert.deepEqual(f.pad, h.pad, `footer padding ${f.pad} vs header ${h.pad}`)
      assert.equal(f.border, h.border, 'border widths differ')
      assert.equal(f.fs, h.fs, `label size ${f.fs} vs ${h.fs}`)
      assert.equal(f.lh, h.lh, `line height ${f.lh} vs ${h.lh}`)
      assert.equal(f.fw, h.fw, `weight ${f.fw} vs ${h.fw}`)
      assert.equal(f.ls, h.ls, `letter spacing ${f.ls} vs ${h.ls}`)
      assert.ok(Math.abs(f.h - h.h) <= 0.5, `height ${f.h} vs ${h.h}`)
      assert.ok(Math.abs(f.w - h.w) <= 0.5, `width ${f.w} vs ${h.w}`)
      assert.equal(f.bg, SOLID_PURPLE, `footer pill is ${f.bg}, should stay solid purple`)
      await ctx.close()
    })
  }
})
