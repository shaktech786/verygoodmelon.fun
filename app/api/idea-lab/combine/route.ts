import { NextRequest, NextResponse } from 'next/server'
import { findKnownCombination } from '@/lib/games/idea-lab/concepts'
import { MAX_NAME_WORDS, isConceptName, isHandWritten, makeIdea, pointsAtHarm } from '@/lib/games/idea-lab/make-idea'
import { buildMixPrompt } from '@/lib/games/idea-lab/mix-prompt'
import { findSharedMix, ideaKey, pairKey, saveSharedMix } from '@/lib/games/idea-lab/shared-lab'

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
    const key = pairKey(concept1, concept2)
    if (shareable) {
      const shared = await findSharedMix(key)
      if (shared) return NextResponse.json(shared)
    }

    const made = await makeIdea('idea-lab-combine', buildMixPrompt(concept1, concept2), [concept1, concept2])

    // Kept for everyone who mixes this pair after. If another player kept theirs a moment sooner, theirs is the answer.
    if (shareable) {
      const shared = await saveSharedMix(key, [concept1, concept2], made, isHandWritten(made.name))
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
