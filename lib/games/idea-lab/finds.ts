/** The first ten players to reach an idea in a season found it early; the very first found it first. */
export const EARLY_FIND_PLACES = 10

export type FindTier = 'first' | 'early' | 'shared'

/** Null for an idea with no place: a starting idea, a hand-written one, or one found before finds were counted. */
export function findTier(place: number | undefined): FindTier | null {
  if (!place || place < 1) return null
  if (place === 1) return 'first'
  return place <= EARLY_FIND_PLACES ? 'early' : 'shared'
}

/** The short word printed on an idea's card. */
export const FIND_WORDS: Record<Exclude<FindTier, 'shared'>, string> = {
  first: 'First find',
  early: 'Early find',
}

const others = (count: number) => (count === 1 ? '1 other player' : `${count} other players`)

/** One plain sentence about where this player stands among everyone who has reached the idea. */
export function findSentence(place: number | undefined): string {
  const tier = findTier(place)
  if (!tier || !place) return ''
  if (tier === 'first') return 'Nobody had reached this idea before you.'
  if (tier === 'early') return `Only ${others(place - 1)} had reached this before you.`
  return `${others(place - 1)} had found this too.`
}

export const FIRST_MIX_SENTENCE = 'Nobody had put these two together before you.'
