import { useState, type FormEvent } from 'react'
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

/**
 * No backend yet: submissions are kept in this browser's localStorage
 * (and logged) so the flow is testable end to end.
 */
function saveSuggestion(s: Suggestion) {
  const prev = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as unknown[]
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...prev, { ...s, submittedAt: new Date().toISOString() }]))
  console.info('[joy-cards] suggestion saved locally', s)
}

export function SuggestModal({ nextNo, onClose }: { nextNo: number; onClose: () => void }) {
  const [step, setStep] = useState<1 | 2>(1)
  const [form, setForm] = useState<Suggestion>(EMPTY)
  const set = (k: keyof Suggestion) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  const canContinue = form.title.trim() !== '' && form.instructions.trim() !== ''
  const emailOk = /^\S+@\S+\.\S+$/.test(form.email.trim())

  const next = (e: FormEvent) => {
    e.preventDefault()
    if (canContinue) setStep(2)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!emailOk) return
    saveSuggestion(form)
    onClose()
  }

  return (
    <Modal onClose={onClose} label="Suggest a Joy Card" className="suggest">
      {step === 1 ? (
        <form className="suggest-form" onSubmit={next}>
          <div className="suggest-head">
            <div className="suggest-head-main">
              <div className="eyebrow eyebrow-wide">NO. {nextNo}</div>
              <input
                className="field field-title"
                placeholder="Name your card"
                aria-label="Card name"
                value={form.title}
                onChange={set('title')}
                autoFocus
              />
              <label className="byline">
                Contributed by
                <input className="well well-name" placeholder="Your name" value={form.name} onChange={set('name')} />
              </label>
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              ×
            </button>
          </div>

          <hr className="rule" />

          <div className="suggest-fields">
            <label className="stack stack-main">
              <span className="eyebrow">Instructions</span>
              <textarea
                className="well well-lg"
                placeholder="What do you do, step by step? Keep it short and specific."
                value={form.instructions}
                onChange={set('instructions')}
              />
            </label>
            <div className="stack stack-side">
              <label className="stack">
                <span className="eyebrow">Benefits</span>
                <textarea className="well well-sm" placeholder="Why does it help?" value={form.benefits} onChange={set('benefits')} />
              </label>
              <label className="stack stack-gap">
                <span className="eyebrow">Pro tips</span>
                <textarea
                  className="well well-sm"
                  placeholder="Variations or things to watch for"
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
      ) : (
        <form className="suggest-form" onSubmit={submit}>
          <div className="thanks">
            <Unicorn />
            <h2 className="thanks-title">Thank you for submitting!</h2>
            <p className="thanks-sub">Eugene will reach out with further details. What's a good email to reach you at?</p>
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
            <button className="btn-pink" type="submit" disabled={!emailOk}>
              Submit your card
            </button>
          </div>
        </form>
      )}
    </Modal>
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
