import { NextRequest, NextResponse } from 'next/server'
import { HAND_WRITTEN_NAMES } from '@/lib/games/idea-lab/concepts'
import { countIdeaFind, ideaKey } from '@/lib/games/idea-lab/shared-lab'

const MAX_CONCEPT_LENGTH = 60
const CONCEPT_PATTERN = /^[\p{L}][\p{L} '’-]*$/u
const NO_STORE = { 'Cache-Control': 'no-store' }
const HAND_WRITTEN_KEYS = new Set(HAND_WRITTEN_NAMES.map(ideaKey))

const isConceptName = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_CONCEPT_LENGTH && CONCEPT_PATTERN.test(value.trim())

/**
 * A player has just reached an idea for the first time, by mixing this pair. Answers with their place
 * among this season's finders: 1 is the first. The count says how many, never who.
 *
 * `place` is null whenever there is nothing to say: the pair does not make that idea, the idea is one
 * of the hand-written ones every player meets, or the shared lab is not answering. The game carries on
 * the same either way.
 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null)
  const { concept1, concept2, name } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>

  if (!isConceptName(concept1) || !isConceptName(concept2) || !isConceptName(name)) {
    return NextResponse.json({ error: 'Two concepts and what they made are required' }, { status: 400, headers: NO_STORE })
  }

  if (HAND_WRITTEN_KEYS.has(ideaKey(name))) {
    return NextResponse.json({ place: null }, { headers: NO_STORE })
  }

  return NextResponse.json({ place: await countIdeaFind(concept1, concept2, name) }, { headers: NO_STORE })
}
