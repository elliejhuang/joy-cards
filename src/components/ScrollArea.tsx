import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'

/**
 * A scroll box with its own drawn scrollbar. macOS hides native scrollbars until you
 * scroll, which hides the fact that you can; this one is on screen whenever the content
 * overflows and gone when it doesn't. The native bar is hidden, so wheel, trackpad,
 * keyboard and touch scrolling are all the browser's own — the drawn bar only reports
 * where you are, and can be dragged or clicked like a real one.
 */
export function ScrollArea({
  className,
  resetKey,
  children,
}: {
  className: string
  /** Changing this scrolls back to the top (a new card in the same overlay). */
  resetKey: unknown
  children: ReactNode
}) {
  const viewRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLDivElement>(null)
  const [on, setOn] = useState(false)

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    view.scrollTop = 0
    const update = () => {
      const { scrollHeight, clientHeight, scrollTop } = view
      const scrollable = scrollHeight - clientHeight > 2
      setOn(scrollable)
      // A fade at the foot of the text while there is more below it.
      if (scrollable && scrollHeight - clientHeight - scrollTop > 2) view.setAttribute('data-more', '')
      else view.removeAttribute('data-more')
      const track = trackRef.current
      const thumb = thumbRef.current
      if (!scrollable || !track || !thumb) return
      const trackH = track.clientHeight
      const thumbH = Math.max(36, (clientHeight / scrollHeight) * trackH)
      const top = (scrollTop / (scrollHeight - clientHeight)) * (trackH - thumbH)
      thumb.style.height = `${thumbH}px`
      thumb.style.transform = `translateY(${top}px)`
    }
    update()
    view.addEventListener('scroll', update, { passive: true })

    // Rubber band at either end: wheel / trackpad pushes that the content can't take pull
    // it a damped distance, and it springs back (CSS transition) once the pushing stops.
    // Trackpad momentum keeps sending wheel events after the fingers lift, so a flick that
    // runs into the end bounces too.
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let pull = 0
    let release: number | undefined
    const MAX = 30
    const onWheel = (e: WheelEvent) => {
      if (reduce.matches) return
      const range = view.scrollHeight - view.clientHeight
      if (range <= 2) return
      const atEnd = e.deltaY > 0 && view.scrollTop >= range - 1
      const atStart = e.deltaY < 0 && view.scrollTop <= 1
      if (!atEnd && !atStart) return
      // Harder to pull the further it has gone.
      const give = 1 - Math.min(Math.abs(pull) / MAX, 1)
      pull -= Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 40) * 0.3 * give
      pull = Math.max(-MAX, Math.min(MAX, pull))
      view.setAttribute('data-pulling', '')
      view.style.setProperty('--pull', `${pull}px`)
      window.clearTimeout(release)
      release = window.setTimeout(() => {
        pull = 0
        view.removeAttribute('data-pulling')
        view.style.setProperty('--pull', '0px')
      }, 110)
    }
    view.addEventListener('wheel', onWheel, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(view)
    for (const child of Array.from(view.children)) ro.observe(child)
    return () => {
      view.removeEventListener('scroll', update)
      view.removeEventListener('wheel', onWheel)
      window.clearTimeout(release)
      // A card change mid-bounce must not leave the text offset.
      view.removeAttribute('data-pulling')
      view.style.removeProperty('--pull')
      ro.disconnect()
    }
  }, [resetKey])

  // Re-run the measurement once the bar has mounted, so the thumb gets its size.
  useEffect(() => {
    if (on) viewRef.current?.dispatchEvent(new Event('scroll'))
  }, [on])

  // Drag the thumb: the content follows the pointer one-for-one along the track.
  const onThumbDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const view = viewRef.current
    const track = trackRef.current
    const thumb = thumbRef.current
    if (!view || !track || !thumb) return
    const startY = e.clientY
    const startTop = view.scrollTop
    const ratio = (view.scrollHeight - view.clientHeight) / (track.clientHeight - thumb.offsetHeight)
    try {
      thumb.setPointerCapture(e.pointerId)
    } catch {
      // No capture (e.g. a synthetic event): the drag still works while over the thumb.
    }
    thumb.dataset.dragging = ''
    const move = (ev: globalThis.PointerEvent) => {
      view.scrollTop = startTop + (ev.clientY - startY) * ratio
    }
    const up = () => {
      delete thumb.dataset.dragging
      thumb.removeEventListener('pointermove', move)
      thumb.removeEventListener('pointerup', up)
      thumb.removeEventListener('pointercancel', up)
    }
    thumb.addEventListener('pointermove', move)
    thumb.addEventListener('pointerup', up)
    thumb.addEventListener('pointercancel', up)
  }

  // Click the track above or below the thumb: page that way, like a native bar.
  const onTrackDown = (e: PointerEvent<HTMLDivElement>) => {
    const view = viewRef.current
    const thumb = thumbRef.current
    if (!view || !thumb) return
    const below = e.clientY > thumb.getBoundingClientRect().bottom
    view.scrollBy({ top: (below ? 1 : -1) * view.clientHeight * 0.85, behavior: 'smooth' })
  }

  return (
    <div className="scroll-area">
      {/* Focusable only while it actually scrolls, so keyboard users can scroll it with the
          arrow keys and Space (Safari and Firefox don't make scrollers focusable on their own). */}
      <div
        className={className}
        ref={viewRef}
        {...(on ? { tabIndex: 0, role: 'region', 'aria-label': 'Card text' } : {})}
      >
        {children}
      </div>
      {on && (
        <div className="scrollbar" ref={trackRef} onPointerDown={onTrackDown} aria-hidden="true">
          <div className="scrollbar-thumb" ref={thumbRef} onPointerDown={onThumbDown} />
        </div>
      )}
    </div>
  )
}
