// Shared helpers for the Joy Cards feedback tests. Locked with the tests (see LOCK.sha256).
import { PNG } from 'pngjs'

export const BASE = 'http://localhost:4174/'

// Finds the drawing's ink in a PNG of the art panel. The panel's background is its most
// common colour; "ink" is any pixel clearly off that colour. Returns the gaps between the
// ink and each edge of the panel, and the ink's width.
export function inkExtent(pngBuf) {
  const { width: w, height: h, data } = PNG.sync.read(pngBuf)
  const counts = new Map()
  for (let i = 0; i < data.length; i += 4) {
    const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  let bg = 0
  let best = -1
  for (const [k, n] of counts) if (n > best) ((best = n), (bg = k))
  const br = bg >> 16
  const bgG = (bg >> 8) & 255
  const bb = bg & 255
  let minX = w
  let maxX = -1
  let ink = 0
  // The top and bottom bands are skipped: the panel's rounded corners show the dimmed page
  // behind them, which is not the drawing.
  // A 4px frame on the sides is skipped too: the panel's own edge anti-aliases into a
  // faint column that is not the drawing. Anything clipped at the edge still lands in it.
  for (let y = 30; y < h - 30; y++)
    for (let x = 4; x < w - 4; x++) {
      const i = (y * w + x) * 4
      const d = Math.abs(data[i] - br) + Math.abs(data[i + 1] - bgG) + Math.abs(data[i + 2] - bb)
      if (d > 60) {
        ink++
        if (x < minX) minX = x
        if (x > maxX) maxX = x
      }
    }
  if (maxX < 0) return { w, h, ink: 0, left: 0, right: 0, width: 0 }
  return { w, h, ink, left: minX, right: w - 1 - maxX, width: maxX - minX + 1 }
}

// Opens the desktop grid tile at index i from the keyboard (no flip animation).
export async function openTile(page, i) {
  const tile = page.locator('.grid .tile').nth(i)
  await tile.scrollIntoViewIfNeeded()
  await tile.focus()
  await page.keyboard.press('Enter')
  await page.locator('.detail').waitFor({ state: 'visible' })
}

export async function closeCard(page) {
  await page.keyboard.press('Escape')
  await page.locator('.detail').waitFor({ state: 'detached', timeout: 5000 })
}

// Measures the open card's art panel with its "Vol. · No." label hidden.
export async function measureOpenCard(page) {
  const art = page.locator('.detail-strip > .detail-inner .detail-art')
  await art.waitFor({ state: 'visible' })
  // The dialog pops and flips in; measure only once every running animation has finished.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 5000 })
  await page.waitForTimeout(100)
  await art.evaluate((el) => {
    const no = el.querySelector('.detail-no')
    if (no) no.style.visibility = 'hidden'
  })
  const title = (await page.locator('.detail-strip > .detail-inner .detail-title').innerText()).trim()
  const png = await art.screenshot()
  return { title, ...inkExtent(png) }
}
