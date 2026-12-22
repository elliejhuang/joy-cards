import { useEffect, useRef, useState, type CSSProperties } from 'react'

/**
 * The source illustrations are single-colour black SVGs. Using them as a CSS mask
 * lets us paint them in the card pink without editing the files.
 *
 * A CSS mask can't use `loading="lazy"`, so grid tiles ask for `lazy`: the file is only
 * requested once the tile is within a screen or so of the viewport, instead of all 70-odd
 * illustrations (several MB) at once on first load. The tile keeps its size meanwhile, so
 * nothing moves when the drawing fills in.
 */
export function Illustration({ src, className = '', lazy = false }: { src: string; className?: string; lazy?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [near, setNear] = useState(!lazy || typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (near) return
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: '600px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [near])

  const mask = near ? `url("${src}")` : undefined
  // The same drawing with ~10% heavier lines, for layouts that ask for it in CSS via
  // var(--illo-bold) (the sideways-phone tiles). Generated at build time.
  const bold = near ? `url("${src.replace('/illustrations/', '/illustrations-bold/')}")` : undefined
  return (
    <span
      ref={ref}
      className={`illo ${className}`}
      style={{ maskImage: mask, WebkitMaskImage: mask, '--illo-bold': bold } as CSSProperties}
      aria-hidden="true"
    />
  )
}
