import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import rawCards from './data/cards.json'
import type { Card } from './types'
import { Illustration } from './components/Illustration'
import { CardDetail } from './components/CardDetail'
import { SuggestModal } from './components/SuggestModal'
import { HeroDeck } from './components/HeroDeck'
import { PdfDownload } from './components/PdfDownload'
import { worstCase } from './dev/worstCase'
import { DataToggle } from './dev/DataToggle'
import { dummyVol3 } from './dev/dummyVol3'

// Markbot (github.com/elliejhuang/markbot) — dev-only review overlay. It self-mounts on
// load; the dynamic import sits behind DEV so Rollup emits no chunk for it in production,
// and it skips itself inside frames so its own breakpoint previews never nest.
if (import.meta.env.DEV && window.top === window) import('./dev/markbot.js' as string)

// Where to buy the printed books. Still North lists by search, so Volume 3 will
// appear on this same page automatically once it's stocked.
const BUY_URL = 'https://stillnorthbooks.com/search/local_books?q=little%20book%20of%20joy'

// One library: interleave the volumes (1, 2, 1, 2…) so the grid alternates pink and
// purple. Numbering stays *within* each volume, so adding Volume 3 later just slots
// a third colour into the rotation without renumbering anything.
// break-ui: ?data=worst swaps in realistic worst-case cards. Dev only; dropped from production.
const WORST = import.meta.env.DEV && new URLSearchParams(location.search).get('data') === 'worst'
// Placeholder Volume 3 (teal), only when the build asks for it (see dev/dummyVol3.ts).
const DUMMY3 =
  import.meta.env.VITE_DUMMY_VOL3 === '1' || (import.meta.env.DEV && new URLSearchParams(location.search).get('vol3') === '1')
const baseCards = WORST ? worstCase(rawCards as Card[]) : (rawCards as Card[])
const byVol = new Map<number, Card[]>()
for (const c of DUMMY3 ? [...baseCards, ...dummyVol3(rawCards as Card[])] : baseCards) byVol.set(c.vol, [...(byVol.get(c.vol) ?? []), c])
const volumes = [...byVol.keys()].sort()
const cards: Card[] = []
for (let i = 0; i < Math.max(...[...byVol.values()].map((l) => l.length)); i++)
  for (const v of volumes) {
    const c = byVol.get(v)![i]
    if (c) cards.push(c)
  }

// On a phone the grid is two across. Volumes alternate in the array, which would stack one
// colour per column; swapping each second pair of tiles makes the phone grid a checkerboard.
// CSS applies this order only below 560px, so the desktop grid keeps its own order.
// With three volumes the plain 1, 2, 3, 1, 2, 3 rotation is already staggered in two columns,
// so only the two-volume deck needs the swap.
const phoneOrder = (i: number) => (volumes.length === 2 && Math.floor(i / 2) % 2 ? (i % 2 === 0 ? i + 1 : i - 1) : i)
// The three-across desktop grid would make each column one colour with three volumes (1, 2, 3
// per row), so each row is shifted one place to the right of the last: the colours cascade
// down to the right, as they do in the two-across grid (Eugene, round 4). Other cases need nothing.
const deskOrder = (i: number) => {
  if (volumes.length !== 3) return i
  const row = Math.floor(i / 3)
  return row * 3 + (((i % 3) + row) % 3)
}

function matches(c: Card, q: string) {
  if (!q) return true
  const hay = [c.title, c.author, ...c.instructions, ...c.benefits, ...c.tips].join(' ').toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w))
}

const randomCard = () => cards[Math.floor(Math.random() * cards.length)]

