// Dev-only (break-ui): realistic worst-case cards swapped in at the data boundary, behind
// ?data=worst. Every value is a shape the sheet could really hold — the sheet has no length
// limits, and the Suggest form has no maxLength — not random noise. Never shipped: App only
// reaches this behind import.meta.env.DEV, so production builds drop it.
import type { Card } from '../types'

const LONG_URL =
  'https://docs.google.com/document/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit?usp=sharing&resourcekey=0-AbCdEfGhIjKlMnOp'
const PARA =
  'Ask every student to bring one object from home that makes them smile, then pass the objects around the circle in silence for a minute before anyone explains what theirs is.'

const worst: Partial<Card>[] = [
  // 0: long title, long multi-author byline
  {
    title: 'Collaborative Cross-Disciplinary Brainstorming Retrospective',
    author: 'Aleksandra Wiśniewska-Kowalczyk, Bartholomew Fitzgerald-Montgomery, Jo, and CJ Tebben',
  },
  // 1: long single word that can't break at a space
  { title: 'Photosynthesis-Themed Icebreakers', author: 'Dr. Maximilian Oppenheimer-Schwarzenberg III' },
  // 2: tiny title, tiny author
  { title: 'Hi', author: 'Jo' },
  // 3: Vietnamese, tall diacritics
  { title: 'Lời cảm ơn buổi sáng ạ', author: 'Nguyễn Thị Thanh Hương' },
  // 4: Japanese + emoji
  { title: 'ありがとうカード 🎉', author: '田中 さくら' },
  // 5: emoji-first, markup characters that must be escaped
  { title: '🎉 Q&A <b>Bingo</b> “Live”', author: '<i>Sam</i> & Co.' },
  // 6: missing author
  { title: 'Anonymous Idea', author: '' },
  // 7: sparse card — one short paragraph, no benefits, no tips
  { title: 'Bare Bones', instructions: ['Do it.'], benefits: [], tips: [] },
  // 8: a very long unbroken address and an email inside the text
  {
    title: 'Link Heavy',
    instructions: [`Post the form (${LONG_URL}) and ask for replies at bartholomew.fitzgerald@northwind-industries-holdings.example.com.`, PARA],
  },
  // 9: far longer than the longest real card (824 chars, 7 paragraphs)
  {
    title: 'Very Long Instructions',
    instructions: Array.from({ length: 12 }, () => PARA),
    benefits: Array.from({ length: 6 }, () => PARA),
    tips: Array.from({ length: 6 }, () => PARA),
  },
  // 10: illustration that 404s
  { title: 'Missing Drawing', image: '/illustrations/does-not-exist.svg' },
  // 11: title that is all one very long word
  { title: 'Counterintuitively-Unconventional', author: 'Eugene Korsunskiy' },
]

export function worstCase(cards: Card[]): Card[] {
  return cards.map((c, i) => (worst[i] ? { ...c, ...worst[i] } : c))
}
