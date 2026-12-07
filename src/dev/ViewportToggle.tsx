import { useEffect, useState, type CSSProperties } from 'react'

/**
 * Dev-only viewport switcher: view the site at phone width without leaving the browser.
 *
 * The framed mode is a REAL iframe, not a width-constrained div, because media queries
 * answer to the viewport and not to a container — `@media (max-width: 860px)` would never
 * fire inside a 390px-wide div on a 1440px screen. The frame loads the same page with
 * `?ds-preview=1`, which DevTools reads to avoid mounting itself (and Agentation) inside
 * the frame, so the tooling never nests.
 *
 * Caveat worth knowing: `@media (hover: hover)` and `(pointer: fine)` still match inside
 * the frame, because the host machine still has a mouse. Width-based styles are faithful;
 * hover-based ones are not. Use a real device for those.
 */

const PHONE = { w: 390, h: 844 }
const KEY = 'joy-cards:dev-viewport'

type Mode = 'web' | 'mobile'

export function ViewportToggle() {
  const [mode, setMode] = useState<Mode>(() =>
    (localStorage.getItem(KEY) as Mode | null) === 'mobile' ? 'mobile' : 'web',
  )

  useEffect(() => {
    localStorage.setItem(KEY, mode)
  }, [mode])

  // Esc leaves the frame, matching the rest of the site's dismiss behaviour.
  useEffect(() => {
    if (mode !== 'mobile') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMode('web')
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [mode])

  // Same page, minus the dev tooling, so the frame renders the site as a visitor gets it.
  const src = `${location.pathname}?ds-preview=1${location.hash}`

  return (
    <>
      {mode === 'mobile' && (
        <div style={backdrop}>
          <div style={frameWrap}>
            <iframe
              key={src}
              src={src}
              title="Mobile preview"
              style={{
                width: PHONE.w,
                height: PHONE.h,
                maxHeight: 'calc(100vh - 140px)',
                border: 0,
                borderRadius: 28,
                background: '#fff',
                boxShadow: '0 24px 60px rgba(0,0,0,.45)',
              }}
            />
            <div style={caption}>
              {PHONE.w} × {PHONE.h} · Esc to exit
            </div>
          </div>
        </div>
      )}

      <div style={bar} data-dev-viewport-toggle>
        {(['web', 'mobile'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            style={{ ...tab, ...(mode === m ? tabOn : null) }}
          >
            {m === 'web' ? 'Web' : 'Mobile'}
          </button>
        ))}
      </div>
    </>
  )
}

// Inline styles on purpose: this is a dev tool and must not depend on, or leak into,
// the site's own stylesheet.
const bar: CSSProperties = {
  position: 'fixed',
  bottom: 20,
  left: 20,
  zIndex: 2147483646,
  display: 'flex',
  gap: 2,
  padding: 3,
  borderRadius: 999,
  background: 'rgba(22,22,24,.92)',
  boxShadow: '0 6px 20px rgba(0,0,0,.3)',
  font: '500 12px/1 ui-sans-serif, system-ui, sans-serif',
  backdropFilter: 'blur(8px)',
}

const tab: CSSProperties = {
  appearance: 'none',
  border: 0,
  cursor: 'pointer',
  padding: '7px 12px',
  borderRadius: 999,
  background: 'transparent',
  color: 'rgba(255,255,255,.6)',
  font: 'inherit',
}

const tabOn: CSSProperties = { background: '#fff', color: '#161618' }

const backdrop: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 2147483645,
  display: 'grid',
  placeItems: 'center',
  background: '#1b1b1f',
}

const frameWrap: CSSProperties = { display: 'grid', justifyItems: 'center', gap: 14 }

const caption: CSSProperties = {
  color: 'rgba(255,255,255,.5)',
  font: '500 12px/1 ui-sans-serif, system-ui, sans-serif',
}
