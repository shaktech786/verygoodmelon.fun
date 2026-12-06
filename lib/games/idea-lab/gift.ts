import type { Concept } from './concepts'

/** The one thing a gift link carries: the idea's name. Nothing about who sent it or who opens it. */
export const GIFT_PARAM = 'gift'

/** "Quiet Intensity" travels as "quiet-intensity": only letters, hyphens and apostrophes, so the link reads cleanly. */
export const giftSlug = (name: string) => name.trim().toLowerCase().replace(/\s+/g, '-')

/** The link that hands this idea to whoever opens it. */
export function giftLink(name: string, origin: string, path: string): string {
  const url = new URL(path, origin)
  url.searchParams.set(GIFT_PARAM, giftSlug(name))
  return url.toString()
}

/** The idea a page address offers, if it offers one; null for anything that is not a short plain name. */
export function giftFrom(search: string): string | null {
  const raw = new URLSearchParams(search).get(GIFT_PARAM)
  if (!raw) return null
  const name = raw.replace(/-+/g, ' ').trim()
  return name.length > 0 && name.length <= 60 && /^[\p{L}][\p{L} '’]*$/u.test(name) ? name : null
}

export interface GiftedIdea {
  name: string
  emoji: string
  description: string
}

/** A reply from the gift route: the idea, or null when there is no such idea to give. */
export function parseGift(value: unknown): GiftedIdea | null {
  const idea: unknown = typeof value === 'object' && value !== null ? (value as { idea?: unknown }).idea : null
  if (typeof idea !== 'object' || idea === null) return null
  const { name, emoji, description } = idea as Record<string, unknown>
  if (typeof name !== 'string' || !name.trim() || typeof emoji !== 'string' || typeof description !== 'string') return null
  return { name: name.trim(), emoji: emoji || '🔮', description }
}

/** A gift, shelved: the same shape a mix would have made, marked as given. */
export const giftedConcept = ({ name, emoji, description }: GiftedIdea): Concept => ({
  id: name.toLowerCase().replace(/\s+/g, '-'),
  name,
  emoji,
  description,
  gifted: true,
})
