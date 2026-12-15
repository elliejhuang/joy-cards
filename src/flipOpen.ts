/**
 * "Flip open": the clicked card turns edge-on while travelling toward the dialog,
 * then the dialog turns the rest of the way in from edge-on. The two halves meet
 * at 90°, where neither face is visible, so the swap is seamless.
 *
 * Returns a cleanup that cancels everything (safe to call at any point).
 */

// `perspective()` comes AFTER the translate in every keyframe below, on purpose. As a
// transform *function* it takes its vanishing point from whatever the element's box has
// been moved to, so a card that travels sideways is still viewed head-on and goes truly
// edge-on at 90°. With perspective first, the vanishing point stays at the untranslated
// centre and a card in the left or right grid column projects as a wide, visibly skewed
// quad at 90° instead of a sliver — the "frozen half-flipped card" ghost. The middle
// column looked fine only because its sideways travel is near zero.
const PERSPECTIVE = 'perspective(1600px)'
const HALF = 230 // ms per half; ~460ms total for an occasional, delightful action
// The two halves together form an ease-in-out: accelerate into edge-on, decelerate out of it.
const EASE_INTO_EDGE = 'cubic-bezier(0.55, 0, 0.85, 0.35)'
const EASE_OUT_OF_EDGE = 'cubic-bezier(0.15, 0.65, 0.3, 1)'

export function flipOpen(origin: HTMLElement, dialog: HTMLElement): () => void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}

  dialog.style.animation = 'none' // replaces the default pop-in
  const o = origin.getBoundingClientRect()
  const f = dialog.getBoundingClientRect() // visual rect, includes any fit-to-screen scale

  const dx = f.left + f.width / 2 - (o.left + o.width / 2)
  const dy = f.top + f.height / 2 - (o.top + o.height / 2)

  // Halfway point, expressed relative to each element's own box. Every keyframe uses the
  // same list of transform functions (translate, scale, perspective, rotateY) so the
  // browser interpolates them one by one instead of falling back to matrix decomposition,
  // which mangles perspective and was the other half of the ghosting.
  const rest = 'translate(0px, 0px) scale(1, 1)'
  const cloneMid = `translate(${dx / 2}px, ${dy / 2}px) scale(${(1 + f.width / o.width) / 2}, ${(1 + f.height / o.height) / 2})`
  const dialogMid = `translate(${-dx / 2}px, ${-dy / 2}px) scale(${(1 + o.width / f.width) / 2}, ${(1 + o.height / f.height) / 2})`

  // A copy of the card lifts off the page; the real one leaves an empty slot behind it.
  const clone = origin.cloneNode(true) as HTMLElement
  clone.removeAttribute('id')
  clone.setAttribute('aria-hidden', 'true')
  clone.inert = true // a copy for the animation only: never a Tab stop
  Object.assign(clone.style, {
    position: 'fixed',
    inset: 'auto', // must come before left/top: the shorthand would reset them
    left: `${o.left}px`,
    top: `${o.top}px`,
    width: `${o.width}px`,
    height: `${o.height}px`,
    margin: '0',
    zIndex: '11',
    pointerEvents: 'none',
    animation: 'none',
    transition: 'none',
    transform: 'none',
    backfaceVisibility: 'hidden',
  })
  document.body.appendChild(clone)
  const prevVisibility = origin.style.visibility
  origin.style.visibility = 'hidden'

  const out = clone.animate(
    [
      { transform: `${rest} ${PERSPECTIVE} rotateY(0deg)`, boxShadow: '0 0 0 rgb(36 9 63 / 0)' },
      { transform: `${cloneMid} ${PERSPECTIVE} rotateY(90deg)`, boxShadow: '0 30px 60px rgb(36 9 63 / 0.25)' },
    ],
    { duration: HALF, easing: EASE_INTO_EDGE, fill: 'forwards' },
  )
  const into = dialog.animate(
    [
      { transform: `${dialogMid} ${PERSPECTIVE} rotateY(-90deg)` },
      { transform: `${rest} ${PERSPECTIVE} rotateY(0deg)` },
    ],
    { duration: HALF + 60, delay: HALF, easing: EASE_OUT_OF_EDGE, fill: 'backwards' },
  )

  const restore = () => {
    clone.remove()
    origin.style.visibility = prevVisibility
  }
  out.onfinish = () => clone.remove()
  into.onfinish = restore

  return () => {
    out.cancel()
    into.cancel()
    restore()
    dialog.style.animation = ''
  }
}
