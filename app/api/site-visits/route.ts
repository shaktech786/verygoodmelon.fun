import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createWriter } from '@/lib/supabase/writer'
import { noteDatabaseUnavailable } from '@/lib/supabase/unavailable'
import type { TablesInsert } from '@/types/database'

function isSupabaseConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
}

/** Nothing recorded: the visitor's tab tries again on its next page load. A 2xx keeps their console clean. */
function noCount(cause: unknown) {
  noteDatabaseUnavailable('Site visits', cause)
  return new NextResponse(null, { status: 204 })
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ count: 0 })
  }

  try {
    const supabase = await createClient()
    const { count, error } = await supabase
      .from('site_visits')
      .select('*', { count: 'exact', head: true })
    if (error) return noCount(error)
    return NextResponse.json({ count: count || 0 })
  } catch (error) {
    return noCount(error)
  }
}

export async function POST() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ count: 0 })
  }

  try {
    const writer = createWriter()
    if (!writer) return noCount('SUPABASE_SERVICE_ROLE_KEY is not set')
    const visitData: TablesInsert<'site_visits'> = {}
    const { error } = await writer.from('site_visits').insert(visitData)
    if (error) return noCount(error)

    const supabase = await createClient()
    const { count } = await supabase
      .from('site_visits')
      .select('*', { count: 'exact', head: true })
    return NextResponse.json({ count: count || 0 })
  } catch (error) {
    return noCount(error)
  }
}
