import { NextRequest, NextResponse } from 'next/server'
import { BASE_CONCEPTS, HAND_WRITTEN_NAMES, findKnownResult } from '@/lib/games/idea-lab/concepts'
import { giftFrom } from '@/lib/games/idea-lab/gift'
import { isGoldInAnyWork } from '@/lib/games/idea-lab/golds'
import { findSharedIdea, ideaKey } from '@/lib/games/idea-lab/shared-lab'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
// An idea keeps its name and picture for good, so a link that is passed around is answered once
const A_DAY = { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' }

/**
 * The idea a gift link names, if it is one that can be given: an idea the game was written with, or one a
 * player has made. A link can only ever name an idea that already exists, so nothing typed into an
 * address is shown to anyone. Golds are never given: each one is found by answering its riddle. A
 * starting idea is not a gift either, since everybody has it.
 */
export async function GET(request: NextRequest) {
  const name = giftFrom(request.nextUrl.search)
  if (!name) {
    return NextResponse.json({ error: 'Which idea is being given is required' }, { status: 400, headers: NO_STORE })
  }

  if (isGoldInAnyWork(name) || BASE_CONCEPTS.some(concept => ideaKey(concept.name) === ideaKey(name))) {
    return NextResponse.json({ idea: null }, { headers: NO_STORE })
  }

  // A link spells "Self-Compassion" as "self-compassion": matched the way the shared lab matches names
  const writtenName = HAND_WRITTEN_NAMES.find(known => ideaKey(known) === ideaKey(name))
  const written = writtenName ? findKnownResult(writtenName) : undefined
  if (written) return NextResponse.json({ idea: written }, { headers: A_DAY })

  const shared = await findSharedIdea(name)
  // A made-up idea that happens to share a gold's name under other spacing is still that gold
  if (!shared || isGoldInAnyWork(shared.name)) return NextResponse.json({ idea: null }, { headers: NO_STORE })
  return NextResponse.json({ idea: shared }, { headers: A_DAY })
}
