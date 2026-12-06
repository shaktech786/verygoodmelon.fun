import { NextRequest, NextResponse } from 'next/server'
import { answersDaily, countableDays, dayKey, riddleFor } from '@/lib/games/idea-lab/daily'
import { isConceptName } from '@/lib/games/idea-lab/make-idea'
import { countDailySolve, dailySolvers } from '@/lib/games/idea-lab/shared-lab'

export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
// The same number serves every visitor for a short while, so a busy day costs the database very little
const BRIEFLY = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' }

/**
 * How many players have answered today's riddle. A count and the day it is for, never who.
 * `solvers` is null when the shared lab cannot say; the riddle works the same either way.
 */
export async function GET() {
  const day = dayKey(new Date())
  const solvers = await dailySolvers(day)
  return NextResponse.json({ day, solvers }, { headers: solvers === null ? NO_STORE : BRIEFLY })
}

/**
 * A player has just answered the day's riddle. The pair is checked against that day's riddle, so only a
 * real answer is counted, and the reply is how many players have answered now, this one included.
 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null)
  const { day, concept1, concept2 } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>

  if (typeof day !== 'string' || !countableDays(new Date()).includes(day) || !isConceptName(concept1) || !isConceptName(concept2)) {
    return NextResponse.json({ error: 'The day and the two ideas mixed are required' }, { status: 400, headers: NO_STORE })
  }

  if (!answersDaily(riddleFor(day), concept1, concept2)) {
    return NextResponse.json({ day, solvers: null }, { headers: NO_STORE })
  }

  return NextResponse.json({ day, solvers: await countDailySolve(day) }, { headers: NO_STORE })
}
