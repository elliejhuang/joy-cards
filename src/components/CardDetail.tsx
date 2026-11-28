import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Card } from '../types'
import { Illustration } from './Illustration'
import { Modal } from './Modal'
import { flipOpen } from '../flipOpen'

type Props = {
  card: Card
  total: number
  onClose: () => void
  onStep: (dir: 1 | -1) => void
  /** The card element that was clicked; null when opened from the keyboard (no animation). */
  origin: HTMLElement | null
}

const pad = (n: number) => String(n).padStart(2, '0')

export function CardDetail({ card, total, onClose, onStep, origin }: Props) {
  // Arrow keys flip through the deck without closing the overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onStep(1)
      if (e.key === 'ArrowLeft') onStep(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onStep])

  // The dialog never scrolls: if a card is taller than the window, shrink the
  // whole dialog to fit. `scale` (not `transform`) so it stacks with the pop-in animation.
  const innerRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const dialog = innerRef.current?.parentElement
    if (!dialog) return
    const phone = window.matchMedia('(max-width: 860px)')
    const fit = () => {
      dialog.style.scale = ''
      if (phone.matches) return // stacked phone layout scrolls instead; scaled text would be unreadable
      const available = window.innerHeight - 48
      const natural = dialog.offsetHeight // layout height, unaffected by scale
      if (natural > available) dialog.style.scale = String(available / natural)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [card])

  // Flip open from the card that was clicked. Mount-only (after fit, so we measure the
  // final size): arrowing to the next card swaps content without re-flipping.
  useLayoutEffect(() => {
    const dialog = innerRef.current?.parentElement
    if (!dialog || !origin) return
    return flipOpen(origin, dialog)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Modal onClose={onClose} label={card.title} className="detail">
      <button className="icon-btn detail-close" onClick={onClose} aria-label="Close">
        <svg width="18" height="18" viewBox="0 0 20 20">
          <path d="M4 4 L16 16 M16 4 L4 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>

      <div className="detail-inner" ref={innerRef} data-vol={card.vol}>
        <div className="detail-art">
          <div className="eyebrow detail-no">
            NO. {pad(card.no)} / {pad(total)}
          </div>
          <Illustration src={card.image} className="detail-illo" />
          <div className="detail-vol">
            Joy Cards ✦ Vol. {card.vol}
            <span>Edited by Eugene Korsunskiy</span>
          </div>
        </div>

        <div className="detail-body">
          <header className="detail-head">
            <h2 className="detail-title">{card.title}</h2>
            <p className="detail-by">Contributed by {card.author}</p>
          </header>

          <div className="detail-cols">
            <section className="detail-col detail-col-main">
              <h3 className="eyebrow">Instructions</h3>
              {card.instructions.map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            </section>
            <div className="detail-col detail-col-side">
              <section>
                <h3 className="eyebrow">Benefits</h3>
                {card.benefits.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </section>
              <section>
                <h3 className="eyebrow">Pro tips</h3>
                {card.tips.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </section>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