export default function App() {
  const [query, setQuery] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  // Start on a different card every visit rather than always dealing the same one.
  const [heroId, setHeroId] = useState(() => randomCard().id)
  const [openId, setOpenId] = useState<string | null>(null)
  const [origin, setOrigin] = useState<HTMLElement | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  const footerEndRef = useRef<HTMLSpanElement>(null)
  const [atFooterEnd, setAtFooterEnd] = useState(false)

  // The browser owns its bottom toolbar. Offer a transparent edge when the
  // painting reaches it, and a matching rose tint for browsers that use theme-color.
  useEffect(() => {
    const edge = footerEndRef.current
    if (!edge || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setAtFooterEnd(entry.isIntersecting), {
      rootMargin: '0px 0px 64px 0px',
    })
    observer.observe(edge)
    return () => observer.disconnect()
  }, [])

  const footerAtBrowserEdge = atFooterEnd && !openId && !suggesting
  useEffect(() => {
    if (!footerAtBrowserEdge || !window.matchMedia('(pointer: coarse)').matches) return
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const previousTheme = theme?.content
    document.documentElement.dataset.footerEdge = 'true'
    if (theme) theme.content = '#fdeff8'
    return () => {
      delete document.documentElement.dataset.footerEdge
      if (theme && previousTheme !== undefined) theme.content = previousTheme
    }
  }, [footerAtBrowserEdge])

  const hero = cards.find((c) => c.id === heroId)!
  const visible = useMemo(() => cards.filter((c) => matches(c, query.trim())), [query])
  const open = openId ? cards.find((c) => c.id === openId) : undefined

  // Each shuffle deals a random card from the other volume, so the deck colour alternates.
  const shuffle = () => {
    // Cycle to the next volume (1 → 2 → 3 → 1), so the deck colour keeps changing.
    const next = volumes[(volumes.indexOf(hero.vol) + 1) % volumes.length]
    const pool = cards.filter((c) => c.vol === next)
    setHeroId(pool[Math.floor(Math.random() * pool.length)].id)
  }

  // Step through whatever list is on screen (respects the search filter).
  const step = useCallback(
    (dir: 1 | -1) => {
      setOpenId((id) => {
        const list = visible.some((c) => c.id === id) ? visible : cards
        const i = list.findIndex((c) => c.id === id)
        return list[(i + dir + list.length) % list.length].id
      })
    },
    [visible],
  )
  // The cards either side of the open one (same list as step), so the detail can draw them
  // beside it while it slides.
  const neighbours = useMemo(() => {
    if (!open) return null
    const list = visible.some((c) => c.id === open.id) ? visible : cards
    const i = list.findIndex((c) => c.id === open.id)
    return { prev: list[(i - 1 + list.length) % list.length], next: list[(i + 1) % list.length] }
  }, [open, visible])
  const close = useCallback(() => setOpenId(null), [])
  // Remember which card was clicked so the detail can flip open from it.
  // Keyboard activation (Enter/Space reports detail === 0) opens without animating.
  const openCard = (id: string, e: MouseEvent<HTMLElement>) => {
    setOrigin(e.detail === 0 ? null : e.currentTarget)
    setOpenId(id)
  }
  const closeSuggest = useCallback(() => setSuggesting(false), [])

  return (
    <>
      <main id="top">
        <section className="hero">
          {/* Wrappers are transparent (display: contents) except on a sideways phone, where the
              text group and the deck become the two columns. */}
          <div className="hero-text">
          <h1 className="hero-title">Joy Cards</h1>
          <p className="hero-sub">A crowdsourced collection of tiny ways to bring joy into teaching and learning.</p>
          <p className="hero-editor">Edited by Eugene Korsunskiy</p>
          <div className="hero-actions">
            {/* One button however many volumes there are: with a single PDF it downloads,
                with several it opens a short list (see PdfDownload). The page itself
                scrolls to the cards, so there is no Browse button. */}
            <PdfDownload className="btn-glass btn-glass-solid" label="Download the PDF" />
            <a className="btn-glass" href={BUY_URL} target="_blank" rel="noreferrer">
              Buy the books
            </a>
          </div>
          </div>

          <div className="hero-deck">
            <HeroDeck hero={hero} volumes={volumes} onOpen={openCard} onShuffle={shuffle} />
          </div>

          {/* Points down into the grid. It rests, then bobs three times, then rests again —
              a nudge, not a metronome. Reduced motion switches it off globally. */}
          <a className="scroll-cue" href="#cards">
            <span>Browse the cards</span>
            <svg className="scroll-cue-arrow" width="11" height="14" viewBox="0 0 26 34" aria-hidden="true">
              <path
                d="M13.2 3 C12.4 10 13.6 17 12.8 28.5 M4.6 20.5 C7.6 23.6 10.4 26.4 12.8 29.4 C15.8 26 19.2 23 22 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        </section>

        <section className="cards" id="cards">
          <div className="cards-head">
            <label className="search">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M15.5 15.5 L21 21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <input
                ref={searchRef}
                type="search"
                placeholder="Search the cards…"
                aria-label="Search the cards"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {/* Our own clear button: the browser's is a blue-and-black badge that
                  belongs to no one's palette. A plain muted cross, only while there is
                  something to clear. */}
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery('')
                    searchRef.current?.focus()
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M2 2 L10 10 M10 2 L2 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                </button>
              )}
            </label>
            {/* The same button as the footer's ask, so the page asks one way everywhere. */}
            <button className="btn-pink" onClick={() => setSuggesting(true)}>
              Suggest a Joy Card
            </button>
          </div>

          {visible.length > 0 && (
            <div className="grid">
              {visible.map((c, i) => (
                <button
                  key={c.id}
                  className="tile"
                  data-vol={c.vol}
                  style={{ '--po': phoneOrder(i), '--do': deskOrder(i) } as CSSProperties}
                  onClick={(e) => openCard(c.id, e)}
                >
                  <span className="tile-art">
                    <Illustration src={c.image} className="tile-illo" lazy />
                  </span>
                  <span className="tile-meta">
                    <span className="tile-title">{c.title}</span>
                    <span className="tile-by">{c.author}</span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {!visible.length && (
            <p className="empty">No cards found</p>
          )}
        </section>

      </main>

      {/* Sketch E from the footer explorations: the Joy Lab sticker at full size on
          the painted field, the About blurb under it, then one flat row of links.
          The painting is a decorative background, so it is a CSS layer rather than an
          <img> — nothing in it needs describing to a screen reader. */}
      <footer className="footer">
        <div className="footer-field" aria-hidden="true" />
        <div className="footer-wash" aria-hidden="true" />

        <a className="footer-sticker" href="https://joylab.dartmouth.edu/" target="_blank" rel="noreferrer">
          <img src="/footer/joy-lab-sticker.webp" alt="Joy Lab" width="1100" height="1100" loading="lazy" />
        </a>

        <p className="footer-blurb">
          Joy Cards are a crowdsourced collection of tiny ways to bring joy into teaching and learning. They are
          gathered and edited by{' '}
          <a href="https://engineering.dartmouth.edu/community/faculty/eugene-korsunskiy" target="_blank" rel="noreferrer">
            Eugene Korsunskiy
          </a>{' '}
          at the{' '}
          <a href="https://joylab.dartmouth.edu/" target="_blank" rel="noreferrer">
            Joy Lab
          </a>{' '}
          at{' '}
          <a href="https://home.dartmouth.edu/" target="_blank" rel="noreferrer">
            Dartmouth College
          </a>
          , and published in volumes as <em>The Little Book of Joy</em>.
          <span className="desk-only">
            {' '}
            Everything here is free to use, adapt, and share; printed copies of the books are available from our local
            independent bookstore in Hanover, NH.
          </span>
        </p>

        <div className="footer-ask">
          <p className="footer-ask-line">Have a joyful idea of your own to share?</p>
          <button className="btn-pink" onClick={() => setSuggesting(true)}>
            Suggest a Joy Card
          </button>
        </div>

        {/* One centred row. The two actions lead; the credits sit beside them in a quieter
            tone (same size, lighter weight, muted colour), so it reads as one row with two
            voices, not two levels, with a hairline between. The PDF and Buy pair sits in a display: contents wrapper
            so the phone layout can drop both without leaving a gap. */}
        <div className="footer-row">
          <div className="footer-links">
            <PdfDownload className="footer-nav" label="Download the PDF" up />
            <a className="footer-nav footer-buy" href={BUY_URL} target="_blank" rel="noreferrer">
              Buy the books
            </a>
            {/* Actions, then credits. Inside the wrapper so it leaves with them on a phone. */}
            <span className="footer-divider" aria-hidden="true" />
          </div>
          <a className="footer-nav footer-quiet" href="https://ellisonhuang.com/" target="_blank" rel="noreferrer">
            Site by Ellie Huang
          </a>
          <a
            className="footer-nav footer-quiet"
            href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
            target="_blank"
            rel="license noreferrer"
          >
            CC BY-NC-SA 4.0
          </a>
        </div>
        <span ref={footerEndRef} className="footer-end" aria-hidden="true" />
      </footer>
      {footerAtBrowserEdge && <div className="footer-browser-edge" aria-hidden="true" />}

      {open && neighbours && (
        <CardDetail
          card={open}
          prev={neighbours.prev}
          next={neighbours.next}
          onClose={close}
          onStep={step}
          origin={origin}
        />
      )}
      {suggesting && <SuggestModal onClose={closeSuggest} />}
      {import.meta.env.DEV && <DataToggle worst={WORST} />}
    </>
  )
}

