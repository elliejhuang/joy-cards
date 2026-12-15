import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Modal } from './Modal'

export type Suggestion = {
  title: string
  name: string
  instructions: string
  benefits: string
  tips: string
  email: string
}

/** Required fields, in the order they appear on screen. */
const FIELDS = ['title', 'name', 'instructions', 'benefits', 'tips'] as const

const EMPTY: Suggestion = { title: '', name: '', instructions: '', benefits: '', tips: '', email: '' }
const STORAGE_KEY = 'joy-cards:suggestions'

/** Offered on the confirmation screen, and as a fallback route in if a send fails. */
const CONTACT_EMAIL = 'joy.lab@dartmouth.edu'

/**
 * Real card names, so the hint shows the register we're asking for rather than
 * describing it. Quoted and comma-separated; the quotes are what keep the comma inside
 * "Cheer In, Clap Out" from reading as a fourth item. Short titles on purpose — the
 * hint is set large to suit the field, so it has to earn its width.
 */
const TITLE_HINT = 'e.g. “Class Pet”, “Road Trip”, “Cheer In, Clap Out”'
/** Two examples for phone widths, where three would overflow the field and clip. */
const TITLE_HINT_SHORT = 'e.g. “Class Pet”, “Road Trip”'
/** One example for the narrowest phones, where even two run past the field's edge. */
const TITLE_HINT_MIN = 'e.g. “Class Pet”'

/** How long the sending screen plays before the result is shown, in ms. */
const SEND_MS = 1700

const ENDPOINT = import.meta.env.VITE_SHEET_ENDPOINT as string | undefined
const SECRET = import.meta.env.VITE_SHEET_SECRET as string | undefined

/** Always keep a local copy, so a submission is never lost to a failed request. */
function keepLocally(s: Suggestion, sent: boolean) {
  try {
    const prev = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as unknown[]
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...prev, { ...s, sent, submittedAt: new Date().toISOString() }]))
  } catch {
    /* private browsing, quota — not worth failing the submission over */
  }
}

/**
 * Posts to the Apps Script web app bound to the Joy Cards sheet, which appends a row
 * to its Submissions tab. See scripts/sheet-endpoint.gs for the script and setup.
 *
 * Sent as text/plain on purpose: that makes it a CORS "simple request", so the browser
 * skips the preflight OPTIONS that Apps Script cannot answer. The body is still JSON.
 */
async function sendSuggestion(s: Suggestion): Promise<boolean> {
  if (!ENDPOINT) {
    keepLocally(s, false)
    console.warn('[joy-cards] VITE_SHEET_ENDPOINT is not set — submission kept in this browser only', s)
    return false
  }
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(SECRET ? { ...s, secret: SECRET } : s),
      redirect: 'follow', // Apps Script answers with a 302 to its own result URL
    })
    const ok = res.ok && ((await res.json().catch(() => ({ ok: res.ok }))) as { ok?: boolean }).ok !== false
    keepLocally(s, ok)
    return ok
  } catch (err) {
    console.error('[joy-cards] submission failed', err)
    keepLocally(s, false)
    return false
  }
}

/** How long the exit plays before the modal leaves the page, in ms: quicker than the 240ms entrance. */
const EXIT_MS = 150

