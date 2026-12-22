// Writes a copy of every drawing in public/illustrations to public/illustrations-bold with its
// lines ~10% heavier, for the sideways-phone tiles (Ellie, round 4b). The source art is
// untouched. The drawings are filled outlines, so a stroke of width w in the fill colour grows
// every line by w. w comes per file from bold-widths.json (made by calibrate-bold.mjs, which
// finds the w that adds 10% ink to that drawing); a drawing not yet calibrated falls back to a
// width that adds TARGET_PX at the sideways tile size. Run by the Vite plugin in vite.config.ts.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'

const WIDTHS = JSON.parse(readFileSync(new URL('./bold-widths.json', import.meta.url), 'utf8'))

const TARGET_PX = 0.26 // CSS px added to each line at the sideways tile size
const BOX = [234, 134] // the sideways tile's drawing box at 844x390, px

export function boldIllustrations(root) {
  const src = join(root, 'public/illustrations')
  const out = join(root, 'public/illustrations-bold')
  let n = 0
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (name.endsWith('.svg')) {
        const svg = readFileSync(p, 'utf8')
        const vb = svg.match(/viewBox="([^"]+)"/)?.[1].trim().split(/[\s,]+/).map(Number)
        if (!vb || vb.length !== 4) throw new Error(`no viewBox in ${p}`)
        const scale = Math.min(BOX[0] / vb[2], BOX[1] / vb[3])
        const w = WIDTHS[p.slice(src.length + 1)] ?? +(TARGET_PX / scale).toFixed(3)
        const bold = svg.replace(/<svg\b/, `<svg stroke="#000" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`)
        const dest = join(out, p.slice(src.length))
        mkdirSync(dirname(dest), { recursive: true })
        writeFileSync(dest, bold)
        n++
      }
    }
  }
  walk(src)
  return n
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(`${boldIllustrations(process.cwd())} drawings thickened`)
