import { NextRequest, NextResponse } from 'next/server'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import type { Database, TablesInsert } from '@/types/database'
import { DILEMMAS } from '@/lib/games/hard-choices/dilemmas'

const DILEMMA_IDS = new Set(DILEMMAS.map((dilemma) => dilemma.id))

/** The browser's key cannot write votes, so only a request checked here is counted. */
function voteWriter() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createSupabaseClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

const recordFailed = () => NextResponse.json({ error: 'Failed to record vote' }, { status: 500 })

export async function POST(request: NextRequest) {
  try {
    const { dilemmaId, choice } = await request.json()

    if (!dilemmaId || !choice) {
      return NextResponse.json(
        { error: 'Missing dilemmaId or choice' },
        { status: 400 }
      )
    }

    if (typeof dilemmaId !== 'string' || !DILEMMA_IDS.has(dilemmaId)) {
      return NextResponse.json(
        { error: 'Unknown dilemma' },
        { status: 400 }
      )
    }

    if (!['A', 'B'].includes(choice)) {
      return NextResponse.json(
        { error: 'Invalid choice. Must be A or B' },
        { status: 400 }
      )
    }

    const writer = voteWriter()
    if (!writer) {
      console.error('Cannot record votes: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set')
      return recordFailed()
    }

    // Insert the vote
    const voteData: TablesInsert<'hard_choices_votes'> = {
      dilemma_id: dilemmaId,
      choice: choice as 'A' | 'B'
    }

    const { error: insertError } = await writer
      .from('hard_choices_votes')
      .insert(voteData)

    if (insertError) {
      console.error('Error inserting vote:', insertError)
      return recordFailed()
    }

    // Get updated vote counts
    const supabase = await createClient()
    const { count: countA, error: errorA } = await supabase
      .from('hard_choices_votes')
      .select('*', { count: 'exact', head: true })
      .eq('dilemma_id', dilemmaId)
      .eq('choice', 'A')

    const { count: countB, error: errorB } = await supabase
      .from('hard_choices_votes')
      .select('*', { count: 'exact', head: true })
      .eq('dilemma_id', dilemmaId)
      .eq('choice', 'B')

    if (errorA || errorB) {
      console.error('Error fetching vote counts:', errorA || errorB)
      return NextResponse.json(
        { error: 'Failed to fetch vote counts' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      results: {
        choiceA: countA || 0,
        choiceB: countB || 0
      }
    })
  } catch (error) {
    console.error('Error in vote API:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
