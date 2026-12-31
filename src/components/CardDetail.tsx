import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type Ref } from 'react'
import type { Card } from '../types'
import { Illustration } from './Illustration'
import { Modal, type ModalHandle } from './Modal'
import { ScrollArea } from './ScrollArea'
import { flipOpen } from '../flipOpen'
import { linkify } from '../linkify'
import { SHEET_QUERY, STACKED_QUERY } from '../phone'

/** True on a phone-width screen. Same breakpoint as the phone rules in styles.css. */
function usePhone() {
  const q = SHEET_QUERY
  const [phone, setPhone] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setPhone(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return phone
}

/** A card section on desktop: its heading and text. (On a phone the text is in tabs.) */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="subhead">{title}</h3>
      {children}
    </section>
  )
}

const ALL_SECTIONS = [
  { id: 'instructions', label: 'Instructions' },
  { id: 'extras', label: 'Benefits & tips' },
] as const
type SectionId = (typeof ALL_SECTIONS)[number]['id']

/**
 * On a phone the card's text is two tabs under the title instead of folds: Instructions, and
 * Benefits & tips together (the same split as desktop's two columns). The bar stays put while
 * the text under it scrolls, and only one tab shows at a time. Instructions is open first
 * (it's the card). An underline in the deck's colour slides to the chosen tab.
 * Left and right arrows move between tabs here rather than stepping to the next card.
 */
function SectionTabs({ card, peek = false }: { card: Card; peek?: boolean }) {
  // A card with no benefits or tips has no second tab; with only one tab there is no bar.
  const SECTIONS = ALL_SECTIONS.filter((s) =>
    s.id === 'instructions' ? card.instructions.length > 0 : card.benefits.length > 0 || card.tips.length > 0,
  )
  const [tab, setTab] = useState<SectionId>(SECTIONS[0]?.id ?? 'instructions')
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const index = SECTIONS.findIndex((s) => s.id === tab)
  const paras = (text: string[]) => text.map((p, i) => <p key={i}>{linkify(p)}</p>)
  const contentOf = (id: SectionId) =>
    id === 'instructions' ? (
      paras(card.instructions)
    ) : (
      <>
        {card.benefits.length > 0 && (
          <section className="tab-section">
            <h3 className="subhead">Benefits</h3>
            {paras(card.benefits)}
          </section>
        )}
        {card.tips.length > 0 && (
          <section className="tab-section">
            <h3 className="subhead">Pro tips</h3>
            {paras(card.tips)}
          </section>
        )}
      </>
    )

  // The sheet keeps one height whichever tab is open: the height it needs for the card's
  // longest section. On the first layout all three sections are drawn on top of each other
  // (the hidden two invisible), the sheet is measured at that size and held there, and from
  // then on only the chosen section is drawn. A short section leaves space under it rather
  // than the sheet's top edge jumping down. The cards parked either side don't measure.
  // The tabs sit at the left at their own widths, so the line under the chosen one takes its
  // place and width from the tab itself.
  const [line, setLine] = useState({ '--line-x': '0px', '--line-w': '0px' })
  useLayoutEffect(() => {
    const el = tabs.current[index]
    if (el) setLine({ '--line-x': `${el.offsetLeft}px`, '--line-w': `${el.offsetWidth}px` })
  }, [index])

  const [measured, setMeasured] = useState(peek)
  const panelsRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (peek) return
    const dialog = panelsRef.current?.closest<HTMLElement>('.dialog')
    if (!dialog) return
    dialog.style.minHeight = ''
    dialog.style.minHeight = `${dialog.offsetHeight}px`
    setMeasured(true)
    return () => {
      dialog.style.minHeight = ''
    }
  }, [peek])
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.stopPropagation() // the card viewer steps cards on these keys from the window
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + SECTIONS.length) % SECTIONS.length
    setTab(SECTIONS[next].id)
    tabs.current[next]?.focus()
  }
  return (
    <>
      <div className="section-tabs" role="tablist" hidden={SECTIONS.length < 2} aria-label="Card sections" onKeyDown={onKey} style={line as CSSProperties}>
        {SECTIONS.map((s, i) => (
          <button
            key={s.id}
            ref={(el) => {
              tabs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`tab-${card.id}-${s.id}`}
            aria-selected={s.id === tab}
            aria-controls={`panel-${card.id}`}
            tabIndex={s.id === tab ? 0 : -1}
            className="section-tab"
            onClick={() => setTab(s.id)}
          >
            {s.id === 'instructions' ? (card.instructionsLabel ?? s.label) : s.label}
          </button>
        ))}
        <span className="section-tabs-line" aria-hidden="true" />
      </div>
      <ScrollArea className="detail-cols" resetKey={`${card.id}-${tab}`}>
        <div className="detail-col detail-col-main tab-panels" ref={panelsRef}>
          {SECTIONS.filter((s) => !measured || s.id === tab).map((s) => (
            <div
              key={s.id}
              className="tab-panel"
              data-hidden={s.id !== tab || undefined}
              role="tabpanel"
              id={s.id === tab ? `panel-${card.id}` : undefined}
              aria-labelledby={`tab-${card.id}-${s.id}`}
            >
              {contentOf(s.id)}
            </div>
          ))}
        </div>
      </ScrollArea>
    </>
  )
}

