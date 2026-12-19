// Placeholder Volume 3 (36 teal cards) so the colour arrangement can be judged before the real
// data exists. Gated behind VITE_DUMMY_VOL3=1 at build time (or ?vol3=1 on the dev server), so
// a normal production build never contains these cards.
import type { Card } from '../types'

export function dummyVol3(vol1: Card[]): Card[] {
  return Array.from({ length: 36 }, (_, i) => {
    const src = vol1[i % vol1.length]
    return {
      id: `v3-dummy-${i + 1}`,
      vol: 3,
      no: i + 1,
      title: `Dummy Card ${i + 1}`,
      author: 'Volume 3 placeholder',
      instructions: src.instructions,
      benefits: src.benefits,
      tips: src.tips,
      image: src.image,
    }
  })
}