export function SuggestModal({ onClose: leave }: { onClose: () => void }) {
  // Closing plays a short exit (the scrim and box fade out) before the modal actually leaves.
  // Every way out — Escape, the scrim, the X, Done — goes through this one function.
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)
  const onClose = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(leave, still ? 0 : EXIT_MS)
  }, [leave])
  // Steps after the first fade in. The first one doesn't: the box is already popping in around it.
  const entered = useRef(false)
  useEffect(() => {
    entered.current = true
  }, [])
  const stepIn = entered.current ? ' step-in' : ''
  // 1: write the card · 2: leave an email · 3: confirmation that it actually went through
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [form, setForm] = useState<Suggestion>(EMPTY)
  const set = (k: keyof Suggestion) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  // Every field is required. Next looks disabled until they're all filled, but it is
  // aria-disabled rather than truly disabled: a real disabled button swallows the click, so
  // pressing it would say nothing. Pressing it instead shakes its head and lights up whatever
  // is empty.
  const missing = FIELDS.filter((k) => form[k].trim() === '')
  // Pink is a reaction, not a state: it flashes on the empty fields and fades back on its
  // own, so the form isn't left looking like it's in error while they go and fill it in.
  const [flash, setFlash] = useState(false)
  const [emailFlash, setEmailFlash] = useState(false)
  const [emailTried, setEmailTried] = useState(false)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const emailOk = /^\S+@\S+\.\S+$/.test(form.email.trim())
  const bad = (k: (typeof FIELDS)[number]) => flash && form[k].trim() === ''
  const focusField = (k: string) => document.querySelector<HTMLElement>(`[data-field="${k}"]`)?.focus()

  /** Pink on the empty fields for a moment, and the button shakes its head: a quick, decaying
   *  "no". The shake restarts on every press (remove class, force a reflow, add it back), so
   *  pressing twice says no twice. */
  const react = (setOn: (v: boolean) => void) => {
    setOn(true)
    timers.current.forEach(clearTimeout)
    timers.current = [window.setTimeout(() => setOn(false), 1300)]
    const btn = document.querySelector<HTMLElement>('.suggest-foot .btn-pink')
    if (!btn) return
    btn.classList.remove('shake-no')
    void btn.offsetWidth
    btn.classList.add('shake-no')
    btn.addEventListener('animationend', () => btn.classList.remove('shake-no'), { once: true })
  }

  const next = (e: FormEvent) => {
    e.preventDefault()
    if (missing.length) {
      react(setFlash)
      focusField(missing[0])
      return
    }
    setStep(2)
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sending) return
    if (!emailOk) {
      setEmailTried(true)
      react(setEmailFlash)
      focusField('email')
      return
    }
    setSending(true)
    // The sending screen plays for at least its full length, even when the request is
    // instant: an animation cut off half-way reads as a glitch, not as speed.
    const [ok] = await Promise.all([sendSuggestion(form), new Promise((r) => setTimeout(r, SEND_MS))])
    setSending(false)
    setFailed(!ok)
    setStep(3)
  }

  // Every step is the same box, the celebration included — it used to shrink to its
  // own content, which made the last screen of the flow a different object from the
  // four before it.
  return (
    <Modal onClose={onClose} label="Suggest a Joy Card" className="suggest" closing={closing}>
      {step === 1 ? (
        <form key="write" className={`suggest-form${stepIn}`} onSubmit={next}>
          <div className="suggest-head">
            <div className="suggest-head-main">
              <div className="subhead">Name your card</div>
              {/* The hint is a real element, not a ::placeholder. A placeholder is laid
                  out on the input's own 38px line box, so smaller hint text sits visibly
                  low in the field, and ::placeholder ignores line-height — there is no
                  way to re-centre it. This centres exactly. */}
              <div className="field-wrap">
                <input
                  className="field field-title"
                  aria-label="Card name"
                  data-field="title"
                  aria-invalid={bad('title')}
                  value={form.title}
                  onChange={set('title')}
                  autoFocus
                />
                {form.title === '' && (
                  <span className="field-hint" aria-hidden="true">
                    <span className="hint-long">{TITLE_HINT}</span>
                    <span className="hint-short">{TITLE_HINT_SHORT}</span>
                    <span className="hint-min">{TITLE_HINT_MIN}</span>
                  </span>
                )}
              </div>
              <label className="byline">
                <span className="byline-label">Your name</span>
                <input
                  className="well well-name"
                  placeholder="Your name"
                  data-field="name"
                  aria-invalid={bad('name')}
                  value={form.name}
                  onChange={set('name')}
                />
              </label>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <svg width="18" height="18" viewBox="0 0 20 20">
                <path d="M4 4 L16 16 M16 4 L4 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          <hr className="rule" />

          <div className="suggest-fields">
            <label className="stack stack-main">
              <span className="subhead">Instructions</span>
              <textarea
                className="well well-lg"
                placeholder="Write as if you’re making a recipe that someone can follow to recreate this activity. Make sure to include details about what supplies someone needs to have on hand in order to make this happen."
                data-field="instructions"
                aria-invalid={bad('instructions')}
                value={form.instructions}
                onChange={set('instructions')}
              />
            </label>
            <div className="stack stack-side">
              <label className="stack">
                <span className="subhead">Benefits</span>
                <textarea
                  className="well well-sm"
                  placeholder="What are some benefits to students, teachers, community, or others? Why should someone try this?"
                  data-field="benefits"
                  aria-invalid={bad('benefits')}
                  value={form.benefits}
                  onChange={set('benefits')}
                />
              </label>
              <label className="stack">
                <span className="subhead">Pro tips</span>
                <textarea
                  className="well well-sm"
                  placeholder="Got any thoughts about possible variations, suggested timing, or any other details to keep in mind?"
                  data-field="tips"
                  aria-invalid={bad('tips')}
                  value={form.tips}
                  onChange={set('tips')}
                />
              </label>
            </div>
          </div>

          <div className="suggest-foot">
            <div className="steps">
              <Dots filled={1} />
              <span>Step 1 of 2</span>
            </div>
            <button className="btn-pink btn-plain" type="submit" aria-disabled={missing.length > 0}>
              Next
              <BackArrow flip />
            </button>
          </div>
        </form>
      ) : step === 2 && sending ? (
        <Sending key="sending" className={stepIn} />
      ) : step === 2 ? (
        <form key="email" className={`suggest-form${stepIn}`} onSubmit={submit} noValidate>
          {/* No unicorn on this step — it belongs to the celebration — so the block
              left-aligns rather than floating centred around nothing. */}
          <div className="thanks thanks-start">
            <EnvelopeFlight />
            <h2 className="thanks-title">One last thing</h2>
            <p className="thanks-sub">Eugene will reach out with further details. What’s a good email to reach you at?</p>
            <input
              className="field field-email"
              type="email"
              placeholder="name@email.com"
              aria-label="Email"
              data-field="email"
              aria-invalid={emailFlash && !emailOk}
              aria-describedby={emailTried && !emailOk ? 'email-note' : undefined}
              value={form.email}
              onChange={set('email')}
              autoFocus
            />
            {/* Our own message, in place of the browser's "please include an @" bubble. */}
            {/* The line is always there, so the message arriving doesn't move anything. */}
            <p className="field-note" id="email-note" role="alert">
              {emailTried && !emailOk && <span>Please enter a valid email address, like name@email.com</span>}
            </p>

          </div>

          <div className="suggest-foot">
            <div className="steps">
              <button type="button" className="btn-back" onClick={() => setStep(1)}>
                <BackArrow />
                Back
              </button>
              <Dots filled={2} />
              <span>Step 2 of 2</span>
            </div>
            <button className="btn-pink btn-plain" type="submit" aria-disabled={!emailOk}>
              Submit
            </button>
          </div>
        </form>
      ) : failed ? (
        <div key="failed" className={`suggest-form${stepIn}`}>
          <div className="thanks">
            <Warn />
            <h2 className="thanks-title">That didn’t go through</h2>
            <p className="thanks-sub">
              Something went wrong sending <strong>“{form.title.trim()}”</strong>. Nothing was lost — it’s saved in this
              browser, so you can try again in a moment. If it keeps failing, send it to{' '}
              <a className="thanks-link" href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </div>

          <div className="suggest-foot suggest-foot-end">
            <button className="btn-soft" type="button" onClick={() => setStep(2)}>
              Try again
            </button>
            <button className="btn-pink" type="button" onClick={onClose} autoFocus>
              Done
            </button>
          </div>
        </div>
      ) : (
        /* The celebration. No footer buttons by design — the only way out is the X,
           so the screen stays a moment of arrival rather than another form step. */
        <div key="done" className={`suggest-form celebrate${stepIn}`}>
          <Confetti />
          <button type="button" className="icon-btn celebrate-close" onClick={onClose} aria-label="Close" autoFocus>
            <svg width="18" height="18" viewBox="0 0 20 20">
              <path d="M4 4 L16 16 M16 4 L4 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
          <div className="thanks">
            <Unicorn />
            <h2 className="thanks-title">Joy Card submitted!</h2>
            <p className="thanks-sub">Thank you for submitting :) Eugene will be in touch with further details.</p>
            {/* nowrap on the whole line: Eugene asked for it to hold one line, and the
                address is the part that must not break across two. */}
            <p className="thanks-fine">
              In the meantime, reach out to{' '}
              <a className="thanks-link" href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>{' '}
              with any questions.
            </p>
          </div>
        </div>
      )}
    </Modal>
  )
}

