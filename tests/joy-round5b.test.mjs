// Round 5b: Ellie, 2026-12-23, on a phone held sideways.
// "When I'm scrolled up to the very top, the shuffle cards get really small. When I scroll down,
// they get big again. ... Move Browse the cards to the left side in horizontal mode, so it's
// under Edited by Eugene."
// The deck's width came from the screen height, which drops by up to ~100px while the browser's
// toolbars show. It must now be the same size at every height.
// Supersedes round 5's sideways checks that Browse the cards sits below Shuffle (667x375 and
// 844x390); those two are expected to fail from here on.
// Locked: see LOCK-round5b.sha256. Run through tests/run-round5b.sh.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const LIVE = 'http://localhost:4191/'
// Full height, then the height left with the browser's toolbars showing.
const SIDEWAYS = [
  [667, 375, 300],
  [740, 360, 290],
  [844, 390, 290],
  [932, 430, 330],
]
const DECK_MIN = 230

let browser
before(async () => {
  browser = await chromium.launch()
})
after(async () => {
  await browser?.close()
})

for (const [w, full, short] of SIDEWAYS) {
  test(`${w}px sideways: the deck keeps its size from ${full}px to ${short}px tall, Browse the cards under the editor line`, async () => {
    const ctx = await browser.newContext({ viewport: { width: w, height: full }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' })
    const page = await ctx.newPage()
    await page.goto(LIVE)
    await page.locator('.tile').first().waitFor()
    const widths = []
    for (const h of [full, short]) {
      await page.setViewportSize({ width: w, height: h })
      await page.waitForFunction((x) => innerHeight === x, h)
      const box = (s) => page.locator(s).boundingBox()
      const [deck, shuffle, cue, editor] = await Promise.all(['.stack-wrap', '.shuffle', '.scroll-cue', '.hero-editor'].map(box))
      widths.push(deck.width)
      assert.ok(cue.y >= editor.y + editor.height, 'Browse the cards is not under the editor line')
      assert.ok(Math.abs(cue.x + cue.width / 2 - (editor.x + editor.width / 2)) <= 1, 'Browse the cards is not centred under the editor line')
      assert.ok(cue.x + cue.width <= deck.x, 'Browse the cards runs into the deck column')
      assert.ok(deck.y >= 0, 'the deck is cut off at the top')
      for (const [k, b] of [['Shuffle', shuffle], ['Browse the cards', cue]]) {
        assert.ok(b.y + b.height <= h, `${k} runs below the ${h}px screen`)
      }
    }
    assert.ok(Math.abs(widths[0] - widths[1]) <= 0.5, `the deck goes from ${widths[0]}px to ${widths[1]}px wide`)
    assert.ok(widths[0] >= DECK_MIN, `the deck is only ${widths[0]}px wide`)
    await ctx.close()
  })
}
