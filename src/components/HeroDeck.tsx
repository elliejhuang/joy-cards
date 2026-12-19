import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import type { Card } from '../types'
import { Illustration } from './Illustration'

/**
 * One curve, mirrored either side of the apex, for the whole shuffle. Chaining several
 * different easings made the card change speed abruptly at each handoff — the velocity
 * discontinuity that reads as "not smooth". With the same curve both ways the card eases
 * to a stop as it clears the deck and eases away again on the way down, so the lift and
 * the return are one continuous gesture.
 */
const EASE_ARC = 'cubic-bezier(0.33, 0, 0.2, 1)'
/**
 * The apex: lifted up and clear of the deck, the way the reference clip does it — the
 * card comes straight off the top of the stack rather than swinging out sideways. Biased
 * a little to the left so it clears the fan instead of hiding the card beneath it, and
 * held under a full card-height so it never reaches the buttons above the deck.
 */
const APEX = 'translate(-16%, -56%) rotate(-7deg) scale(1.04)'
// Where the deepest card of the deck sits (matches --slot3 in CSS). The shuffled card
// travels past every other layer to land here. Same transform-function order as the
// keyframes below, so the shapes interpolate as functions rather than going through
// matrix decomposition.
const SLOT3 = 'translate(-1.6%, 8.4%) rotate(-6deg) scale(0.946)'
// A card off the deck casts a shadow; one lying in the deck does not.
/** Must stay in step with --card-rest in styles.css: it is the shadow every card in
 *  the deck already wears, so starting and ending the flight on it means the shadow
 *  only ever grows and shrinks, never appears or vanishes. */
const SHADOW_REST = '0 1px 2px rgb(36 9 63 / 0.1), 0 8px 18px -14px rgb(36 9 63 / 0.35)'
const SHADOW_LIFTED = '0 6px 10px -4px rgb(36 9 63 / 0.18), 0 30px 52px -20px rgb(36 9 63 / 0.42)'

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
 * The z-index steps are what sell it. It stays above the deck (5) for the lift, then
 * snaps to 0 for the descent, so the card drops behind every layer of the fan, and
 * it comes to rest at --slot3 on top of .stack-slot3, which carries the same colour —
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
        { transform: 'translate(0%, 0%) rotate(0deg) scale(1)', boxShadow: SHADOW_REST, zIndex: 5, easing: EASE_ARC },
        // Clear of the deck and barely moving, so the descent leaves from a standstill
        // rather than snapping into a new direction.
        { transform: APEX, boxShadow: SHADOW_LIFTED, zIndex: 5, offset: 0.46, easing: 'steps(1, end)' },
        // Same pose, now behind every layer: the card drops *through* the deck to the back.
        { transform: APEX, boxShadow: SHADOW_LIFTED, zIndex: 0, offset: 0.462, easing: EASE_ARC },
        { transform: SLOT3, boxShadow: SHADOW_REST, zIndex: 0 },
      ],
      { duration: 880, fill: 'forwards' },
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

type Props = { hero: Card; volumes: number[]; onOpen: (id: string, e: MouseEvent<HTMLElement>) => void; onShuffle: () => void }

export function HeroDeck({ hero, volumes, onOpen, onShuffle }: Props) {
  const [leaving, setLeaving] = useState<{ key: number; card: Card }[]>([])
  const keyRef = useRef(0)

  const shuffle = () => {
    const key = ++keyRef.current
    setLeaving((l) => [...l, { key, card: hero }])
    onShuffle()
  }

  // The layers behind step through the volumes in order, nearest first, so the next shuffle's
  // colour is the one right behind the front card and, with three volumes, all three colours
  // show in the fan. (With two volumes this is the old pink / purple / pink alternation.)
  const behind = (n: number) => volumes[(volumes.indexOf(hero.vol) + n) % volumes.length]

  return (
    <>
      <div className="stack-wrap">
        {/* Four layers, fanned left and right rather than stepping straight down, and
            alternating colour: pink / purple / pink / purple. Rendered deepest-first so
            DOM order already matches the stacking order. */}
        <div className="stack-back stack-slot3" data-vol={behind(3)} />
        <div className="stack-back stack-slot2" data-vol={behind(2)} />
        <div className="stack-back stack-slot1" data-vol={behind(1)} />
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
      {/* The deck swaps its front card silently; say which card is now on top. */}
      <span className="sr-only" role="status" aria-live="polite">
        {hero.title}
      </span>
    </>
  )
}
