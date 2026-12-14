import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Card } from '../types'
import { Illustration } from './Illustration'
import { Modal } from './Modal'
import { ScrollArea } from './ScrollArea'
import { flipOpen } from '../flipOpen'
import { linkify } from '../linkify'

/** True on a phone-width screen. Same breakpoint as the phone rules in styles.css. */
function usePhone() {
  const q = '(max-width: 560px)'
  const [phone, setPhone] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setPhone(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return phone
}

/**
 * A card section. On a desktop it is a plain heading and text. On a phone the heading is a
 * tap target that folds the text away, so a card opens on Instructions alone and the
 * extras are one tap off. Keyed by card in the caller, so each card opens folded.
 */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  const phone = usePhone()
  const [open, setOpen] = useState(false)
  if (!phone)
    return (
      <section>
        <h3 className="subhead">{title}</h3>
        {children}
      </section>
    )
  return (
    <section className="fold" data-open={open}>
      <h3 className="subhead">
        <button type="button" className="fold-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          {title}
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M3 5 L7 9 L11 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </h3>
      {open && children}
    </section>
  )
}

type Props = {
  card: Card
  onClose: () => void
  onStep: (dir: 1 | -1) => void
  /** The card element that was clicked; null when opened from the keyboard (no animation). */
  origin: HTMLElement | null
}

export function CardDetail({ card, onClose, onStep, origin }: Props) {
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
      // Same gap as .modal-layer's --modal-pad, top and bottom.
      const pad = parseFloat(getComputedStyle(dialog.parentElement!).paddingTop) || 24
      const available = window.innerHeight - 2 * pad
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
          <div className="detail-no">
            Vol. {card.vol} · No. {card.no}
          </div>
          <Illustration src={card.image} className="detail-illo" />
        </div>

        <div className="detail-body">
          <header className="detail-head">
            <h2 className="detail-title">{card.title}</h2>
            <p className="detail-by">{card.author}</p>
          </header>

          <ScrollArea className="detail-cols" resetKey={card.id}>
            <section className="detail-col detail-col-main">
              <h3 className="subhead">Instructions</h3>
              {card.instructions.map((p, i) => (
                <p key={i}>{linkify(p)}</p>
              ))}
            </section>
            <div className="detail-col detail-col-side">
              <Fold key={`b${card.id}`} title="Benefits">
                {card.benefits.map((p, i) => (
                  <p key={i}>{linkify(p)}</p>
                ))}
              </Fold>
              <Fold key={`t${card.id}`} title="Pro tips">
                {card.tips.map((p, i) => (
                  <p key={i}>{linkify(p)}</p>
                ))}
              </Fold>
            </div>
          </ScrollArea>
        </div>
      </div>
    </Modal>
  )
}
