import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const generateContent = vi.fn()
const rpc = vi.fn()

vi.mock('@google/genai', () => ({
  ThinkingLevel: { MINIMAL: 'MINIMAL' },
  GoogleGenAI: class MockGemini {
    models = { generateContent }
  },
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc: (name: string, args: unknown) => ({ abortSignal: () => rpc(name, args) }),
  }),
}))

import { POST as combineRoute } from '@/app/api/idea-lab/combine/route'
import { POST as foundRoute } from '@/app/api/idea-lab/found/route'
import { FIND_SEASON } from '@/lib/games/idea-lab/shared-lab'

const post = async (route: typeof combineRoute, body: unknown) => {
  const response = await route(new Request('http://localhost/api/idea-lab', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  }) as never)
  return { status: response.status, data: await response.json() }
}

const combine = (concept1: string, concept2: string) => post(combineRoute, { concept1, concept2 })
const found = (concept1: unknown, concept2: unknown, name: unknown) => post(foundRoute, { concept1, concept2, name })

const modelReply = (reply: Record<string, string>) => generateContent.mockResolvedValue({ text: JSON.stringify(reply) })
const row = (name: string, emoji: string, description: string, ordinal: number) =>
  ({ data: [{ idea_name: name, idea_emoji: emoji, mix_description: description, mix_ordinal: ordinal }], error: null })
const nothing = { data: [], error: null }

/** Answers each database function by name; a function left out answers as an empty lab would. */
const lab = (answers: Record<string, unknown>) =>
  rpc.mockImplementation(async (name: string) => answers[name] ?? nothing)

const callsTo = (name: string) => rpc.mock.calls.filter(([called]) => called === name).map(([, args]) => args)

