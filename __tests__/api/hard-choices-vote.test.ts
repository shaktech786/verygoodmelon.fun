import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const insert = vi.fn()
const from = vi.fn()
const createWriter = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from }),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => {
    createWriter(...args)
    return { from: (table: string) => ({ insert: (row: unknown) => insert(table, row) }) }
  },
}))

import { POST } from '@/app/api/hard-choices/vote/route'
import { DILEMMAS } from '@/lib/games/hard-choices/dilemmas'

const vote = async (body: unknown) => {
  const response = await POST(new Request('http://localhost/api/hard-choices/vote', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  }) as never)
  return { status: response.status, data: await response.json() }
}

describe('POST /api/hard-choices/vote', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
    insert.mockResolvedValue({ error: null })
    const counted = { eq: () => ({ eq: async () => ({ count: 3, error: null }) }) }
    from.mockReturnValue({ select: () => counted })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('records a vote with the server credentials and answers with the public counts', async () => {
    const { status, data } = await vote({ dilemmaId: DILEMMAS[0].id, choice: 'A' })

    expect(status).toBe(200)
    expect(createWriter).toHaveBeenCalledWith('https://test.supabase.co', 'service-key', {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    expect(insert).toHaveBeenCalledWith('hard_choices_votes', { dilemma_id: DILEMMAS[0].id, choice: 'A' })
    expect(data).toEqual({ success: true, results: { choiceA: 3, choiceB: 3 } })
  })

  it('records nothing and says so in the log when the server key is missing', async () => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { status, data } = await vote({ dilemmaId: DILEMMAS[0].id, choice: 'A' })

    expect(status).toBe(500)
    expect(data).toEqual({ error: 'Failed to record vote' })
    expect(insert).not.toHaveBeenCalled()
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('SUPABASE_SERVICE_ROLE_KEY'))
  })

  it('answers with the same failure when the database refuses the vote', async () => {
    insert.mockResolvedValue({ error: { message: 'refused' } })
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const { status, data } = await vote({ dilemmaId: DILEMMAS[0].id, choice: 'B' })

    expect(status).toBe(500)
    expect(data).toEqual({ error: 'Failed to record vote' })
  })

  it('turns away a dilemma id the game does not have, before touching the database', async () => {
    for (const dilemmaId of ['made-up-dilemma', 'x'.repeat(5000), 42, { id: DILEMMAS[0].id }, [DILEMMAS[0].id]]) {
      const { status } = await vote({ dilemmaId, choice: 'A' })
      expect(status).toBe(400)
    }
    expect(from).not.toHaveBeenCalled()
    expect(createWriter).not.toHaveBeenCalled()
  })

  it('turns away a choice that is neither A nor B', async () => {
    const { status } = await vote({ dilemmaId: DILEMMAS[0].id, choice: 'C' })

    expect(status).toBe(400)
    expect(from).not.toHaveBeenCalled()
    expect(createWriter).not.toHaveBeenCalled()
  })
})
