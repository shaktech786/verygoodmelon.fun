import { describe, it, expect, vi, beforeEach } from 'vitest'

const insert = vi.fn()
const from = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from }),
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
    insert.mockReset()
    insert.mockResolvedValue({ error: null })
    from.mockReset()
    const counted = { eq: () => ({ eq: async () => ({ count: 3, error: null }) }) }
    from.mockReturnValue({ insert, select: () => counted })
  })

  it('records a vote on a dilemma the game asks', async () => {
    const { status, data } = await vote({ dilemmaId: DILEMMAS[0].id, choice: 'A' })

    expect(status).toBe(200)
    expect(insert).toHaveBeenCalledWith({ dilemma_id: DILEMMAS[0].id, choice: 'A' })
    expect(data.results).toEqual({ choiceA: 3, choiceB: 3 })
  })

  it('turns away a dilemma id the game does not have, before touching the database', async () => {
    for (const dilemmaId of ['made-up-dilemma', 'x'.repeat(5000), 42, { id: DILEMMAS[0].id }, [DILEMMAS[0].id]]) {
      const { status } = await vote({ dilemmaId, choice: 'A' })
      expect(status).toBe(400)
    }
    expect(from).not.toHaveBeenCalled()
  })

  it('turns away a choice that is neither A nor B', async () => {
    const { status } = await vote({ dilemmaId: DILEMMAS[0].id, choice: 'C' })

    expect(status).toBe(400)
    expect(from).not.toHaveBeenCalled()
  })
})
