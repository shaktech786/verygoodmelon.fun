import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  MAX_TTS_TEXT_LENGTH,
  TTS_DAILY_CHARACTER_BUDGET,
  TTS_PER_CLIENT,
} from '@/lib/games/timeless-minds/tts-guard'

const rpc = vi.fn()

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ rpc: (...args: unknown[]) => ({ abortSignal: () => rpc(...args) }) }),
}))

const elevenLabs = vi.fn()
let nextAddress = 0

/** A fresh copy of the route, so each test starts with an empty limiter and a full budget. */
async function loadRoute() {
  vi.resetModules()
  const { POST } = await import('@/app/api/timeless-minds/tts/route')
  return (body: unknown, address = `203.0.113.${nextAddress++ % 250}`) =>
    POST(new Request('http://localhost/api/timeless-minds/tts', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': address },
    }) as never)
}

describe('POST /api/timeless-minds/tts', () => {
  beforeEach(() => {
    process.env.ELEVENLABS_API_KEY = 'test-key'
    elevenLabs.mockReset()
    elevenLabs.mockImplementation(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
    vi.stubGlobal('fetch', elevenLabs)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    delete process.env.ELEVENLABS_API_KEY
  })

  it('speaks a short line', async () => {
    const speak = await loadRoute()

    const response = await speak({ text: '  What do you fear losing?  ', thinkerId: 'socrates' })

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('audio/pcm')
    expect(elevenLabs).toHaveBeenCalledTimes(1)
    expect(JSON.parse(elevenLabs.mock.calls[0][1].body).text).toBe('What do you fear losing?')
  })

  it('turns away text that is missing, empty or not a string without buying any speech', async () => {
    const speak = await loadRoute()

    for (const body of [{ thinkerId: 'socrates' }, { text: '   ', thinkerId: 'socrates' }, { text: ['a'], thinkerId: 'socrates' }, { text: 42, thinkerId: 'socrates' }, { text: 'Hello' }, { text: 'Hello', thinkerId: 'x'.repeat(65) }, 'not json', null]) {
      const response = await speak(body)
      expect(response.status).toBe(400)
      expect((await response.json()).fallback).toBe(true)
    }
    expect(elevenLabs).not.toHaveBeenCalled()
  })

  it('turns away text longer than a spoken reply with 413', async () => {
    const speak = await loadRoute()

    const atTheLimit = await speak({ text: 'a'.repeat(MAX_TTS_TEXT_LENGTH), thinkerId: 'socrates' })
    const overTheLimit = await speak({ text: 'a'.repeat(MAX_TTS_TEXT_LENGTH + 1), thinkerId: 'socrates' })

    expect(atTheLimit.status).toBe(200)
    expect(overTheLimit.status).toBe(413)
    expect((await overTheLimit.json()).fallback).toBe(true)
    expect(elevenLabs).toHaveBeenCalledTimes(1)
  })

  it('slows one address down with 429 and leaves other addresses alone', async () => {
    const speak = await loadRoute()

    for (let i = 0; i < TTS_PER_CLIENT.max; i++) {
      expect((await speak({ text: 'Hello', thinkerId: 'socrates' }, '198.51.100.7')).status).toBe(200)
    }
    const limited = await speak({ text: 'Hello', thinkerId: 'socrates' }, '198.51.100.7')
    const someoneElse = await speak({ text: 'Hello', thinkerId: 'socrates' }, '198.51.100.8')

    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('60')
    expect((await limited.json()).fallback).toBe(true)
    expect(someoneElse.status).toBe(200)
    expect(elevenLabs).toHaveBeenCalledTimes(TTS_PER_CLIENT.max + 1)
  })

  it('stops buying speech once the day\'s character budget is spent, whoever asks', async () => {
    const speak = await loadRoute()
    const text = 'a'.repeat(MAX_TTS_TEXT_LENGTH)
    const affordable = Math.floor(TTS_DAILY_CHARACTER_BUDGET / MAX_TTS_TEXT_LENGTH)

    for (let i = 0; i < affordable; i++) {
      expect((await speak({ text, thinkerId: 'socrates' }, `10.0.${Math.floor(i / 250)}.${i % 250}`)).status).toBe(200)
    }
    const overBudget = await speak({ text, thinkerId: 'socrates' }, '10.9.9.9')

    expect(overBudget.status).toBe(503)
    expect((await overBudget.json()).fallback).toBe(true)
    expect(elevenLabs).toHaveBeenCalledTimes(affordable)
  })

  describe('with the shared store', () => {
    beforeEach(() => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.example.test'
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
      rpc.mockReset()
    })

    afterEach(() => {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL
      delete process.env.SUPABASE_SERVICE_ROLE_KEY
    })

    it('holds two server instances to one daily budget', async () => {
      let spent = 0
      rpc.mockImplementation(async (_name: string, { p_cost, p_max }: { p_cost: number[]; p_max: number[] }) => {
        const granted = spent + p_cost[0] <= p_max[0]
        if (granted) spent += p_cost[0]
        return { data: granted, error: null }
      })
      const instances = [await loadRoute(), await loadRoute()]
      const text = 'a'.repeat(MAX_TTS_TEXT_LENGTH)
      const affordable = Math.floor(TTS_DAILY_CHARACTER_BUDGET / MAX_TTS_TEXT_LENGTH)

      for (let i = 0; i < affordable; i++) {
        expect((await instances[i % 2]({ text, thinkerId: 'socrates' }, `10.1.0.${i}`)).status).toBe(200)
      }
      for (const speak of instances) {
        const overBudget = await speak({ text, thinkerId: 'socrates' }, '10.9.9.9')
        expect(overBudget.status).toBe(503)
        expect((await overBudget.json()).fallback).toBe(true)
      }
      expect(elevenLabs).toHaveBeenCalledTimes(affordable)
    })

    it('is told only how many characters, before any speech is bought', async () => {
      rpc.mockResolvedValue({ data: true, error: null })
      const speak = await loadRoute()

      await speak({ text: 'Hello', thinkerId: 'socrates' })

      expect(rpc.mock.calls).toEqual([
        ['reserve_shared_limits', {
          p_buckets: ['speech-characters'],
          p_window_seconds: [86_400],
          p_max: [TTS_DAILY_CHARACTER_BUDGET],
          p_cost: [5],
        }],
      ])
      expect(rpc.mock.invocationCallOrder[0]).toBeLessThan(elevenLabs.mock.invocationCallOrder[0])
    })
  })
})
