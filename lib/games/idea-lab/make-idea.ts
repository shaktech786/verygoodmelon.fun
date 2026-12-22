import { GEMINI_MODEL, MINIMAL_THINKING, getGemini } from '@/lib/ai/gemini'
import type { ModelRoute } from '@/lib/ai/budget'
import { moderateSubmission, soundsLikeDistress } from '@/lib/games/community-words/moderation'
import { BASE_CONCEPTS, HAND_WRITTEN_NAMES, findKnownResult } from './concepts'
import { ideaKey } from './shared-lab'

// Concepts are short names; anything longer is not from the game and would only cost model tokens.
export const MAX_CONCEPT_LENGTH = 60
export const MAX_NAME_WORDS = 3
const MAX_DESCRIPTION_LENGTH = 160
// Letters (any script), spaces, hyphens and apostrophes: what a concept name is made of, and nothing an instruction needs.
const CONCEPT_PATTERN = /^[\p{L}][\p{L} '’-]*$/u

export function isConceptName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_CONCEPT_LENGTH && CONCEPT_PATTERN.test(value.trim())
}

function oneLine(text: string): string {
  const line = text.trim().split(/\r?\n/)[0].trim()
  if (line.length <= MAX_DESCRIPTION_LENGTH) return line
  const cut = line.slice(0, MAX_DESCRIPTION_LENGTH - 1)
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

/** Ideas may land somewhere hard, so what comes back is read once more before the player keeps it for good. */
export function pointsAtHarm(text: string): boolean {
  return soundsLikeDistress(text) || !moderateSubmission(text).ok
}

const HAND_WRITTEN_KEYS = new Set(HAND_WRITTEN_NAMES.map(ideaKey))

/** Whether a name is one the game already answers for by hand: a starting idea, a recipe's result or a gold. */
export const isHandWritten = (name: string) => HAND_WRITTEN_KEYS.has(ideaKey(name))

export interface MadeIdea {
  name: string
  emoji: string
  description: string
}

/**
 * Asks for one idea and reads the answer with care. Throws when nothing usable comes back: no name,
 * a name that only repeats what went in, or words that point at harm. A stand-in would be kept in a
 * player's collection for good, so the caller answers "not now" instead.
 *
 * An answer that lands on a hand-written idea is that same concept, so it keeps the idea's name and
 * emoji. Its line stays the one written for this request: the hand-written line belongs to another recipe.
 */
export async function makeIdea(route: ModelRoute, prompt: string, inputs: readonly string[]): Promise<MadeIdea> {
  const result = await (await getGemini(route)).models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: {
      temperature: 0.8,
      topP: 0.9,
      maxOutputTokens: 256,
      ...MINIMAL_THINKING,
    },
  })
  const text = result.text ?? ''

  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new Error('Invalid AI response format')
  }

  const parsed = JSON.parse(jsonMatch[0])
  const name = typeof parsed.name === 'string' ? parsed.name.trim() : ''
  const repeatsInput = inputs.some(input => ideaKey(input) === ideaKey(name))
  if (!isConceptName(name) || name.split(/\s+/).length > MAX_NAME_WORDS || repeatsInput) {
    throw new Error('No usable concept name')
  }

  const description = typeof parsed.description === 'string' && parsed.description.trim() ? oneLine(parsed.description) : ''
  // A hard idea is welcome here; words that point at harm are not, and nothing is kept for them
  if (pointsAtHarm(`${name}. ${description}`)) {
    throw new Error('Not an idea to keep')
  }

  const written = findKnownResult(name)
  if (written) return { name: written.name, emoji: written.emoji, description: description || written.description }

  // Landing on a starting idea is landing on that idea, under the name and picture every player knows it by
  const starting = BASE_CONCEPTS.find(concept => ideaKey(concept.name) === ideaKey(name))
  if (starting) return { name: starting.name, emoji: starting.emoji, description: description || 'An idea that is easier to feel than to say.' }

  return {
    name,
    emoji: typeof parsed.emoji === 'string' && parsed.emoji.trim() ? [...parsed.emoji.trim()].slice(0, 4).join('') : '🔮',
    description: description || 'An idea that is easier to feel than to say.',
  }
}
