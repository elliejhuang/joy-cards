import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import type { Card } from '../types'
import { Illustration } from './Illustration'

const pad = (n: number) => String(n).padStart(2, '0')
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)'
// Where the "behind" card sits (matches .stack-behind in CSS).
const BEHIND = 'translate(0.6%, 5%) rotate(-1.5deg) scale(0.985)'

function Face({ card }: { card: Card }) {
  return (
    <>
      <span className="eyebrow hero-no">NO. {pad(card.no)}</span>
      <span className="hero-art">
        <Illustration src={card.image} className="hero-illo" />
      </span>
      <span className="hero-meta">
        <span className="hero-card-title">{card.title}</span>
        <span className="hero-card-by">{card.author}</span>
      </span>
    </>
  )
}

/**
 * The outgoing top card: slides off to the right, then tucks in behind the deck
 * where the back card sits (same colour), and is removed. Driven by WAAPI so each
 * one runs independently — rapid shuffles never restart or snap.
 */
function LeavingCard({ card, onDone }: { card: Card; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  // onDone is a fresh closure every render; read it through a ref so re-renders never restart the animation.
  const done = useRef(onDone)
  done.current = onDone
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return done.current()
    const anim = el.animate(
      [
        { transform: 'none', zIndex: 4, easing: EASE_OUT },
        { transform: 'translate(64%, -3%) rotate(9deg)', zIndex: 4, offset: 0.42, easing: 'steps(1, end)' },
        // Drop beneath the new front card once it's clear of the deck, then tuck in.
        { transform: 'translate(64%, -3%) rotate(9deg)', zIndex: 2, offset: 0.43, easing: EASE_IN_OUT },
        { transform: BEHIND, zIndex: 2 },
      ],
      { duration: 560, fill: 'forwards' },
    )
    anim.onfinish = () => done.current()
    return () => anim.cancel()
  }, [])

  return (
    <div ref={ref} className="hero-card is-leaving" data-vol={card.vol} aria-hidden="true">
      <Face card={card} />
    </div>
  )
}

type Props = { hero: Card; onOpen: (id: string, e: MouseEvent<HTMLElement>) => void; onShuffle: () => void }

export function HeroDeck({ hero, onOpen, onShuffle }: Props) {
  const [leaving, setLeaving] = useState<{ key: number; card: Card }[]>([])
  const keyRef = useRef(0)

  const shuffle = () => {
    const key = ++keyRef.current
    setLeaving((l) => [...l, { key, card: hero }])
    onShuffle()
  }

  // The card behind is always the other volume — it's what the next shuffle brings forward.
  const behindVol = hero.vol === 1 ? 2 : 1

  return (
    <>
      <div className="stack-wrap">
        <div className="stack-back stack-mint" />
        <div className="stack-back stack-behind" data-vol={behindVol} />
        {leaving.map(({ key, card }) => (
          <LeavingCard key={key} card={card} onDone={() => setLeaving((l) => l.filter((x) => x.key !== key))} />
        ))}
        <button key={hero.id} className="hero-card is-front" data-vol={hero.vol} onClick={(e) => onOpen(hero.id, e)}>
          <Face card={hero} />
        </button>
      </div>
      <button className="shuffle" onClick={shuffle}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M4 12 A8 8 0 0 1 18 7 M20 4 V9 H15 M20 12 A8 8 0 0 1 6 17 M4 20 V15 H9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        Shuffle cards
      </button>
    </>
  )
}
