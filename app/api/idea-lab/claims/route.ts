import { NextRequest, NextResponse } from 'next/server'
import { CLAIMS_PER_ASK } from '@/lib/games/idea-lab/catch-up'
import { isConceptName, isHandWritten } from '@/lib/games/idea-lab/make-idea'
import { countIdeaFinds, ideaKey, pairKey, toolKey } from '@/lib/games/idea-lab/shared-lab'
import { isToolId } from '@/lib/games/idea-lab/tools'

const NO_STORE = { 'Cache-Control': 'no-store' }

/** One claim, checked: the key of what was mixed and the idea it made, or null when it is not a claim at all. */
function asClaim(value: unknown): { key: string; name: string } | null {
  const { concept1, concept2, tool, concept, name } = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  if (!isConceptName(name)) return null
  if (isToolId(tool) && isConceptName(concept)) return { key: toolKey(tool, concept), name }
  if (isConceptName(concept1) && isConceptName(concept2)) return { key: pairKey(concept1, concept2), name }
  return null
}

/**
 * A player has come back holding ideas the lab was never told about, usually because their page was
 * left open through an update. This counts them among each idea's finders in one go and answers with
 * their place for each: 1 is the first. An idea is left out when there is nothing to say about it.
 *
 * `places` is null only when the shared lab is not answering, so the browser can ask again another time.
 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null)
  const given: unknown = typeof body === 'object' && body !== null ? (body as { claims?: unknown }).claims : null

  if (!Array.isArray(given) || given.length === 0 || given.length > CLAIMS_PER_ASK) {
    return NextResponse.json({ error: 'A short list of ideas and how each was made is required' }, { status: 400, headers: NO_STORE })
  }
  const claims = given.map(asClaim)
  if (claims.some(claim => claim === null)) {
    return NextResponse.json({ error: 'A short list of ideas and how each was made is required' }, { status: 400, headers: NO_STORE })
  }

  // Only an idea the shared lab made has finders to count; the hand-written ones are everyone's
  const madeUp = claims.filter((claim): claim is { key: string; name: string } => claim !== null && !isHandWritten(claim.name))
  const counted = await countIdeaFinds(madeUp)
  if (counted === null) return NextResponse.json({ places: null }, { headers: NO_STORE })

  const places = Object.fromEntries(madeUp.flatMap((claim) => {
    const place = counted.get(ideaKey(claim.name))
    return place ? [[claim.name, place]] : []
  }))
  return NextResponse.json({ places }, { headers: NO_STORE })
}
