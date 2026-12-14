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
    const ro = new ResizeObserver(update)
    ro.observe(view)
    for (const child of Array.from(view.children)) ro.observe(child)
    return () => {
      view.removeEventListener('scroll', update)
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
      <div className={className} ref={viewRef}>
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
