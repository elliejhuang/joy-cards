// The click sound (Ellie's favourite, public/sounds/fav-click.wav, from Design/Inspiration) on
// every button press. One listener for the whole page, so new buttons need nothing.
//
// Browsers only allow sound after the visitor has pressed something, and every sound here
// follows a press, so nothing ever plays on its own. The file is fetched on the first press
// (any press, so the first real click is not silent), not on page load.

// Buttons, and the links styled as buttons (Buy the books, the PDF list). Markbot's own
// controls (dev only) stay quiet.
const CLICKABLE = 'button, [role="button"], a.btn-glass, a.footer-buy, a.pdf-item'
const QUIET = '[class*="markbot"], [disabled], [aria-disabled="true"]'

let ctx: AudioContext | null = null
let buf: AudioBuffer | null = null
let loading: Promise<void> | null = null

function audio() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

function load() {
  loading ??= fetch('/sounds/fav-click.wav')
    .then((r) => r.arrayBuffer())
    .then((b) => audio().decodeAudioData(b))
    .then((b) => void (buf = b))
    .catch(() => {})
  return loading
}

function click() {
  const c = audio()
  const play = () => {
    if (!buf) return
    const s = c.createBufferSource()
    s.buffer = buf
    s.connect(c.destination)
    s.start()
  }
  if (buf) play()
  else load().then(play)
}

const isButton = (t: EventTarget | null) => {
  const el = t instanceof Element ? t.closest(CLICKABLE) : null
  return !!el && !el.closest(QUIET)
}

// Pointer presses click on the way down, like a real button; keyboard presses on activation.
document.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button === 0 && isButton(e.target)) click()
    else load()
  },
  { capture: true, passive: true },
)
document.addEventListener(
  'keydown',
  (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && isButton(e.target)) click()
  },
  { capture: true },
)
