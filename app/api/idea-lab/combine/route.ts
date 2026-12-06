import { NextRequest, NextResponse } from 'next/server'
import { GEMINI_MODEL, MINIMAL_THINKING, getGemini } from '@/lib/ai/gemini'
import { moderateSubmission, soundsLikeDistress } from '@/lib/games/community-words/moderation'
import { HAND_WRITTEN_NAMES, findKnownCombination, findKnownResult } from '@/lib/games/idea-lab/concepts'
import { buildMixPrompt } from '@/lib/games/idea-lab/mix-prompt'
import { findSharedMix, ideaKey, saveSharedMix } from '@/lib/games/idea-lab/shared-lab'

// Concepts are short names; anything longer is not from the game and would only cost model tokens.
const MAX_CONCEPT_LENGTH = 60
const MAX_DESCRIPTION_LENGTH = 160
const MAX_NAME_WORDS = 3
// Letters (any script), spaces, hyphens and apostrophes: what a concept name is made of, and nothing an instruction needs.
const CONCEPT_PATTERN = /^[\p{L}][\p{L} '’-]*$/u

function isConceptName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_CONCEPT_LENGTH && CONCEPT_PATTERN.test(value.trim())
}

function oneLine(text: string): string {
  const line = text.trim().split(/\r?\n/)[0].trim()
  if (line.length <= MAX_DESCRIPTION_LENGTH) return line
  const cut = line.slice(0, MAX_DESCRIPTION_LENGTH - 1)
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

/** Mixes may land somewhere hard, so what comes back is read once more before the player keeps it for good. */
function pointsAtHarm(text: string): boolean {
  return soundsLikeDistress(text) || !moderateSubmission(text).ok
}

const HAND_WRITTEN_KEYS = new Set(HAND_WRITTEN_NAMES.map(ideaKey))

/**
 * Whether a pair belongs in the lab every player shares. Two different ideas, each a short name with
 * nothing harmful in it, do; anything else is still mixed, only never kept or handed to anyone else.
 */
function isShareable(first: string, second: string): boolean {
  const short = (name: string) => name.trim().split(/\s+/).length <= MAX_NAME_WORDS + 1
  return ideaKey(first) !== ideaKey(second) && short(first) && short(second) && !pointsAtHarm(`${first}. ${second}`)
}

export async function POST(request: NextRequest) {
  try {
    const { concept1, concept2 } = await request.json()

    if (!isConceptName(concept1) || !isConceptName(concept2)) {
      return NextResponse.json(
        { error: 'Two concepts are required' },
        { status: 400 }
      )
    }

    // Check known combinations first
    const known = findKnownCombination(concept1, concept2)
    if (known) {
      return NextResponse.json(known)
    }

    // A pair someone has already mixed makes the same idea for everyone
    const shareable = isShareable(concept1, concept2)
    if (shareable) {
      const shared = await findSharedMix(concept1, concept2)
      if (shared) return NextResponse.json(shared)
    }

    // Use AI for unknown combinations
    const prompt = buildMixPrompt(concept1, concept2)

    const result = await getGemini().models.generateContent({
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

    // Parse JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      throw new Error('Invalid AI response format')
    }

    const parsed = JSON.parse(jsonMatch[0])
    const name = typeof parsed.name === 'string' ? parsed.name.trim() : ''
    const repeatsInput = [concept1, concept2].some(input => input.trim().toLowerCase() === name.toLowerCase())
    if (!isConceptName(name) || name.split(/\s+/).length > MAX_NAME_WORDS || repeatsInput) {
      throw new Error('Combination has no usable concept name')
    }

    const description = typeof parsed.description === 'string' && parsed.description.trim() ? oneLine(parsed.description) : ''
    // A hard idea is welcome here; words that point at harm are not, and nothing is kept for them
    if (pointsAtHarm(`${name}. ${description}`)) {
      throw new Error('Combination is not one to keep')
    }

    // A mix that lands on a hand-written idea is that same concept, so it keeps the idea's name and emoji.
    // Its line stays the one written for this pair: the hand-written line belongs to another recipe.
    const written = findKnownResult(name)
    const made = written
      ? { name: written.name, emoji: written.emoji, description: description || written.description }
      : {
          name,
          emoji: typeof parsed.emoji === 'string' && parsed.emoji.trim() ? [...parsed.emoji.trim()].slice(0, 4).join('') : '🔮',
          description: description || 'An idea that is easier to feel than to say.',
        }

    // Kept for everyone who mixes this pair after. If another player kept theirs a moment sooner, theirs is the answer.
    if (shareable) {
      const shared = await saveSharedMix(concept1, concept2, made, HAND_WRITTEN_KEYS.has(ideaKey(made.name)))
      if (shared) return NextResponse.json(shared)
    }

    return NextResponse.json(made)

  } catch (error) {
    console.error('Idea Lab combine error:', error)

    // A stand-in concept would be saved in the player's collection for good,
    // so the game is told to ask again later instead.
    return NextResponse.json(
      { error: 'Combination unavailable' },
      { status: 503 }
    )
  }
}
