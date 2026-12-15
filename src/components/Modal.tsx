import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  onClose: () => void
  label: string
  className?: string
  /** True while the caller plays an exit before unmounting; fades the scrim and box out. */
  closing?: boolean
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
 *  Tab stays inside the dialog and the page behind it is inert. */
export function Modal({ onClose, label, className = '', closing = false, children }: Props) {
  const layerRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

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
        onClose()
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
  }, [onClose])

  return (
    <div className={`modal-layer${closing ? ' is-closing' : ''}`} ref={layerRef}>
      <div className="scrim" onClick={onClose} />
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
