import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import type { Card } from '../types'
import { Illustration } from './Illustration'
import { Modal, type ModalHandle } from './Modal'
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
 * tap target that folds the text away. All three sections fold, so they look alike;
 * Instructions starts open (it's the card), the extras start closed, one tap off.
 * Keyed by card in the caller, so each card opens in that state.
 */
function Fold({ title, defaultOpen = false, children }: { title: string; defaultOpen?: boolean; children: ReactNode }) {
  const phone = usePhone()
  const [open, setOpen] = useState(defaultOpen)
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

/**
 * One card's whole face: art band, title, and the text columns. The open card renders one
 * of these; the cards either side render a quiet copy (`peek`) so the strip they sit in can
 * slide them into view.
 */
function CardFace({ card, peek = false, innerRef }: { card: Card; peek?: boolean; innerRef?: Ref<HTMLDivElement> }) {
  return (
    <div
      className="detail-inner"
      ref={innerRef}
      data-vol={card.vol}
      {...(peek ? { 'aria-hidden': true, inert: true } : {})}
    >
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
          <div className="detail-col detail-col-main">
            <Fold key={`i${card.id}`} title="Instructions" defaultOpen>
              {card.instructions.map((p, i) => (
                <p key={i}>{linkify(p)}</p>
              ))}
            </Fold>
          </div>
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
  )
}

type Props = {
  card: Card
  /** The cards either side of this one, drawn beside it so the slide has somewhere to go. */
  prev: Card
  next: Card
  onClose: () => void
  onStep: (dir: 1 | -1) => void
  /** The card element that was clicked; null when opened from the keyboard (no animation). */
  origin: HTMLElement | null
}

export function CardDetail({ card, prev, next, onClose, onStep, origin }: Props) {
  // The dialog never scrolls: if a card is taller than the window, shrink the
  // whole dialog to fit. `scale` (not `transform`) so it stacks with the pop-in animation.
  const innerRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const dialog = innerRef.current?.closest<HTMLElement>('.dialog')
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
    const dialog = innerRef.current?.closest<HTMLElement>('.dialog')
    if (!dialog || !origin) return
    // On a phone the card rises from the bottom as a sheet instead (CSS sheet-up).
    if (window.matchMedia('(max-width: 560px)').matches) return
    return flipOpen(origin, dialog)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Arrow keys and swipes move through the deck the way a pager does: the sheet itself stays
  // put, and a strip of three faces (the cards either side, then this one) slides inside it,
  // clipped by the sheet's rounded edges. The strip follows a finger 1:1 and settles with a
  // short ease-out; a swipe that doesn't get far enough springs back. No tilt, no fade.
  //
  // Left = next, right = previous, like turning pages. Vertical drags stay scrolling:
  // touch-action: pan-y hands those to the browser, and a gesture only counts as a swipe
  // once it's clearly more sideways than up-and-down.
  //
  // On a phone the art band at the top is also the sheet's handle: drag it down to put the
  // card away, or up to scroll the text (touch-action: none there, so it's all ours).
  const stepRef = useRef(onStep)
  stepRef.current = onStep
  // Every way out plays the modal's exit: the X, Escape, the scrim, and the phone drag.
  const modal = useRef<ModalHandle>(null)
  const close = () => modal.current?.close()
  const stripRef = useRef<HTMLDivElement>(null)
  // Set while a slide has carried the strip all the way across and is waiting for the new
  // card to render; the layout effect below then puts the strip back at rest.
  const settleRef = useRef<(() => void) | null>(null)
  useLayoutEffect(() => {
    settleRef.current?.()
  }, [card.id])
  useEffect(() => {
    const inner = innerRef.current
    const strip = stripRef.current
    const dialog = inner?.closest<HTMLElement>('.dialog')
    if (!inner || !strip || !dialog) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const phone = window.matchMedia('(max-width: 560px)')
    const EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)'
    let id: number | null = null
    let x0 = 0
    let y0 = 0
    let t0 = 0
    let dx = 0
    let dy = 0
    let s0 = 0
    let fromHandle = false
    let mode: 'idle' | 'maybe' | 'swipe' | 'scroll' | 'drag' = 'idle'
    let busy = false

    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || busy || id !== null) return
      id = e.pointerId
      x0 = e.clientX
      y0 = e.clientY
      t0 = e.timeStamp
      dx = 0
      dy = 0
      s0 = inner.scrollTop
      fromHandle = phone.matches && !!(e.target as Element | null)?.closest?.('.detail-art')
      mode = 'maybe'
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const mx = e.clientX - x0
      const my = e.clientY - y0
      if (mode === 'maybe') {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return
        mode = Math.abs(mx) > Math.abs(my) * 1.2 ? 'swipe' : fromHandle ? 'drag' : 'scroll'
      }
      if (mode === 'drag') {
        // Up scrolls the text; down scrolls back to the top, then pulls the sheet down.
        inner.scrollTop = Math.max(0, s0 - my)
        dy = Math.max(0, my - s0)
        dialog.style.transform = dy ? `translateY(${dy}px)` : ''
        return
      }
      if (mode !== 'swipe') return
      dx = mx
      strip.style.transform = `translateX(${dx}px)`
    }

    // Carry the strip a whole page across (or back), then step once it has landed.
    const slide = async (dir: 1 | -1, fromX = 0) => {
      if (busy) return
      if (reduce.matches) {
        stepRef.current(dir)
        return
      }
      busy = true
      const w = strip.offsetWidth
      const target = -dir * w
      strip.style.transform = ''
      const done = strip.animate(
        [{ transform: `translateX(${fromX}px)` }, { transform: `translateX(${target}px)` }],
        { duration: 300, easing: EASE, fill: 'forwards' },
      )
      await Promise.race([done.finished.catch(() => {}), new Promise((r) => setTimeout(r, 400))])
      const settle = () => {
        settleRef.current = null
        window.clearTimeout(fallback)
        strip.getAnimations().forEach((a) => a.cancel())
        strip.style.transform = ''
        inner.scrollTop = 0
        busy = false
      }
      settleRef.current = settle
      // A step that lands on the same card (a one-card list) never re-renders: don't hang.
      const fallback = window.setTimeout(() => settleRef.current?.(), 300)
      stepRef.current(dir)
    }
    const springBack = (fromX: number) => {
      strip.style.transform = ''
      if (reduce.matches || !fromX) return
      strip.animate([{ transform: `translateX(${fromX}px)` }, { transform: 'none' }], {
        duration: 320,
        easing: EASE,
      })
    }

    const up = async (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = null
      const was = mode
      mode = 'idle'
      if (was === 'drag') {
        if (!dy) return
        const fast = dy / Math.max(e.timeStamp - t0, 1) > 0.5 && dy > 40
        const from = { transform: dialog.style.transform }
        dialog.style.transform = ''
        if (e.type === 'pointerup' && (dy > 110 || fast)) {
          if (reduce.matches) return modal.current?.close()
          busy = true
          const away = dialog.animate([from, { transform: `translateY(${window.innerHeight}px)` }], {
            duration: 220,
            easing: 'cubic-bezier(0.4, 0, 1, 1)',
            fill: 'forwards',
          })
          await Promise.race([away.finished.catch(() => {}), new Promise((r) => setTimeout(r, 300))])
          modal.current?.close() // the sheet is already gone; this lets the scrim fade after it
          return
        }
        if (!reduce.matches) dialog.animate([from, { transform: 'none' }], { duration: 320, easing: EASE })
        return
      }
      if (was !== 'swipe') return
      const w = strip.offsetWidth
      const speed = Math.abs(dx) / Math.max(e.timeStamp - t0, 1) // px per ms
      const commit = e.type === 'pointerup' && (Math.abs(dx) > w * 0.25 || (speed > 0.5 && Math.abs(dx) > 30))
      if (commit) slide(dx < 0 ? 1 : -1, dx)
      else springBack(dx)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') slide(1)
      if (e.key === 'ArrowLeft') slide(-1)
    }
    window.addEventListener('keydown', onKey)
    dialog.addEventListener('pointerdown', down)
    dialog.addEventListener('pointermove', move)
    dialog.addEventListener('pointerup', up)
    dialog.addEventListener('pointercancel', up)
    return () => {
      settleRef.current = null
      window.removeEventListener('keydown', onKey)
      dialog.removeEventListener('pointerdown', down)
      dialog.removeEventListener('pointermove', move)
      dialog.removeEventListener('pointerup', up)
      dialog.removeEventListener('pointercancel', up)
    }
  }, [])

  return (
    <Modal ref={modal} onClose={onClose} label={card.title} className="detail">
      {/* Stepping with the arrow keys or a swipe swaps the card; announce which one. */}
      <span className="sr-only" role="status" aria-live="polite">
        {card.title}
      </span>
      <button className="icon-btn detail-close" onClick={close} aria-label="Close">
        <svg width="18" height="18" viewBox="0 0 20 20">
          <path d="M4 4 L16 16 M16 4 L4 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>

      <div className="detail-strip" ref={stripRef}>
        <div className="detail-peek detail-peek-prev">
          <CardFace card={prev} peek />
        </div>
        <CardFace card={card} innerRef={innerRef} />
        <div className="detail-peek detail-peek-next">
          <CardFace card={next} peek />
        </div>
      </div>
    </Modal>
  )
}
