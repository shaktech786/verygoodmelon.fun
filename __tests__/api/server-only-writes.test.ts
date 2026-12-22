import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

const insert = vi.fn()
const createWriter = vi.fn()

// The public key may read, and must never be asked to write
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({
      select: () => ({ count: 7, error: null }),
      insert: () => { throw new Error('written with the public key') },
    }),
  }),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => {
    createWriter(...args)
    return { from: (table: string) => ({ insert: (row: unknown) => insert(table, row) }) }
  },
}))

import { POST as postEvent } from '@/app/api/game-events/route'
import { POST as postVisit } from '@/app/api/site-visits/route'
import { POST as postThought } from '@/app/api/thoughts/submit/route'

let visitor = 0
const request = (path: string, body: unknown) =>
  new NextRequest(`http://localhost${path}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'x-forwarded-for': `203.0.113.${++visitor}` },
  })

const THOUGHT = { body: 'A quiet thought about waiting for rain.', theme: 'patience' }

const ROUTES = [
  {
    name: 'game events',
    post: () => postEvent(request('/api/game-events', { event: 'open', gameId: 'hope-daily' })),
    row: ['game_events', { game_id: 'hope-daily', event: 'open', duration_seconds: null }],
    unavailable: 204,
  },
  { name: 'site visits', post: () => postVisit(), row: ['site_visits', {}], unavailable: 204 },
  {
    name: 'thoughts',
    post: () => postThought(request('/api/thoughts/submit', THOUGHT)),
    row: ['user_thoughts', { body: THOUGHT.body, theme: 'patience', author_name: null }],
    unavailable: 503,
  },
] as const

describe('writes the public key may not make', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'public-key')
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key')
    insert.mockResolvedValue({ error: null })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each(ROUTES)('$name are stored with the server credentials', async ({ post, row }) => {
    const response = await post()

    expect(response.ok).toBe(true)
    expect(createWriter).toHaveBeenCalledWith('https://test.supabase.co', 'service-key', {
      auth: { persistSession: false, autoRefreshToken: false },
    })
    expect(insert).toHaveBeenCalledWith(...row)
  })

  it.each(ROUTES)('$name are not stored when the server key is missing', async ({ post, unavailable }) => {
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')

    const response = await post()

    expect(response.status).toBe(unavailable)
    expect(insert).not.toHaveBeenCalled()
  })

  it('never lets a visitor approve their own thought', async () => {
    await postThought(request('/api/thoughts/submit', { ...THOUGHT, status: 'approved', approved_at: '2026-01-01' }))

    expect(insert).toHaveBeenCalledWith('user_thoughts', { body: THOUGHT.body, theme: 'patience', author_name: null })
  })
})
