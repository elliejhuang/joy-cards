// Volume 3: the 36 teal cards and their PDF, on the built site (served on :4192 by run-vol3.sh).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const URL_ = process.env.JOY_URL ?? 'http://localhost:4192/'
const cards = JSON.parse(readFileSync(new URL('../src/data/cards.json', import.meta.url), 'utf8'))
const v3 = cards.filter((c) => c.vol === 3)
let browser
before(async () => { browser = await chromium.launch() })
after(() => browser.close())
const open = async (width, height, touch = false) => {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await page.goto(URL_, { waitUntil: 'networkidle' })
  return { ctx, page }
}
const find = async (page, title) => {
  await page.getByLabel('Search the cards').fill(title)
  await page.locator('.grid .tile', { hasText: title }).first().click()
  await page.locator('.detail-strip > .detail-inner:not([aria-hidden]) .detail-title').waitFor()
  return page.locator('.dialog .detail-inner:not([aria-hidden])')
}

test('36 cards per volume, numbered 1 to 36, unique ids', () => {
  for (const v of [1, 2, 3])
    assert.deepEqual(cards.filter((c) => c.vol === v).map((c) => c.no), Array.from({ length: 36 }, (_, i) => i + 1))
  assert.equal(new Set(cards.map((c) => c.id)).size, 108)
  for (const c of v3) for (const k of ['title', 'author']) assert.ok(c[k], `${c.id} has no ${k}`)
  for (const c of v3) for (const k of ['instructions', 'benefits', 'tips']) assert.ok(c[k].length, `${c.id} has no ${k}`)
})

test('every Vol 3 drawing is served, normal and heavier-line', async () => {
  for (const c of v3)
    for (const src of [c.image, c.image.replace('/illustrations/', '/illustrations-bold/')]) {
      const body = await (await fetch(new URL(src, URL_))).text()
      assert.ok(body.includes('<svg') && body.includes('viewBox'), `${src} is not an SVG`)
    }
})

for (const [w, h, touch, cols] of [[1440, 1000, false, 3], [390, 844, true, 2]])
  test(`${w}px: 108 tiles in ${cols} columns, no two neighbours the same colour`, async () => {
    const { ctx, page } = await open(w, h, touch)
    const tiles = await page.locator('.grid .tile').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect()
        return { v: e.closest('[data-vol]').dataset.vol, x: Math.round(r.x), y: Math.round(r.y) }
      }))
    assert.equal(tiles.length, 108)
    const ys = [...new Set(tiles.map((t) => t.y))].sort((a, b) => a - b)
    const grid = ys.map((y) => tiles.filter((t) => t.y === y).sort((a, b) => a.x - b.x).map((t) => t.v))
    grid.forEach((row, r) => {
      assert.equal(row.length, cols)
      row.forEach((v, c) => {
        if (c + 1 < cols) assert.notEqual(row[c + 1], v)
        if (grid[r + 1]) assert.notEqual(grid[r + 1][c], v)
        if (cols === 3 && grid[r + 1] && c < 2) assert.equal(grid[r + 1][c + 1], v, 'colours do not cascade down-right')
      })
    })
    await ctx.close()
  })

test('both PDF menus list three volumes and each downloads a real PDF', async () => {
  const { ctx, page } = await open(1440, 1000)
  const menus = await page.locator('.pdf-pop').evaluateAll((els) => els.map((e) => [...e.querySelectorAll('a')].map((a) => [a.textContent.trim(), a.href])))
  assert.equal(menus.length, 2)
  for (const m of menus) {
    assert.deepEqual(m.map((x) => x[0]), ['Volume 1', 'Volume 2', 'Volume 3'])
    for (const [, href] of m) assert.equal(Buffer.from(await (await fetch(href)).arrayBuffer()).subarray(0, 5).toString(), '%PDF-')
  }
  await ctx.close()
})

test('links in Vol 3 text stop at the address', async () => {
  const { ctx, page } = await open(1440, 1000)
  for (const [title, href] of [
    ['Pick Another Body Part', 'https://innovatorscompass.org/resources#prompts'],
    ['Deadline Extension Tokens', 'https://classmoji.io/'],
    ['Emoji Grading', 'https://classmoji.io/'],
    ['Room Rearrange', 'https://bit.ly/space-deck'],
  ]) {
    const card = await find(page, title)
    assert.deepEqual(await card.locator('.detail-col a').evaluateAll((as) => as.map((a) => a.href)), [href], title)
    await page.keyboard.press('Escape')
    await page.locator('.dialog').waitFor({ state: 'detached' })
  }
  await ctx.close()
})

test('the limerick card keeps its line breaks and its Byline heading', async () => {
  const { ctx, page } = await open(1440, 1000)
  const card = await find(page, 'The Limerick Finale')
  assert.equal(await card.locator('.detail-col-main .subhead').innerText(), 'Byline')
  const p = card.locator('.detail-col-main p')
  assert.equal(await p.count(), 1)
  assert.ok(await p.evaluate((e) => e.offsetHeight / parseFloat(getComputedStyle(e).lineHeight) >= 4.9), 'verse is not on five lines')
  await ctx.close()
})
