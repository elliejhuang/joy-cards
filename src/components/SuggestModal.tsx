import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Modal, type ModalHandle } from './Modal'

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

/** How long Submit spends as the circle with its turning ring before the tick, in ms. The
 *  save itself takes Google about 3s, so nothing waits for it: the tick and the thank-you
 *  screen come on this clock, and the save finishes in the background (see submit). */
const SEND_MS = 650
// How long the tick and its dots hold in the button before the thank-you screen.
const SENT_MS = 650
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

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
      // The thank-you screen shows before the save is back, so someone may close the tab
      // straight away; keepalive lets the request finish anyway.
      keepalive: true,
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

export function SuggestModal({ onClose: leave }: { onClose: () => void }) {
  // The X and Done buttons close through the modal, so they play the same exit as Escape.
  const modal = useRef<ModalHandle>(null)
  const onClose = () => modal.current?.close()
  // 1: write the card · 2: leave an email · 3: confirmation that it actually went through
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [failed, setFailed] = useState(false)
  // Every view after the first fades in, Back to step 1 included. The first one doesn't: the box
  // is already popping in around it. Decided from state, not on every render, so typing on
  // step 1 doesn't restart the fade. (Setting state while rendering is React's own pattern for
  // reacting to a change; it re-renders before anything reaches the screen.)
  const view = `${step}-${failed}`
  const [firstView] = useState(view)
  const [moved, setMoved] = useState(false)
  if (!moved && view !== firstView) setMoved(true)
  const stepIn = moved ? ' step-in' : ''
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
    // Optimistic: the save goes to Google's sheet script, which takes about 3s, and
    // almost never fails. So the button shows the tick on its own clock and the
    // thank-you screen follows, while the save finishes in the background. If it does
    // fail, whatever is showing switches to the "didn't go through" screen (the card is
    // kept in this browser either way). A failure that is already back before the tick,
    // such as being offline, goes straight there instead.
    let result: boolean | undefined
    const request = sendSuggestion(form).then((ok) => (result = ok))
    // Read through a function: TypeScript can't see the promise change `result` between awaits.
    const failedAlready = () => result === false
    const fail = () => {
      setSending(false)
      setSent(false)
      setFailed(true)
      setStep(3)
    }
    await wait(SEND_MS)
    if (failedAlready()) return fail()
    setSent(true)
    await wait(SENT_MS)
    if (failedAlready()) return fail()
    setSending(false)
    setSent(false)
    setFailed(false)
    setStep(3)
    if (!(await request)) setFailed(true)
  }

  // Every step is the same box, the celebration included — it used to shrink to its
  // own content, which made the last screen of the flow a different object from the
  // four before it.
  return (
    <Modal ref={modal} onClose={leave} label="Suggest a Joy Card" className="suggest">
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
      ) : step === 2 ? (
        <form key="email" className={`suggest-form${stepIn}`} onSubmit={submit} noValidate>
          {/* No unicorn on this step — it belongs to the celebration — so the block
              left-aligns rather than floating centred around nothing. */}
          <div className="thanks thanks-start">
            <EnvelopeOpen />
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
              readOnly={sending}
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
              <button type="button" className="btn-back" onClick={() => setStep(1)} disabled={sending}>
                <BackArrow />
                Back
              </button>
              <Dots filled={2} />
              <span>Step 2 of 2</span>
            </div>
            {/* The button keeps its box while it sends; only its visible shape draws in to a
                circle, so nothing beside it moves. */}
            <span className="send-wrap" data-state={sent ? 'sent' : sending ? 'sending' : undefined}>
              <button
                className="btn-pink btn-plain btn-send"
                type="submit"
                aria-disabled={!emailOk}
                aria-busy={sending}
              >
                <span className="send-label">Submit</span>
                <span className="send-icon" aria-hidden="true">
                  <SendEnvelope />
                  <SendTick />
                </span>
              </button>
              <SendRing />
              <span className="send-burst" aria-hidden="true">
                {BURST.map((d, i) => (
                  <i key={i} style={d} />
                ))}
              </span>
            </span>
            <span className="sr-only" role="status">
              {sent ? 'Sent' : sending ? 'Sending your card…' : ''}
            </span>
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

/** A small drawn envelope, the same pencil line as the Back and Next arrows. */
function SendEnvelope() {
  return (
    <svg className="send-envelope" width="22" height="18" viewBox="0 0 22 18" aria-hidden="true">
      <path
        d="M2.6 3.4 C8.4 3 13.6 3.1 19.4 3.3 C19.6 7.4 19.5 10.8 19.3 14.4 C13.6 14.7 8.4 14.6 2.7 14.3 C2.5 10.9 2.4 7.1 2.6 3.4 Z M2.9 3.8 C5.8 6.6 8.4 8.6 11 9.9 C13.7 8.5 16.4 6.4 19.1 3.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** The ring round the outside of the circle while it sends: a pale track and a pink quarter. */
function SendRing() {
  return (
    <svg className="send-ring" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="29.5" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <circle
        cx="32"
        cy="32"
        r="29.5"
        pathLength="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="0.25 1"
      />
    </svg>
  )
}

/** The tick, in the same pencil line as the Back and Next arrows. It draws itself in. */
function SendTick() {
  return (
    <svg className="send-check" width="22" height="22" viewBox="0 0 26 26" aria-hidden="true">
      <path
        d="M6.8 13.8 C8.6 15.2 9.9 16.6 11.1 18.3 C13.5 14 16.4 10.3 19.8 7.4"
        pathLength="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Step 2's envelope: it sits at the left above the heading, its flap flips open, and a small
 * letter pops up out of it and stays there. Drawn in the same pink line work as the unicorn.
 *
 * The flap is two shapes: the closed one, in front of the letter, folds flat (first half of
 * the hinge), then the open one, behind the letter, unfolds upward (second half). One shape
 * can't do it, because the flap has to pass from in front of the letter to behind it.
 *
 * Every piece is drawn in its finished pose and animated *from* the start, so with reduced
 * motion (no animation at all) the envelope simply sits there open, letter out.
 */
function EnvelopeOpen() {
  const pink = { stroke: '#E5238C', strokeWidth: 3.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const lav = { fill: 'none', stroke: '#C9A7F5', strokeWidth: 3, strokeLinecap: 'round' } as const
  const back = 'M12 60 C60 58 120 61 168 59 C170 86 169 114 167 140 C120 142 60 141 13 141 C11 114 13 86 12 60 Z'
  const pocket = 'M12 60 C40 76 66 92 90 106 C114 92 140 76 168 59 C170 86 169 114 167 140 C120 142 60 141 13 141 C11 114 13 86 12 60 Z'
  const flap = 'M12 60 C40 76 66 92 90 106 C114 92 140 76 168 59 C120 61 60 58 12 60 Z'
  return (
    <svg className="envelope" viewBox="0 0 180 150" aria-hidden="true">
      <defs>
        <clipPath id="letter-clip">
          <rect x="0" y="0" width="180" height="138" />
        </clipPath>
      </defs>
      <g className="env-in">
        <path d={back} fill="#fff" />
        <path d={back} fill="#E5238C" fillOpacity="0.1" />
        <path d={back} fill="none" {...pink} />
        <g className="env-flap-open">
          <path d={flap} fill="#fff" />
          <path d={flap} fill="#E5238C" fillOpacity="0.14" />
          <path d={flap} fill="none" {...pink} />
        </g>
        <g clipPath="url(#letter-clip)">
          <g className="env-letter">
            <rect x="46" y="10" width="88" height="110" rx="6" fill="#fff" {...pink} strokeWidth={3} />
            <path d="M60 32 H116 M60 47 H120 M60 62 H100" {...lav} />
            <path
              transform="translate(0 -14)"
              d="M90 104 C84 99 82 94 85 91.5 C87.5 89.5 90 91 90 93 C90 91 92.5 89.5 95 91.5 C98 94 96 99 90 104 Z"
              fill="#FFC8E4"
              {...pink}
              strokeWidth={2.4}
            />
          </g>
        </g>
        <path d={pocket} fill="#fff" />
        <path d={pocket} fill="#E5238C" fillOpacity="0.1" />
        <path d={pocket} fill="none" {...pink} />
        <g className="env-flap-closed">
          <path d={flap} fill="#fff" />
          <path d={flap} fill="#E5238C" fillOpacity="0.14" />
          <path d={flap} fill="none" {...pink} />
        </g>
      </g>
    </svg>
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

/** The dots that pop out round the tick: eight, evenly round the circle with a little
 *  wobble in angle and distance, in the confetti colours. Each flies from the circle's
 *  ring (--x0, --y0) to a little way out (--x1, --y1). */
const BURST: CSSProperties[] = Array.from({ length: 8 }, (_, i) => {
  const a = ((i * 45 + (i % 2 ? 12 : -6)) * Math.PI) / 180
  const far = 48 + (i % 3) * 6
  return {
    background: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
    '--x0': `${Math.cos(a) * 32}px`,
    '--y0': `${Math.sin(a) * 32}px`,
    '--x1': `${Math.cos(a) * far}px`,
    '--y1': `${Math.sin(a) * far}px`,
  } as CSSProperties
})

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
      // Extra turn, so the pieces aren't all at one angle as they fall away.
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
