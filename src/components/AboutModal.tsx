import { Modal } from './Modal'

/**
 * DRAFT COPY — placeholder until Eugene writes the real blurb. Everything inside
 * <p> below is meant to be replaced; the layout won't change if the text gets longer.
 */
export function AboutModal({ buyUrl, pdfUrl, onClose }: { buyUrl: string; pdfUrl: string; onClose: () => void }) {
  return (
    <Modal onClose={onClose} label="About Joy Cards" className="about">
      <button type="button" className="icon-btn about-close" onClick={onClose} aria-label="Close">
        <svg width="18" height="18" viewBox="0 0 20 20">
          <path d="M4 4 L16 16 M16 4 L4 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>

      <div className="about-body">
        <h2 className="about-title">About Joy Cards</h2>

        <p>
          Joy Cards is a crowdsourced collection of tiny ways to bring joy into teaching and learning. Each card
          describes one small, specific thing an educator can try — a warm-up, a ritual, a way of starting or ending a
          class — written by the person who actually tried it.
        </p>
        <p>
          The cards are gathered and edited by Eugene Korsunskiy at the Joy Lab at Dartmouth College, and published in
          volumes. Everything here is free to use, adapt and share under a Creative Commons licence; printed copies of
          the books are available from Still North Books &amp; Bar in Hanover, New Hampshire.
        </p>
        <p>
          Have something that works in your own classroom? Suggest a card — submissions are open, and new volumes are
          built from them.
        </p>

        <div className="about-actions">
          {pdfUrl && (
            <a className="btn-outline" href={pdfUrl} download>
              Download the PDF
            </a>
          )}
          <a className="btn-outline" href={buyUrl} target="_blank" rel="noreferrer">
            Buy the books
          </a>
          <a className="btn-outline" href="https://joylab.dartmouth.edu/" target="_blank" rel="noreferrer">
            Visit the Joy Lab
          </a>
        </div>
      </div>
    </Modal>
  )
}
