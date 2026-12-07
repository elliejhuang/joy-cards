import { useState, type CSSProperties, type FormEvent } from 'react'
import { Modal } from './Modal'

export type Suggestion = {
  title: string
  name: string
  instructions: string
  benefits: string
  tips: string
  email: string
}

const EMPTY: Suggestion = { title: '', name: '', instructions: '', benefits: '', tips: '', email: '' }
const STORAGE_KEY = 'joy-cards:suggestions'

/** Offered on the confirmation screen, and as a fallback route in if a send fails. */
const CONTACT_EMAIL = 'Eugene.Korsunskiy@dartmouth.edu'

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

export function SuggestModal({ onClose }: { onClose: () => void }) {
  // 1: write the card · 2: leave an email · 3: confirmation that it actually went through
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [form, setForm] = useState<Suggestion>(EMPTY)
  const set = (k: keyof Suggestion) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  const canContinue = form.title.trim() !== '' && form.instructions.trim() !== ''
  const emailOk = /^\S+@\S+\.\S+$/.test(form.email.trim())

  const next = (e: FormEvent) => {
    e.preventDefault()
    if (canContinue) setStep(2)
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!emailOk || sending) return
    setSending(true)
    const ok = await sendSuggestion(form)
    setSending(false)
    setFailed(!ok)
    setStep(3)
  }

  // Every step is the same box, the celebration included — it used to shrink to its
  // own content, which made the last screen of the flow a different object from the
  // four before it.
  return (
    <Modal onClose={onClose} label="Suggest a Joy Card" className="suggest">
      {step === 1 ? (
        <form className="suggest-form" onSubmit={next}>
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
                <input className="well well-name" placeholder="Your name" value={form.name} onChange={set('name')} />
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
                  value={form.benefits}
                  onChange={set('benefits')}
                />
              </label>
              <label className="stack">
                <span className="subhead">Pro tips</span>
                <textarea
                  className="well well-sm"
                  placeholder="Got any thoughts about possible variations, suggested timing, or any other details to keep in mind?"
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
            <button className="btn-pink" type="submit" disabled={!canContinue}>
              Next →
            </button>
          </div>
        </form>
      ) : step === 2 ? (
        <form className="suggest-form" onSubmit={submit}>
          {/* No unicorn on this step — it belongs to the celebration — so the block
              left-aligns rather than floating centred around nothing. */}
          <div className="thanks thanks-start">
            <h2 className="thanks-title">One last thing</h2>
            <p className="thanks-sub">Eugene will reach out with further details. What’s a good email to reach you at?</p>
            <input
              className="field field-email"
              type="email"
              placeholder="you@school.edu"
              aria-label="Email"
              value={form.email}
              onChange={set('email')}
              autoFocus
            />
          </div>

          <div className="suggest-foot">
            <div className="steps">
              <button type="button" className="btn-soft" onClick={() => setStep(1)}>
                ← Back
              </button>
              <Dots filled={2} />
              <span>Step 2 of 2</span>
            </div>
            <button className="btn-pink" type="submit" disabled={!emailOk || sending}>
              {sending ? 'Sending…' : 'Submit your card'}
            </button>
          </div>
        </form>
      ) : failed ? (
        <div className="suggest-form">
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
        <div className="suggest-form celebrate">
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
 * Falls once behind the celebration. Deterministic rather than random so the piece
 * positions are stable across re-renders, and purely decorative, so it's hidden from
 * assistive tech and skipped entirely under prefers-reduced-motion (handled in CSS).
 */
function Confetti() {
  const pieces = Array.from({ length: 44 }, (_, i) => {
    // Cheap hash: spreads the pieces without clustering the way i % n would.
    const h = (i * 2654435761) % 1000
    return {
      left: (i * 100) / 44 + ((h % 23) / 23) * 2.2,
      delay: ((h % 37) / 37) * 2.4,
      duration: 2.6 + ((h % 29) / 29) * 2.2,
      drift: ((h % 17) / 17) * 60 - 30,
      spin: 360 + ((h % 13) / 13) * 540,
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
              background: p.colour,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
              '--drift': `${p.drift}px`,
              '--spin': `${p.spin}deg`,
            } as CSSProperties
          }
        />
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
