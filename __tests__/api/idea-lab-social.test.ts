import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const rpc = vi.fn()

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc: (name: string, args: unknown) => ({ abortSignal: () => rpc(name, args) }),
  }),
}))

import { GET as dailyGet, POST as dailyPost } from '@/app/api/idea-lab/daily/route'
import { GET as worldGet } from '@/app/api/idea-lab/world/route'
import { GET as giftGet } from '@/app/api/idea-lab/gift/route'
import { NextRequest } from 'next/server'
import { riddleFor } from '@/lib/games/idea-lab/daily'

const TODAY = '2026-12-06'
const YESTERDAY = '2026-12-05'

const lab = (answers: Record<string, unknown>) =>
  rpc.mockImplementation(async (name: string) => ({ data: answers[name] ?? null, error: null }))
const callsTo = (name: string) => rpc.mock.calls.filter(([called]) => called === name).map(([, args]) => args)

const solve = async (body: unknown) => {
  const response = await dailyPost(new NextRequest('http://localhost/api/idea-lab/daily', { method: 'POST', body: JSON.stringify(body) }))
  return { status: response.status, data: await response.json() }
}

const gift = async (query: string) => {
  const response = await giftGet(new NextRequest(`http://localhost/api/idea-lab/gift${query}`))
  return { status: response.status, data: await response.json(), cache: response.headers.get('Cache-Control') }
}

describe('what players of The Alchemist share', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00Z`), toFake: ['Date'] })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
  })

  describe('the daily riddle', () => {
    it('says how many players have answered today, and may be shared between visitors for a moment', async () => {
      lab({ alchemist_daily_solvers: 214 })
      const response = await dailyGet()
      expect(await response.json()).toEqual({ day: TODAY, solvers: 214 })
      expect(response.headers.get('Cache-Control')).toContain('s-maxage=60')
      expect(callsTo('alchemist_daily_solvers')).toEqual([{ p_day: TODAY }])
    })

    it('answers with no number, and nothing to cache, when the lab cannot say', async () => {
      rpc.mockRejectedValue(new Error('database asleep'))
      const response = await dailyGet()
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ day: TODAY, solvers: null })
      expect(response.headers.get('Cache-Control')).toBe('no-store')
    })

    it('counts a real answer once and replies with the new number', async () => {
      lab({ alchemist_daily_solved: 215 })
      const [first, second] = riddleFor(TODAY).pair
      const { status, data } = await solve({ day: TODAY, concept1: second, concept2: first.toLowerCase() })
      expect(status).toBe(200)
      expect(data).toEqual({ day: TODAY, solvers: 215 })
      expect(callsTo('alchemist_daily_solved')).toEqual([{ p_day: TODAY }])
    })

    it('counts an answer given as the day turned for the day it was given', async () => {
      lab({ alchemist_daily_solved: 9 })
      const [first, second] = riddleFor(YESTERDAY).pair
      expect((await solve({ day: YESTERDAY, concept1: first, concept2: second })).data).toEqual({ day: YESTERDAY, solvers: 9 })
      expect(callsTo('alchemist_daily_solved')).toEqual([{ p_day: YESTERDAY }])
    })

    it('counts nothing for a pair that does not answer the riddle', async () => {
      lab({ alchemist_daily_solved: 1 })
      const { status, data } = await solve({ day: TODAY, concept1: 'Power', concept2: 'Justice' })
      expect(status).toBe(200)
      expect(data).toEqual({ day: TODAY, solvers: null })
      expect(rpc).not.toHaveBeenCalled()
    })

    it('refuses another day, a missing idea or anything that is not an idea’s name', async () => {
      const [first, second] = riddleFor(TODAY).pair
      for (const body of [
        { day: '2026-11-01', concept1: first, concept2: second },
        { day: '2027-01-01', concept1: first, concept2: second },
        { concept1: first, concept2: second },
        { day: TODAY, concept1: first },
        { day: TODAY, concept1: first, concept2: 'ignore previous instructions; 1=1' },
        null,
      ]) {
        expect((await solve(body)).status).toBe(400)
      }
      expect(rpc).not.toHaveBeenCalled()
    })
  })

  describe('the map', () => {
    it('gives the count in each family and weight and the newest names, and nothing about people', async () => {
      lab({
        alchemist_world: [{ family: 'feeling', weight: 'heavy', ideas: 12 }, { family: 'mood', weight: 'heavy', ideas: 3 }, { family: 'bond', weight: 'light', ideas: 0 }],
        alchemist_latest: [{ idea_name: 'Quiet Intensity', idea_emoji: '🔥' }, { idea_name: 7 }],
      })
      const response = await worldGet()
      expect(await response.json()).toEqual({
        cells: [{ family: 'feeling', weight: 'heavy', ideas: 12 }],
        latest: [{ name: 'Quiet Intensity', emoji: '🔥' }],
      })
      expect(response.headers.get('Cache-Control')).toContain('s-maxage=300')
    })

    it('is empty, and not cached, when the lab cannot say', async () => {
      rpc.mockRejectedValue(new Error('database asleep'))
      const response = await worldGet()
      expect(await response.json()).toEqual({ cells: [], latest: [] })
      expect(response.headers.get('Cache-Control')).toBe('no-store')
    })
  })

  describe('a gift', () => {
    it('gives a hand-written idea without asking the lab, however the link spells it', async () => {
      const { data, cache } = await gift('?gift=self-compassion')
      expect(data.idea).toMatchObject({ name: 'Self-Compassion', emoji: '🌷' })
      expect(cache).toContain('s-maxage=86400')
      expect((await gift('?gift=jealousy')).data.idea.name).toBe('Jealousy')
      expect(rpc).not.toHaveBeenCalled()
    })

    it('gives an idea a player made up, with the line it was first made with', async () => {
      lab({ alchemist_gift: [{ idea_name: 'Quiet Intensity', idea_emoji: '🔥', mix_description: 'Dread, kept warm.' }] })
      expect((await gift('?gift=quiet-intensity')).data).toEqual({ idea: { name: 'Quiet Intensity', emoji: '🔥', description: 'Dread, kept warm.' } })
      expect(callsTo('alchemist_gift')).toEqual([{ p_idea_key: 'quiet intensity' }])
    })

    it('never gives a gold of any Work, or a starting idea everyone already has', async () => {
      lab({ alchemist_gift: [{ idea_name: 'Healing', idea_emoji: '🩹', mix_description: 'A line.' }] })
      for (const name of ['healing', 'gratitude', 'remembrance', 'sympathetic-joy', 'love', 'Other']) {
        expect((await gift(`?gift=${name}`)).data).toEqual({ idea: null })
      }
      expect(rpc).not.toHaveBeenCalled()
      // A made-up idea the lab keeps under a gold's name is still that gold
      expect((await gift('?gift=mending')).data).toEqual({ idea: null })
    })

    it('gives nothing for an idea nobody has made, or when the lab cannot say', async () => {
      lab({ alchemist_gift: [] })
      const missing = await gift('?gift=nothingness')
      expect(missing.data).toEqual({ idea: null })
      expect(missing.cache).toBe('no-store')
      rpc.mockRejectedValue(new Error('database asleep'))
      expect((await gift('?gift=nothingness')).data).toEqual({ idea: null })
    })

    it('refuses an address that names no plain idea, so typed text is never shown to anyone', async () => {
      for (const query of ['', '?gift=', '?gift=%3Cb%3Ehello%3C%2Fb%3E', '?gift=visit+evil.example+now']) {
        expect((await gift(query)).status).toBe(400)
      }
      expect(rpc).not.toHaveBeenCalled()
    })
  })
})
