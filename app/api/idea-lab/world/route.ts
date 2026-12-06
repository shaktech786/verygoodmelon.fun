import { NextResponse } from 'next/server'
import { latestIdeas, worldShape } from '@/lib/games/idea-lab/shared-lab'

export const dynamic = 'force-dynamic'

const LATEST = 6
// The map changes slowly, so one answer serves every visitor for a few minutes
const A_WHILE = { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' }

/**
 * The shape of everything players have made up: how many ideas sit in each family and weight, and the
 * names of the newest few. Ideas and counts, never people. Empty when the shared lab cannot say.
 */
export async function GET() {
  const [cells, latest] = await Promise.all([worldShape(), latestIdeas(LATEST)])
  const known = cells.length > 0 || latest.length > 0
  return NextResponse.json({ cells, latest }, { headers: known ? A_WHILE : { 'Cache-Control': 'no-store' } })
}