describe('The Alchemist’s shared lab', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    process.env.GOOGLE_GEMINI_API_KEY = 'test-key'
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key'
    modelReply({ name: 'Resolve', emoji: '🪨', description: 'Fear that has decided to stay and look.' })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    delete process.env.GOOGLE_GEMINI_API_KEY
    delete process.env.NEXT_PUBLIC_SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
  })

  describe('mixing', () => {
    it('gives a pair someone has already mixed the same answer, without asking the model again', async () => {
      lab({ alchemist_shared_mix: row('Resolve', '🪨', 'Fear that has decided to stay and look.', 7) })

      const { status, data } = await combine('Dread', 'Hope')

      expect(status).toBe(200)
      expect(data).toEqual({ name: 'Resolve', emoji: '🪨', description: 'Fear that has decided to stay and look.', firstMix: false })
      expect(generateContent).not.toHaveBeenCalled()
      expect(callsTo('alchemist_shared_mix')).toEqual([{ p_pair_key: 'dread+hope', p_season: FIND_SEASON }])
    })

    it('looks a pair up the same way in either order and however it is spaced', async () => {
      lab({ alchemist_shared_mix: row('Resolve', '🪨', 'A line.', 2) })

      await combine('Quiet  Intensity', 'Dread')
      await combine('dread', 'quiet intensity')

      expect(callsTo('alchemist_shared_mix').map(args => (args as { p_pair_key: string }).p_pair_key))
        .toEqual(['dread+quiet intensity', 'dread+quiet intensity'])
    })

    it('keeps a new mix for everyone and tells the first player to make the pair', async () => {
      lab({ alchemist_save_mix: row('Resolve', '🪨', 'Fear that has decided to stay and look.', 1) })

      const { data } = await combine('Dread', 'Hope')

      expect(data).toEqual({ name: 'Resolve', emoji: '🪨', description: 'Fear that has decided to stay and look.', firstMix: true })
      expect(callsTo('alchemist_save_mix')).toEqual([{
        p_pair_key: 'dread+hope',
        p_first: 'Dread',
        p_second: 'Hope',
        p_idea_key: 'resolve',
        p_name: 'Resolve',
        p_emoji: '🪨',
        p_description: 'Fear that has decided to stay and look.',
        p_hand_written: false,
        p_season: FIND_SEASON,
      }])
    })

    it('answers with the mix another player kept a moment sooner, so one pair never has two answers', async () => {
      lab({ alchemist_save_mix: row('Nerve', '⚡', 'Kept first by someone else.', 2) })

      const { data } = await combine('Dread', 'Hope')

      expect(data).toEqual({ name: 'Nerve', emoji: '⚡', description: 'Kept first by someone else.', firstMix: false })
    })

    it('marks a mix that lands on a hand-written idea, so nobody is ever first to find one', async () => {
      modelReply({ name: 'patience', emoji: '🌀', description: 'Dread, given enough hours, learns to wait.' })
      lab({ alchemist_save_mix: row('Patience', '⏳', 'Dread, given enough hours, learns to wait.', 1) })

      await combine('Dread', 'Seasons')

      expect(callsTo('alchemist_save_mix')[0]).toMatchObject({ p_idea_key: 'patience', p_name: 'Patience', p_hand_written: true })
    })

    it('still mixes when the shared lab is not answering', async () => {
      rpc.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'))

      const { status, data } = await combine('Dread', 'Hope')

      expect(status).toBe(200)
      expect(data).toEqual({ name: 'Resolve', emoji: '🪨', description: 'Fear that has decided to stay and look.' })
    })

    it('still mixes when the database answers with an error, such as a table that is not there yet', async () => {
      rpc.mockResolvedValue({ data: null, error: { message: 'function alchemist_shared_mix does not exist' } })

      const { status, data } = await combine('Dread', 'Hope')

      expect(status).toBe(200)
      expect(data.name).toBe('Resolve')
      expect(data.firstMix).toBeUndefined()
    })

    it('mixes without a shared lab at all when the site has no database configured', async () => {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY

      const { data } = await combine('Dread', 'Hope')

      expect(data.name).toBe('Resolve')
      expect(rpc).not.toHaveBeenCalled()
    })

    it('never keeps a pair of the same idea, or a pair whose words point at harm', async () => {
      lab({})

      await combine('Dread', 'dread')
      await combine('Hope', 'kill myself')

      expect(rpc).not.toHaveBeenCalled()
    })

    it('answers the hand-written pairs itself and keeps them out of the shared lab', async () => {
      lab({})

      const { data } = await combine('Chaos', 'Order')

      expect(data.name).toBe('Balance')
      expect(rpc).not.toHaveBeenCalled()
    })

    it('keeps nothing when the model’s answer points at harm', async () => {
      modelReply({ name: 'Escape', emoji: '🚪', description: 'Feeling there is no way out but one.' })
      lab({})

      const { status } = await combine('Dread', 'Hope')

      expect(status).toBe(503)
      expect(callsTo('alchemist_save_mix')).toEqual([])
    })
  })

  describe('finding an idea', () => {
    it('tells a player their place among the idea’s finders', async () => {
      lab({ alchemist_found_idea: { data: 1, error: null } })

      const { status, data } = await found('Dread', 'Hope', 'Resolve')

      expect(status).toBe(200)
      expect(data).toEqual({ place: 1 })
      expect(callsTo('alchemist_found_idea')).toEqual([{ p_pair_key: 'dread+hope', p_idea_key: 'resolve', p_season: FIND_SEASON }])
    })

    it('has no place to give when the pair does not make that idea', async () => {
      lab({ alchemist_found_idea: { data: null, error: null } })

      expect((await found('Dread', 'Hope', 'Nerve')).data).toEqual({ place: null })
    })

    it('never counts a hand-written idea or a starting one', async () => {
      lab({ alchemist_found_idea: { data: 1, error: null } })

      expect((await found('Fear', 'Hope', 'Courage')).data).toEqual({ place: null })
      expect((await found('Dread', 'Hope', 'Love')).data).toEqual({ place: null })
      expect(rpc).not.toHaveBeenCalled()
    })

    it('has no place to give when the shared lab is not answering', async () => {
      rpc.mockRejectedValue(new Error('timeout'))

      const { status, data } = await found('Dread', 'Hope', 'Resolve')

      expect(status).toBe(200)
      expect(data).toEqual({ place: null })
    })

    it('refuses anything that is not two concepts and what they made', async () => {
      lab({})

      expect((await found('Dread', 'Hope', '')).status).toBe(400)
      expect((await found('Dread', 42, 'Resolve')).status).toBe(400)
      expect((await found('Dread', 'Hope', 'x'.repeat(61))).status).toBe(400)
      expect((await found('<script>', 'Hope', 'Resolve')).status).toBe(400)
      expect(rpc).not.toHaveBeenCalled()
    })
  })
})