/**
 * One card's whole face: art band, title, and the text columns. The open card renders one
 * of these; the cards either side render a quiet copy (`peek`) so the strip they sit in can
 * slide them into view.
 */
function CardFace({ card, peek = false, innerRef }: { card: Card; peek?: boolean; innerRef?: Ref<HTMLDivElement> }) {
  const phone = usePhone()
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
          {card.author && <p className="detail-by">{card.author}</p>}
        </header>

        {phone ? (
          <SectionTabs key={card.id} card={card} peek={peek} />
        ) : (
        <ScrollArea className="detail-cols" resetKey={card.id}>
          <div className="detail-col detail-col-main">
            {card.instructions.length > 0 && (
              <Section title={card.instructionsLabel ?? 'Instructions'}>
                {card.instructions.map((p, i) => (
                  <p key={i}>{linkify(p)}</p>
                ))}
              </Section>
            )}
          </div>
          {/* A card with no benefits or tips draws no empty headings, and no empty column. */}
          {(card.benefits.length > 0 || card.tips.length > 0) && (
            <div className="detail-col detail-col-side">
              {card.benefits.length > 0 && (
                <Section title="Benefits">
                  {card.benefits.map((p, i) => (
                    <p key={i}>{linkify(p)}</p>
                  ))}
                </Section>
              )}
              {card.tips.length > 0 && (
                <Section title="Pro tips">
                  {card.tips.map((p, i) => (
                    <p key={i}>{linkify(p)}</p>
                  ))}
                </Section>
              )}
            </div>
          )}
        </ScrollArea>
        )}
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
    const phone = window.matchMedia(STACKED_QUERY)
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
    if (window.matchMedia(SHEET_QUERY).matches) return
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
    const phone = window.matchMedia(SHEET_QUERY)
    const EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)'
    let id: number | null = null
    let x0 = 0
    let y0 = 0
    let dx = 0
    let dy = 0
    let s0 = 0
    let fromHandle = false
    // Recent pointer positions, for the speed at release: a slow drag that ends in a quick
    // flick should count as a flick, which an average over the whole drag would miss.
    let trail: { t: number; x: number; y: number }[] = []
    const FLICK = 0.11 // px per ms
    const releaseSpeed = (now: number) => {
      const recent = trail.filter((p) => now - p.t <= 80)
      if (recent.length < 2) return { vx: 0, vy: 0 }
      const a = recent[0]
      const b = recent[recent.length - 1]
      const dt = Math.max(b.t - a.t, 1)
      return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt }
    }
    let mode: 'idle' | 'maybe' | 'swipe' | 'scroll' | 'drag' = 'idle'
    let busy = false

    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || busy || id !== null) return
      id = e.pointerId
      x0 = e.clientX
      y0 = e.clientY
      dx = 0
      dy = 0
      s0 = inner.scrollTop
      trail = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }]
      fromHandle = phone.matches && !!(e.target as Element | null)?.closest?.('.detail-art')
      mode = 'maybe'
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const mx = e.clientX - x0
      const my = e.clientY - y0
      trail.push({ t: e.timeStamp, x: e.clientX, y: e.clientY })
      if (trail.length > 12) trail.shift()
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
        const fast = releaseSpeed(e.timeStamp).vy > FLICK && dy > 40
        const from = { transform: dialog.style.transform }
        dialog.style.transform = ''
        if (e.type === 'pointerup' && (dy > 110 || fast)) {
          if (reduce.matches) return modal.current?.close()
          busy = true
          const away = dialog.animate([from, { transform: `translateY(${window.innerHeight}px)` }], {
            duration: 220,
            // Leaves at full speed and slows, so it carries on from the finger's flick
            // instead of pausing to pick up speed.
            easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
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
      const { vx } = releaseSpeed(e.timeStamp)
      const flick = Math.sign(vx) === Math.sign(dx) && Math.abs(vx) > FLICK && Math.abs(dx) > 30
      const commit = e.type === 'pointerup' && (Math.abs(dx) > w * 0.25 || flick)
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
