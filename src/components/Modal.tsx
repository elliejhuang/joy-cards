import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'

/** What a caller can do to an open modal: `close()` plays the exit, then calls onClose. */
export type ModalHandle = { close: () => void }

type Props = {
  /** Called once the exit has finished, to take the modal off the page. */
  onClose: () => void
  label: string
  className?: string
  /** For the caller's own close buttons and gestures, so they play the exit too. */
  ref?: Ref<ModalHandle>
  children: ReactNode
}

// Safari doesn't focus a button when it's clicked, so by the time a dialog opens
// document.activeElement is just <body>. Remember the last control pressed so focus can
// still go back to it on close.
let lastPressed: HTMLElement | null = null
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (e) => {
      lastPressed = (e.target as HTMLElement | null)?.closest?.('button, a') ?? null
    },
    true,
  )
}

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'

/** Scrim + centered dialog. Esc and scrim click close; body scroll is locked while open;
 *  Tab stays inside the dialog and the page behind it is inert.
 *
 *  Every way out plays a short exit first (the .is-closing animations in styles.css), and the
 *  modal leaves the page when the dialog's own exit animation ends. The durations live in the
 *  CSS only: a phone sheet slides down, reduced motion fades, a desktop box fades and shrinks. */
export function Modal({ onClose, label, className = '', ref, children }: Props) {
  const layerRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)
  const doneRef = useRef(onClose)
  doneRef.current = onClose

  const close = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
  }, [])
  useImperativeHandle(ref, () => ({ close }), [close])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!closing || !dialog) return
    // The flip-open sets animation: none inline to replace the pop-in, and inline beats the
    // stylesheet. Clear it now, while .is-closing is on, so the exit plays (not the pop-in).
    dialog.style.removeProperty('animation')
    let left = false
    const leave = () => {
      if (left) return
      left = true
      doneRef.current()
    }
    if (!dialog.getAnimations().length) return leave() // nothing to wait for
    const onEnd = (e: AnimationEvent) => {
      if (e.target === dialog) leave()
    }
    dialog.addEventListener('animationend', onEnd)
    const fallback = window.setTimeout(leave, 500) // a hidden tab may never fire animationend
    return () => {
      dialog.removeEventListener('animationend', onEnd)
      window.clearTimeout(fallback)
    }
  }, [closing])

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    const active = document.activeElement as HTMLElement | null
    const prevFocus = active && active !== document.body ? active : lastPressed
    document.body.style.overflow = 'hidden'

    // Everything else in the app root (the page, the footer) can't be reached by Tab,
    // clicked through assistive tech, or read, while the dialog is open.
    const layer = layerRef.current
    const inerted: HTMLElement[] = []
    for (const el of Array.from(layer?.parentElement?.children ?? [])) {
      if (el !== layer && el instanceof HTMLElement && !el.inert) {
        el.inert = true
        inerted.push(el)
      }
    }

    // Respect autoFocus on a field inside; otherwise focus the dialog itself.
    if (!dialogRef.current?.contains(document.activeElement)) dialogRef.current?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        return
      }
      if (e.key !== 'Tab') return
      const dialog = dialogRef.current
      if (!dialog) return
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) =>
          !el.closest('[inert]') &&
          !el.hasAttribute('disabled') &&
          el.getClientRects().length > 0 &&
          getComputedStyle(el).visibility !== 'hidden',
      )
      if (!items.length) {
        e.preventDefault()
        dialog.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const at = document.activeElement
      if (e.shiftKey && (at === first || at === dialog || !dialog.contains(at))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (at === last || !dialog.contains(at))) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
      inerted.forEach((el) => (el.inert = false))
      prevFocus?.focus()
    }
  }, [close])

  return (
    <div className={`modal-layer${closing ? ' is-closing' : ''}`} ref={layerRef}>
      <div className="scrim" onClick={close} />
      <div
        ref={dialogRef}
        className={`dialog ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  )
}
