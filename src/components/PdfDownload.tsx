import { useEffect, useRef, useState } from 'react'

/**
 * Every PDF the menu offers, one line per volume.
 *
 * TODO — ASK EUGENE for the Volume 2 PDF. Until it exists Volume 2 has no `url`: it looks
 * and reads like any other line, but clicking it does nothing (an href to a missing file
 * would download a broken "PDF"). When the file arrives, drop it in public/ and add its
 * `url` here — that is the whole change. Volume 3 and an "All volumes" line go in the same
 * way when they exist.
 *
 * Volume 1 is Eugene's own PDF, open-access on Dartmouth Digital Commons
 * (digitalcommons.dartmouth.edu/facoa/4352). 21 pages.
 *
 * With a single entry the control is a plain download link; with two or more it is the
 * hover menu, in both the hero and the footer.
 */
export type Pdf = { label: string; vol: number; url?: string }

export const PDFS: Pdf[] = [
  { label: 'Volume 1', vol: 1, url: '/the-little-book-of-joy-vol-1.pdf' },
  { label: 'Volume 2', vol: 2 }, // TODO: needs Eugene's file — see above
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
 * pink / purple decks. Escape or a click elsewhere closes it.
 */
export function PdfDownload({ className, label, up }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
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
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => (hoverable() ? true : !o))}
      >
        {label}
      </button>
      {open && (
        <span className="pdf-pop-wrap">
          <span className="pdf-pop" role="menu">
            {PDFS.map((p) =>
              p.url ? (
                <a key={p.vol} className="pdf-item" role="menuitem" href={p.url} download data-vol={p.vol} onClick={() => setOpen(false)}>
                  {p.label}
                  <DownloadIcon />
                </a>
              ) : (
                <span key={p.vol} className="pdf-item" role="menuitem" aria-disabled="true" data-vol={p.vol}>
                  {p.label}
                  <DownloadIcon />
                </span>
              ),
            )}
          </span>
        </span>
      )}
    </span>
  )
}
