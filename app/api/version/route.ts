import { NextResponse } from 'next/server'
import { liveBuild } from '@/lib/build'

export const dynamic = 'force-dynamic'

/**
 * Which build of the site is live right now. A page that has been open a long while asks this when it
 * comes back into view, so it can offer a reload after an update. It takes nothing in and says nothing
 * about the visitor. `build` is empty where there is no build to name, such as a local run.
 */
export async function GET() {
  return NextResponse.json({ build: liveBuild() }, { headers: { 'Cache-Control': 'no-store' } })
}