/** A thick, slightly wobbly left arrow (or, flipped, the right-pointing one on Next) — drawn with the same round, uneven stroke as the
 *  illustrations rather than a typographic ←. */
function BackArrow({ flip = false }: { flip?: boolean }) {
  // A light stroke, so the arrow reads as a pencil mark rather than a block. Back is drawn
  // a touch smaller than it used to be; Next's size is set in CSS, on the button.
  const weight = 2.25
  return (
    <svg className={flip ? 'back-arrow is-next' : 'back-arrow'} width="21" height="16" viewBox="0 0 26 20" aria-hidden="true">
      <path
        d="M23.5 10.4 C18 9.6 11.5 10.9 4.2 10 M10.6 3.4 C8.4 6 6.2 8 4.2 10 C6.4 12.2 8.6 14.6 10.8 17"
        fill="none"
        stroke="currentColor"
        strokeWidth={weight}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * The envelope, drawn once so it can be reused: pink line work on a pale fill, the same
 * round uneven stroke as the unicorn. Origin is its own centre, so a caller positions it
 * by where the middle should sit.
 */
function EnvelopeArt() {
  const pink = { fill: 'none', stroke: '#E5238C', strokeWidth: 3.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const lav = { ...pink, stroke: '#C9A7F5' }
  const body = 'M18 28 C60 24 150 27 210 23 C213 50 211 80 208 100 C150 104 70 101 20 103 C16 78 20 52 18 28 Z'
  return (
    <g transform="scale(0.8) translate(-114.5 -58.5)">
      {/* White underneath the tint, so the trail's run-up doesn't show through the envelope. */}
      <path d={body} fill="#fff" />
      <path d={body} fill="#E5238C" fillOpacity="0.1" />
      <path d={body} {...pink} />
      <path d="M20 30 C66 60 98 76 113 76 C130 75 166 58 209 26" {...pink} />
      <path d="M113 92 C106 86 104 80 108 77 C111 75 113 77 113 79 C113 77 116 75 119 77 C123 80 120 86 113 92 Z" {...pink} strokeWidth={2.4} />
      <path d="M205 4 V20 M197 12 H213" {...lav} strokeWidth={3} />
      <path d="M24 8 V17 M19.5 12.5 H28.5" {...lav} strokeWidth={2.6} />
    </g>
  )
}

/** How far in from each edge the envelope's centre sits at the start and the end: half the
 *  envelope's width, so its left edge starts flush with the text above and below it. */
const FLIGHT_INSET = 100

/**
 * The route, left to right across the whole width it has: three long, gentle curves (up, down,
 * up) starting at the very left edge, so the dotted trail begins at the edge of the form. It
 * is built from the measured width, so a wide dialog gets a long flight and a phone a short one.
 *
 * The envelope doesn't start at the left end (half of it would hang out of the box): it
 * starts where the route passes x = FLIGHT_INSET, which is `start`, as a fraction of the
 * route's length. The trail is revealed from that same fraction, so the stretch behind the
 * envelope's starting point is already drawn, hidden under it, and appears as it moves off.
 */
function flightPath(width: number) {
  const x1 = Math.max(width - FLIGHT_INSET, FLIGHT_INSET + 160)
  const curves = 2
  const step = x1 / curves
  const rise = 22
  let d = 'M0 70'
  const pts: [number, number][] = [[0, 70]]
  for (let i = 0; i < curves; i++) {
    const x = i * step
    const cy = 70 + (i % 2 === 0 ? -rise : rise)
    const c = [x + step * 0.35, cy, x + step * 0.65, cy, x + step, 70]
    d += ` C${c.map((n) => n.toFixed(1)).join(' ')}`
    // Sample the curve to find how far along the route x = FLIGHT_INSET falls.
    for (let t = 1; t <= 40; t++) {
      const u = t / 40
      const m = 1 - u
      pts.push([
        m * m * m * x + 3 * m * m * u * c[0] + 3 * m * u * u * c[2] + u * u * u * c[4],
        m * m * m * 70 + 3 * m * m * u * c[1] + 3 * m * u * u * c[3] + u * u * u * 70,
      ])
    }
  }
  let total = 0
  let atStart = -1
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (atStart < 0 && pts[i][0] >= FLIGHT_INSET) atStart = total
  }
  return { d, start: atStart / total, end: { x: x1, y: 70 } }
}

/**
 * One-time flight on arriving at step 2: the envelope travels the squiggle from the left edge
 * to the right and leaves a dotted trail behind it, then stays where it lands. The trail is
 * a dotted path revealed by a solid mask drawn along the same curve, on the same easing as
 * the envelope's motion, so the dots appear exactly where it has been. Reduced motion gets
 * the envelope already at rest and no trail.
 */
function EnvelopeFlight() {
  const svg = useRef<SVGSVGElement>(null)
  const motion = useRef<SVGAnimateMotionElement>(null)
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // The flight is drawn at 1 unit = 1px, so its width is whatever the box measures.
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = svg.current
    if (!el) return
    const measure = () => setWidth(Math.round(el.clientWidth))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // begin="indefinite" + an explicit start: an inline SVG's own timeline can begin before
  // React has put it on screen, which would play the flight unseen. Started once, when the
  // first measurement lands, not again on every resize.
  const ready = width > 0
  useEffect(() => {
    if (ready) motion.current?.beginElement()
  }, [ready])

  const { d, start, end } = flightPath(width || 480)

  return (
    <svg ref={svg} className="envelope" viewBox={`0 0 ${width || 480} 140`} aria-hidden="true">
      {!ready ? null : reduce ? (
        <g transform={`translate(${end.x} ${end.y})`}>
          <EnvelopeArt />
        </g>
      ) : (
        <>
          <mask id="envelope-trail-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={width} height="140">
            <path
              className="envelope-reveal"
              style={{ '--start': 1 - start } as CSSProperties}
              d={d}
              pathLength="1"
              fill="none"
              stroke="#fff"
              strokeWidth="16"
            />
          </mask>
          <path
            d={d}
            mask="url(#envelope-trail-mask)"
            fill="none"
            stroke="#E5238C"
            strokeOpacity="0.55"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeDasharray="0.1 11"
          />
          {/* No translate of its own: animateMotion adds the path point to it, and the path
              is already in the svg's coordinates. Steady pace: it leaves at its cruising
              speed and only eases off as it lands, instead of building up to a rush. */}
          <g>
            <animateMotion
              ref={motion}
              begin="indefinite"
              dur="2.4s"
              fill="freeze"
              path={d}
              calcMode="spline"
              keyTimes="0;1"
              keyPoints={`${start};1`}
              keySplines="0.2 0.5 0.55 1"
            />
            <EnvelopeArt />
          </g>
        </>
      )}
    </svg>
  )
}

/** The route the plane flies in the sending screen: a climb, one loop, and a glide to rest. */
const PLANE_PATH =
  'M30 150 C80 150 120 130 150 100 C185 66 240 60 250 92 C258 122 214 124 212 96 C210 60 280 30 330 40 C350 44 372 44 388 34'

/**
 * The send moment: a hand-drawn paper plane takes off, loops once and glides to rest on the
 * right, drawing a dotted trail behind it, and the screen holds on "Sending…" if the network
 * is slower than the flight. It stays in view the whole time: nothing is cut off at an edge. Same pink-and-lavender line work and the same mask-revealed
 * trail as the envelope on the step before. Reduced motion gets the plane sitting at the
 * start of its route.
 */
function Sending({ className = '' }: { className?: string }) {
  const motion = useRef<SVGAnimateMotionElement>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  // The Submit button that was focused has just left the page; take focus here so Tab
  // doesn't start over from the top of the document.
  useEffect(() => {
    statusRef.current?.focus({ preventScroll: true })
  }, [])
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Not in the same breath as the first render: an SVG's animation clock only starts once it
  // has been on screen for a moment, and a beginElement() before that is ignored.
  useEffect(() => {
    const id = window.setTimeout(() => motion.current?.beginElement(), 80)
    return () => clearTimeout(id)
  }, [])
  const pink = { fill: 'none', stroke: '#E5238C', strokeWidth: 3.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const plane = (
    <g>
      <path d="M30 1 C10 -6 -10 -13 -24 -18 C-21 -10 -18 -4 -15 1 C-18 5 -21 11 -24 18 C-10 13 10 7 30 1 Z" fill="#fff" />
      <path d="M30 1 C10 -6 -10 -13 -24 -18 C-21 -10 -18 -4 -15 1 C-18 5 -21 11 -24 18 C-10 13 10 7 30 1 Z" fill="#E5238C" fillOpacity="0.1" />
      <path d="M30 1 C10 -6 -10 -13 -24 -18 C-21 -10 -18 -4 -15 1 C-18 5 -21 11 -24 18 C-10 13 10 7 30 1 Z" {...pink} />
      <path d="M30 1 C14 1 0 1 -15 1" {...pink} strokeWidth={2.4} />
      <path d="M10 -3 C2 -6 -6 -9 -13 -13" {...pink} stroke="#C9A7F5" strokeWidth={2.4} />
    </g>
  )
  return (
    <div className={`suggest-form${className}`}>
      <div className="thanks sending" role="status" tabIndex={-1} ref={statusRef}>
        <svg className="plane-stage" viewBox="0 0 420 200" aria-hidden="true">
          {reduce ? (
            <g transform="translate(60 148) rotate(-18)">{plane}</g>
          ) : (
            <>
              <mask id="plane-trail-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="420" height="200">
                <path className="plane-reveal" d={PLANE_PATH} pathLength="1" fill="none" stroke="#fff" strokeWidth="16" />
              </mask>
              <path
                d={PLANE_PATH}
                mask="url(#plane-trail-mask)"
                fill="none"
                stroke="#E5238C"
                strokeOpacity="0.55"
                strokeWidth="3.4"
                strokeLinecap="round"
                strokeDasharray="0.1 11"
              />
              <g>
                <animateMotion
                  ref={motion}
                  begin="indefinite"
                  dur="1.5s"
                  fill="freeze"
                  path={PLANE_PATH}
                  rotate="auto"
                  calcMode="spline"
                  keyTimes="0;1"
                  keyPoints="0;1"
                  keySplines="0.4 0 0.6 1"
                />
                {plane}
              </g>
            </>
          )}
        </svg>
        <h2 className="thanks-title">Sending…</h2>
      </div>
    </div>
  )
}

function Warn() {
  return (
    <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
      <circle cx="48" cy="48" r="38" fill="#E5238C" fillOpacity="0.12" />
      <path d="M48 29 V52" fill="none" stroke="#E5238C" strokeWidth="5.5" strokeLinecap="round" />
      <circle cx="48" cy="64" r="3.4" fill="#E5238C" />
    </svg>
  )
}

const CONFETTI_COLOURS = ['#E5238C', '#C9A7F5', '#7A3FD4', '#B9F0EC', '#FFC8E4', '#FFD166']

/**
 * Falls once behind the celebration and settles in a heap along the bottom edge.
 * Deterministic rather than random so the piece positions are stable across re-renders,
 * and purely decorative, so it's hidden from assistive tech and skipped entirely under
 * prefers-reduced-motion (handled in CSS).
 */
function Confetti() {
  const pieces = Array.from({ length: 64 }, (_, i) => {
    // Cheap hash: spreads the pieces without clustering the way i % n would.
    const h = (i * 2654435761) % 1000
    // A second, unrelated hash for the sideways drift, so where a piece lands doesn't line up
    // with where it started and the pieces don't gather into clumps.
    const g = (i * 40503 + 17) % 997
    return {
      left: 3 + (i * 94) / 64 + ((h % 23) / 23) * 1.4,
      delay: ((h % 37) / 37) * 1.6,
      duration: 2.2 + ((h % 29) / 29) * 1.4,
      drift: ((g % 41) / 41) * 140 - 70,
      spin: 360 + ((h % 13) / 13) * 720,
      // How high above the floor it comes to rest: a few px, so it all lies on the floor.
      rest: 1 + ((h % 19) / 19) * 5,
      // Where in its tumble it lands, so the pile isn't all lying at one angle.
      tilt: ((h % 11) / 11) * 180,
      colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
      round: i % 3 === 0,
    }
  })
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className={p.round ? 'confetti-bit is-round' : 'confetti-bit'}
          style={
            {
              left: `${p.left}%`,
              '--delay': `${p.delay}s`,
              '--dur': `${p.duration}s`,
              '--drift': `${p.drift}px`,
              '--spin': `${p.spin + p.tilt}deg`,
              '--rest': `${p.rest}px`,
            } as CSSProperties
          }
        >
          {/* Two elements on purpose: the outer one drifts sideways, the inner one falls and
              tumbles. A drift on the tumbling element would be turned by its rotation and
              push the piece up and down, instead of along the floor. */}
          <i style={{ background: p.colour }} />
        </span>
      ))}
    </div>
  )
}

