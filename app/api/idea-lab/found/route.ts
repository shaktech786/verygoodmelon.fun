import { NextRequest, NextResponse } from 'next/server'
import { isConceptName, isHandWritten } from '@/lib/games/idea-lab/make-idea'
import { countIdeaFind, pairKey, toolKey } from '@/lib/games/idea-lab/shared-lab'
import { isToolId } from '@/lib/games/idea-lab/tools'

const NO_STORE = { 'Cache-Control': 'no-store' }

/**
 * A player has just reached an idea for the first time, by mixing a pair or by using a tool on one idea.
 * Answers with their place among this season's finders: 1 is the first. The count says how many, never who.
 *
 * `place` is null whenever there is nothing to say: that mix does not make that idea, the idea is one
 * of the hand-written ones every player meets, or the shared lab is not answering. The game carries on
 * the same either way.
 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null)
  const { concept1, concept2, tool, concept, name } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>

  const key = isToolId(tool) && isConceptName(concept)
    ? toolKey(tool, concept)
    : isConceptName(concept1) && isConceptName(concept2)
      ? pairKey(concept1, concept2)
      : null

  if (key === null || !isConceptName(name)) {
    return NextResponse.json({ error: 'What was mixed and what it made are required' }, { status: 400, headers: NO_STORE })
  }

  if (isHandWritten(name)) {
    return NextResponse.json({ place: null }, { headers: NO_STORE })
  }

  return NextResponse.json({ place: await countIdeaFind(key, name) }, { headers: NO_STORE })
}
