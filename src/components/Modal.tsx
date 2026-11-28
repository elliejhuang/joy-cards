import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  onClose: () => void
  label: string
  className?: string
  children: ReactNode
}

/** Scrim + centered dialog. Esc and scrim click close; body scroll is locked while open. */
export function Modal({ onClose, label, className = '', children }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    const prevFocus = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    // Respect autoFocus on a field inside; otherwise focus the dialog itself.
    if (!dialogRef.current?.contains(document.activeElement)) dialogRef.current?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
      prevFocus?.focus()
    }
  }, [onClose])

  return (
    <div className="modal-layer">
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
