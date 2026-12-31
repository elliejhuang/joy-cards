import { useEffect, useRef, useState } from 'react'

/**
 * Every PDF the menu offers, one line per volume.
 *
 * Each volume is a file in public/ with its `url` here. A volume without a `url` still shows
 * in the menu but does nothing when clicked (an href to a missing file would download a
 * broken "PDF"). An "All volumes" line goes in the same way if it ever exists.
 *
 * All three files are Eugene's "download version" PDFs (20 pages each). Volume 1 is also
 * open-access on Dartmouth Digital Commons (digitalcommons.dartmouth.edu/facoa/4352).
 *
 * With a single entry the control is a plain download link; with two or more it is the
 * hover menu, in both the hero and the footer.
 */
export type Pdf = { label: string; vol: number; url?: string }

export const PDFS: Pdf[] = [
  { label: 'Volume 1', vol: 1, url: '/the-little-book-of-joy-vol-1.pdf' },
  { label: 'Volume 2', vol: 2, url: '/the-little-book-of-joy-vol-2.pdf' },
  { label: 'Volume 3', vol: 3, url: '/the-little-book-of-joy-vol-3.pdf' },
]

/** Arrow dropping into a tray: the download mark. */
function DownloadIcon() {
  return (
    <svg className="pdf-icon" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="M10 3 V12 M6.2 8.6 L10 12.4 L13.8 8.6 M3.6 12.5 V15.6 A1.4 1.4 0 0 0 5 17 H15 A1.4 1.4 0 0 0 16.4 15.6 V12.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

type Props = {
  className: string
  label: string
  /** Open the menu above the button instead of below it (for the footer). */
  up?: boolean
}

/**
 * One download control for any number of volumes.
 *
 * One PDF: an ordinary link. Several: a button that opens a short list on click (touch and
 * keyboard) or on hover (mouse), with a tinted dot per volume so the list matches the
 * pink / purple / teal decks. Escape or a click elsewhere closes it.
 */
export function PdfDownload({ className, label, up }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const btn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // The list is about to hide; if focus was inside it, hand focus back to the
        // button that opened it so keyboard users don't land on <body>.
        if (root.current?.contains(document.activeElement)) btn.current?.focus()
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (PDFS.length === 0) return null
  if (PDFS.length === 1 && PDFS[0].url) {
    return (
      <a className={className} href={PDFS[0].url} download>
        {label}
      </a>
    )
  }

  // Hover only opens it for a real mouse; on touch a tap is the only way, so a stray
  // synthetic mouseenter can't open it and the tap then immediately close it again.
  const hoverable = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches

  return (
    <span
      className={up ? 'pdf-menu is-up' : 'pdf-menu'}
      ref={root}
      onMouseEnter={() => hoverable() && setOpen(true)}
      onMouseLeave={() => hoverable() && setOpen(false)}
      // Tabbing out of the whole control closes it, so a keyboard user isn't left with a
      // list hanging open behind where they've moved on to.
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      {/* With a mouse, hover has already opened it by the time the click lands, so a click
          must not toggle it shut again; on touch and keyboard the click is the only opener. */}
      <button
        ref={btn}
        type="button"
        className={className}
        aria-expanded={open}
        // A keyboard press (detail 0) always toggles; a mouse click on a hover device only opens.
        onClick={(e) => setOpen((o) => (hoverable() && e.detail !== 0 ? true : !o))}
      >
        {label}
      </button>
      <span className="pdf-pop-wrap" data-open={open}>
        <span className="pdf-pop">
          {PDFS.map((p) =>
            p.url ? (
              <a key={p.vol} className="pdf-item" href={p.url} download data-vol={p.vol} onClick={() => setOpen(false)}>
                {p.label}
                <DownloadIcon />
              </a>
            ) : (
              <span key={p.vol} className="pdf-item" aria-disabled="true" data-vol={p.vol}>
                {p.label}
                <DownloadIcon />
              </span>
            ),
          )}
        </span>
      </span>
    </span>
  )
}
