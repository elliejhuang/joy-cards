import { useCallback, useMemo, useState, type MouseEvent } from 'react'
import rawCards from './data/cards.json'
import type { Card } from './types'
import { Illustration } from './components/Illustration'
import { CardDetail } from './components/CardDetail'
import { SuggestModal } from './components/SuggestModal'
import { HeroDeck } from './components/HeroDeck'

// One library: interleave the volumes (1, 2, 1, 2…) so the grid alternates pink and
// purple, and number cards by their place in the library rather than per volume.
const byVol = new Map<number, Card[]>()
for (const c of rawCards as Card[]) byVol.set(c.vol, [...(byVol.get(c.vol) ?? []), c])
const volumes = [...byVol.keys()].sort()
const cards: Card[] = []
for (let i = 0; i < Math.max(...[...byVol.values()].map((l) => l.length)); i++)
  for (const v of volumes) {
    const c = byVol.get(v)![i]
    if (c) cards.push({ ...c, no: cards.length + 1 })
  }
const latestVol = Math.max(...volumes)
const pad = (n: number) => String(n).padStart(2, '0')

function matches(c: Card, q: string) {
  if (!q) return true
  const hay = [c.title, c.author, ...c.instructions, ...c.benefits, ...c.tips].join(' ').toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((w) => hay.includes(w))
}

export default function App() {
  const [query, setQuery] = useState('')
  const [heroId, setHeroId] = useState(cards.find((c) => c.title === 'Annoy-to-Joy')?.id ?? cards[0].id)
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
          <h1 className="hero-title">The Little Book of Joy</h1>
          <p className="hero-sub">A crowdsourced deck of small ideas to bring joy into the classroom.</p>
          <div className="hero-actions">
            <a className="btn-dark" href="#cards">
              Browse the cards
            </a>
            <a className="btn-outline" href="#" onClick={(e) => e.preventDefault()}>
              Get the deck
            </a>
          </div>
          <p className="hero-editor">Edited by Eugene Korsunskiy</p>

          <HeroDeck hero={hero} onOpen={openCard} onShuffle={shuffle} />
        </section>

        <section className="cards" id="cards">
          <div className="cards-head">
            <h2 className="cards-title">Joy Card Library</h2>
            <div className="cards-tools">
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
          </div>

          {visible.length > 0 && (
            <div className="grid">
              {visible.map((c) => (
                <button key={c.id} className="tile" data-vol={c.vol} onClick={(e) => openCard(c.id, e)}>
                  <span className="tile-art">
                    <span className="eyebrow tile-no">NO. {pad(c.no)}</span>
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

      <footer className="footer">
        <span className="wordmark wordmark-sm">joy cards</span>
        <span className="footer-mid">Vol. 1–{latestVol} · Edited by Eugene Korsunskiy</span>
        <a href="#" onClick={(e) => e.preventDefault()}>
          Get a physical copy here
        </a>
      </footer>

      {open && <CardDetail card={open} total={cards.length} onClose={close} onStep={step} origin={origin} />}
      {suggesting && <SuggestModal nextNo={cards.length + 1} onClose={closeSuggest} />}
    </>
  )
}
