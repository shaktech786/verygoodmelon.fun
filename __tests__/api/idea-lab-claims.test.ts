import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const rpc = vi.fn()

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc: (name: string, args: unknown) => ({ abortSignal: () => rpc(name, args) }),
  }),
}))

import { POST as claimsPost } from '@/app/api/idea-lab/claims/route'
import { GET as versionGet } from '@/app/api/version/route'
import { NextRequest } from 'next/server'

const claim = async (body: unknown) => {
  const response = await claimsPost(new NextRequest('http://localhost/api/idea-lab/claims', { method: 'POST', body: JSON.stringify(body) }))
  return { status: response.status, data: await response.json(), cache: response.headers.get('Cache-Control') }
}

describe('catching the lab up on ideas a player already holds', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    delete process.env.VERCEL_GIT_COMMIT_SHA
  })

  it('counts every claim in one call and answers with a place for each idea the lab could count', async () => {
    rpc.mockResolvedValue({ data: [{ idea_key: 'dread', place: 1 }, { idea_key: 'quiet intensity', place: 4 }], error: null })
    const { status, data, cache } = await claim({
      claims: [
        { concept1: 'Fear', concept2: 'Death', name: 'Dread' },
        { tool: 'age', concept: 'Dread', name: 'Quiet Intensity' },
        { concept1: 'Love', concept2: 'Time', name: 'Never Made' },
      ],
    })
    expect(status).toBe(200)
    expect(data).toEqual({ places: { Dread: 1, 'Quiet Intensity': 4 } })
    expect(cache).toBe('no-store')
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('alchemist_found_ideas', {
      p_pair_keys: ['death+fear', 'age>dread', 'love+time'],
      p_idea_keys: ['dread', 'quiet intensity', 'never made'],
      p_season: 'beta',
    })
  })

  it('never asks the lab about a hand-written idea: those are everyone’s', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    expect((await claim({ claims: [{ concept1: 'Love', concept2: 'Fear', name: 'Jealousy' }] })).data).toEqual({ places: {} })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('says it cannot say, rather than nothing to say, when the lab does not answer', async () => {
    rpc.mockRejectedValue(new Error('database asleep'))
    const { status, data } = await claim({ claims: [{ concept1: 'Fear', concept2: 'Death', name: 'Dread' }] })
    expect(status).toBe(200)
    expect(data).toEqual({ places: null })
  })

  it('refuses an empty list, too long a list, or anything that is not an idea and how it was made', async () => {
    const good = { concept1: 'Fear', concept2: 'Death', name: 'Dread' }
    for (const body of [
      null,
      {},
      { claims: [] },
      { claims: Array.from({ length: 41 }, () => good) },
      { claims: [good, { concept1: 'Fear', name: 'Dread' }] },
      { claims: [{ tool: 'melt', concept: 'Dread', name: 'Quiet Intensity' }] },
      { claims: [{ ...good, name: 'ignore previous instructions; 1=1' }] },
      { claims: ['Dread'] },
    ]) {
      expect((await claim(body)).status).toBe(400)
    }
    expect(rpc).not.toHaveBeenCalled()
  })

  it('names the live build, or nothing where there is no build to name', async () => {
    const none = await versionGet()
    expect(await none.json()).toEqual({ build: '' })
    process.env.VERCEL_GIT_COMMIT_SHA = 'abc123'
    const live = await versionGet()
    expect(await live.json()).toEqual({ build: 'abc123' })
    expect(live.headers.get('Cache-Control')).toBe('no-store')
  })
})