function Dots({ filled }: { filled: number }) {
  return (
    <span className="dots" aria-hidden="true">
      {[1, 2].map((i) => (
        <span key={i} className={i <= filled ? 'dot on' : 'dot'} />
      ))}
    </span>
  )
}

function Unicorn() {
  const pink = { fill: 'none', stroke: '#E5238C', strokeWidth: 3.6, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const lav = { ...pink, stroke: '#C9A7F5' }
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true">
      <path d="M46 40 C34 46 40 54 30 60 C22 66 32 74 24 82 C18 88 26 96 22 104" {...lav} />
      <path d="M51 37 C42 42 47 50 38 55" {...lav} />
      <path d="M34 108 C30 84 32 56 46 40 C60 28 82 36 92 56 C98 66 96 76 86 77 C78 78 70 74 64 76 C60 86 64 98 70 108" {...pink} />
      <path d="M61 34 L82 3 L70 37" {...pink} />
      <path d="M67 25 L73.5 27 M73 16 L77 17.5" {...pink} strokeWidth={2.4} />
      <path d="M46 41 L40 26 L52 35" {...pink} />
      <path d="M68 52 Q73 45 78 52" {...pink} />
      <path d="M81 69 Q86 73 91 68" {...pink} strokeWidth={3} />
      <circle cx="91" cy="61" r="1.8" fill="#E5238C" />
      <circle cx="78" cy="61" r="4.5" fill="#E5238C" fillOpacity="0.22" />
      <path d="M100 18 V34 M92 26 H108" {...lav} strokeWidth={3} />
      <path d="M22 24 V34 M17 29 H27" {...lav} strokeWidth={2.6} />
    </svg>
  )
}
