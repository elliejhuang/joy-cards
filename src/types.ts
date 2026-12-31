export type Card = {
  id: string
  vol: number
  no: number
  title: string
  author: string
  instructions: string[]
  /** Heading for the first column when it isn't "Instructions" (the limerick card's "Byline"). */
  instructionsLabel?: string
  benefits: string[]
  tips: string[]
  image: string
}
