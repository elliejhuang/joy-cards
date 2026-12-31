import type { ReactNode } from 'react'

/**
 * Turns web addresses inside card text into links, so nobody has to mark them up by hand
 * in cards.json — write "bit.ly/wearable-tracy" and it is clickable.
 *
 * Matches an explicit http(s):// or www. address, or a bare domain on a short list of
 * endings. The list is deliberately finite: a catch-all "word.word" would turn "e.g." and
 * "Dr.Smith" into links. Add an ending here if a card ever uses one that is missing.
 */
const URL_RE =
  /(?:https?:\/\/|www\.)[^\s<>“”"—–]+|\b(?:[a-z0-9-]+\.)+(?:com|org|net|edu|gov|io|ly|co|us|app|me|tv|fm)\b(?:\/[^\s<>“”"—–]*)?/gi

/** Sentence punctuation that belongs to the prose, not the address ("…tracy!"). */
const TRAILING = /[.,;:!?)\]'’”]+$/

export function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index ?? 0
    // An email address contains a domain, but isn't one — leave "name@school.edu" alone.
    if (start > 0 && text[start - 1] === '@') continue
    const raw = m[0]
    const shown = raw.replace(TRAILING, '')
    if (start > last) out.push(text.slice(last, start))
    out.push(
      <a key={start} href={/^https?:\/\//i.test(shown) ? shown : `https://${shown}`} target="_blank" rel="noreferrer">
        {shown}
      </a>,
    )
    // Whatever was trimmed off the end goes back into the text after the link.
    last = start + shown.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}
