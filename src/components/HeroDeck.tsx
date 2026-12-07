import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import type { Card } from '../types'
import { Illustration } from './Illustration'

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)'
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)'
// Slight overshoot on the lift, so the card feels peeled rather than slid.
const EASE_LIFT = 'cubic-bezier(0.34, 1.4, 0.64, 1)'
// Where the *bottom* card of the deck sits (matches --bottom in CSS). The shuffled card
// travels here, past the back card at --behind, so it lands at the back of the deck
// rather than in the middle of it. Same transform-function order as the keyframes below,
// so the shapes interpolate cleanly instead of going through matrix decomposition.
const BOTTOM = 'translate(1.4%, 10%) rotate(-3.2deg) scale(0.968)'
// A card off the deck casts a shadow; one lying in the deck does not.
const SHADOW_FLAT = '0 0 0 rgb(36 9 63 / 0)'
const SHADOW_LIFTED = '0 26px 46px -16px rgb(36 9 63 / 0.4)'

function Face({ card }: { card: Card }) {
  return (
    <>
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
 * The outgoing top card: thumbed off the top of the deck, swung out to the right, then
 * slid back in *underneath* everything to become the new bottom card. Driven by WAAPI so
 * each one runs independently — rapid shuffles never restart or snap.
 *
 * The z-index steps are what sell it. It stays above the deck (4) for the trip out, then
 * snaps to 0 for the trip back, so the return visibly passes *under* the back card, and
 * it comes to rest at --bottom on top of .stack-bottom, which carries the same colour —
 * so when this element is removed the deck is already showing the right thing.
 */
function LeavingCard({ card, onDone }: { card: Card; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  // onDone is a fresh closure every render; read it through a ref so re-renders never restart the animation.
  const done = useRef(onDone)
  done.current = onDone
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return done.current()
    // Every keyframe lists translate/rotate/scale in the same order, so the browser
    // interpolates the functions themselves rather than decomposing matrices — which is
    // what keeps the rotation reading as a pivot instead of a skew.
    const anim = el.animate(
      [
        { transform: 'translate(0%, 0%) rotate(0deg) scale(1)', boxShadow: SHADOW_FLAT, zIndex: 4, easing: EASE_LIFT },
        // Thumbed loose: a small lift up and off before it goes anywhere sideways.
        {
          transform: 'translate(7%, -7%) rotate(2.5deg) scale(1.035)',
          boxShadow: SHADOW_LIFTED,
          zIndex: 4,
          offset: 0.26,
          easing: EASE_OUT,
        },
        // Swung clear of the deck, still in front of it.
        {
          transform: 'translate(63%, -2%) rotate(10deg) scale(1.02)',
          boxShadow: SHADOW_LIFTED,
          zIndex: 4,
          offset: 0.5,
          easing: 'steps(1, end)',
        },
        // Same pose, now behind everything: the trip home happens under the deck.
        {
          transform: 'translate(63%, -2%) rotate(10deg) scale(1.02)',
          boxShadow: SHADOW_LIFTED,
          zIndex: 0,
          offset: 0.51,
          easing: EASE_IN_OUT,
        },
        { transform: BOTTOM, boxShadow: SHADOW_FLAT, zIndex: 0 },
      ],
      { duration: 760, fill: 'forwards' },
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
        {/* Three layers, alternating colour down the deck: the bottom card is the same
            volume as the front one, so the deck reads pink / purple / pink. */}
        <div className="stack-back stack-bottom" data-vol={hero.vol} />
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
        Shuffle
      </button>
    </>
  )
}
