import { lazy, Suspense, useCallback, useMemo, useState, type MouseEvent } from 'react'
import rawCards from './data/cards.json'
import type { Card } from './types'
import { Illustration } from './components/Illustration'
import { CardDetail } from './components/CardDetail'
import { SuggestModal } from './components/SuggestModal'
import { HeroDeck } from './components/HeroDeck'

// Dev tooling (agentation + the mobile/web viewport toggle), behind a dynamic import so
// the production branch is dead code and Rollup emits no chunk for it at all.
const DevTools = import.meta.env.DEV ? lazy(() => import('./dev/DevTools')) : null

// Where to buy the printed books. Still North lists by search, so Volume 3 will
// appear on this same page automatically once it's stocked.
const BUY_URL = 'https://stillnorthbooks.com/search/local_books?q=little%20book%20of%20joy'

// Eugene's own PDF, as published open-access on Dartmouth Digital Commons
// (digitalcommons.dartmouth.edu/facoa/4352). Served from public/ so the download works
// offline of that site and doesn't send people somewhere else to find it.
// NOTE: this file is Volume 1 only — 21 pages. The site covers Volumes 1 and 2, so this
// wants replacing with a combined PDF when Eugene has one.
const PDF_URL = '/the-little-book-of-joy-vol-1.pdf'

// One library: interleave the volumes (1, 2, 1, 2…) so the grid alternates pink and
// purple. Numbering stays *within* each volume, so adding Volume 3 later just slots
// a third colour into the rotation without renumbering anything.
const byVol = new Map<number, Card[]>()
for (const c of rawCards as Card[]) byVol.set(c.vol, [...(byVol.get(c.vol) ?? []), c])
const volumes = [...byVol.keys()].sort()
const cards: Card[] = []
for (let i = 0; i < Math.max(...[...byVol.values()].map((l) => l.length)); i++)
  for (const v of volumes) {
    const c = byVol.get(v)![i]
    if (c) cards.push(c)
  }
const latestVol = Math.max(...volumes)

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
  // Start on a different card every visit rather than always dealing the same one.
  const [heroId, setHeroId] = useState(() => randomCard().id)
  const [openId, setOpenId] = useState<string | null>(null)
  const [origin, setOrigin] = useState<HTMLElement | null>(null)
  const [suggesting, setSuggesting] = useState(false)

  const hero = cards.find((c) => c.id === heroId)!
  const visible = useMemo(() => cards.filter((c) => matches(c, query.trim())), [query])
  const open = openId ? cards.find((c) => c.id === openId) : undefined

  // Each shuffle deals a random card from the other volume, so the deck colour alternates.
  const shuffle = () => {
    const otherVol = hero.vol === 1 ? 2 : 1
    const pool = cards.filter((c) => c.vol === otherVol)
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
          <h1 className="hero-title">Joy Cards</h1>
          <p className="hero-sub">A crowdsourced collection of tiny ways to bring joy into teaching and learning.</p>
          <div className="hero-actions">
            {/* The PDF download is the primary action. If PDF_URL is ever emptied the
                slot falls back to browsing, so the hero never ships a dead button. */}
            {PDF_URL ? (
              <a className="btn-glass btn-glass-solid" href={PDF_URL} download>
                Download the PDF
              </a>
            ) : (
              <a className="btn-glass btn-glass-solid" href="#cards">
                Browse the cards
              </a>
            )}
            <a className="btn-glass" href={BUY_URL} target="_blank" rel="noreferrer">
              Buy the books
            </a>
          </div>
          <p className="hero-editor">Edited by Eugene Korsunskiy</p>

          <HeroDeck hero={hero} onOpen={openCard} onShuffle={shuffle} />
        </section>

        <section className="cards" id="cards">
          <div className="cards-head">
            <label className="search">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M15.5 15.5 L21 21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                placeholder="Search the cards…"
                aria-label="Search the cards"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button className="btn-dark btn-sm" onClick={() => setSuggesting(true)}>
              Suggest a Joy Card
            </button>
          </div>

          {visible.length > 0 && (
            <div className="grid">
              {visible.map((c) => (
                <button key={c.id} className="tile" data-vol={c.vol} onClick={(e) => openCard(c.id, e)}>
                  <span className="tile-art">
                    <Illustration src={c.image} className="tile-illo" />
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
            <p className="empty">
              No cards match “{query}”. <button onClick={() => setQuery('')}>Clear search</button>
            </p>
          )}
        </section>

        <section className="cta">
          <h2 className="cta-title">Have a Joy Card idea?</h2>
          <button className="btn-dark btn-sm" onClick={() => setSuggesting(true)}>
            Suggest one here
          </button>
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
          <img src="/footer/joy-lab-sticker.webp" alt="Joy Lab" width="880" height="884" loading="lazy" />
        </a>

        <p className="footer-blurb">
          Joy Cards is a crowdsourced collection of tiny ways to bring joy into teaching and learning. The cards are
          gathered and edited by Eugene Korsunskiy at the{' '}
          <a href="https://joylab.dartmouth.edu/" target="_blank" rel="noreferrer">
            Joy Lab
          </a>{' '}
          at{' '}
          <a href="https://www.dartmouth.edu/" target="_blank" rel="noreferrer">
            Dartmouth College
          </a>
          , and published in volumes. Everything here is free to use, adapt and share; printed copies of the books are
          available from{' '}
          <a href={BUY_URL} target="_blank" rel="noreferrer">
            Still North Books &amp; Bar
          </a>
          .
        </p>

        <div className="footer-row">
          <div className="footer-links">
            {PDF_URL && (
              <a className="footer-nav" href={PDF_URL} download>
                Download PDF
              </a>
            )}
            <a className="footer-nav" href={BUY_URL} target="_blank" rel="noreferrer">
              Buy the books
            </a>
            <button className="footer-nav" onClick={() => setSuggesting(true)}>
              Suggest a card
            </button>
          </div>
          <div className="footer-meta">
            <span>
              Site by{' '}
              <a href="https://ellisonhuang.com/" target="_blank" rel="noreferrer">
                Ellie Huang
              </a>
            </span>
            <span>
              CC{' '}
              <a
                href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
                target="_blank"
                rel="license noreferrer"
              >
                BY-NC-SA 4.0
              </a>
            </span>
          </div>
        </div>
      </footer>

      {open && <CardDetail card={open} onClose={close} onStep={step} origin={origin} />}
      {suggesting && <SuggestModal onClose={closeSuggest} />}

      {DevTools && (
        <Suspense fallback={null}>
          <DevTools />
        </Suspense>
      )}
    </>
  )
}

