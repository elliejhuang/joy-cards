// Round 5: Eugene's email to Ellie, 2026-12-23.
// "Why don't we (just on mobile) ditch that CTA up top entirely, and just leave the button in
// the footer? And maybe add the 'Browse the cards ↓' on mobile, so people know they can scroll?"
// Supersedes every earlier check that needs a visible top "Buy the books" pill on a phone
// (round 4 #3, round 4c #1, round 4d #1 and #2, and round 3's sideways "button under the
// group"); those are expected to fail from here on.
// Locked: see LOCK-round5.sha256. Run through tests/run-round5.sh.
import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const LIVE = 'http://localhost:4190/'
const TAP_MIN = 44
const PHONES = [
  [320, 568],
  [375, 553], // iPhone SE with Safari's toolbars up
  [360, 740],
  [390, 844],
  [430, 932],
  [667, 375],
  [844, 390],
]

let browser
before(async () => {
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
})
async function open(width, height, touch) {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(LIVE)
  await page.locator('.tile').first().waitFor()
  return { ctx, page }
}

describe('phone: no buttons up top, Buy the books in the footer, Browse the cards in view', () => {
  for (const [w, h] of PHONES) {
    test(`${w}x${h}`, async () => {
      const { ctx, page } = await open(w, h, true)
      for (const el of await page.locator('.hero-actions a, .hero-actions button').all()) {
        assert.equal(await el.isVisible(), false, 'a button still shows up top')
      }
      assert.ok(await page.locator('.footer-buy').isVisible(), 'the footer Buy pill is hidden')
      const cue = page.getByRole('link', { name: 'Browse the cards' })
      const c = await cue.boundingBox()
      const s = await page.locator('.shuffle').boundingBox()
      assert.ok(c, 'Browse the cards is hidden')
      assert.ok(c.height >= TAP_MIN, `tap target is ${c.height}px tall`)
      assert.ok(c.y >= s.y + s.height, 'Browse the cards overlaps Shuffle')
      assert.ok(c.y + c.height <= h, `Browse the cards ends at ${c.y + c.height}, below the ${h}px screen`)
      await cue.tap()
      await page.waitForFunction(() => document.querySelector('#cards').getBoundingClientRect().top < innerHeight / 2)
      await ctx.close()
    })
  }
})

test('desktop 1440x900: both top buttons and Browse the cards still show', async () => {
  const { ctx, page } = await open(1440, 900, false)
  assert.ok(await page.locator('.hero-actions .btn-glass-solid').isVisible())
  assert.ok(await page.locator('.hero-actions a').filter({ hasText: 'Buy the books' }).isVisible())
  assert.ok(await page.locator('.scroll-cue').isVisible())
  await ctx.close()
})
