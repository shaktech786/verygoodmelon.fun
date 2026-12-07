import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// The real SDK runs here, with only the network replaced, so this proves the
// timeout reaches fetch as an abort and is not just a number in a config.
import { POST } from '@/app/api/hope-daily/commentary/route'
import { GEMINI_TIMEOUT_MS } from '@/lib/ai/gemini'

describe('a Gemini request that never answers', () => {
  let signals: AbortSignal[]

  beforeEach(() => {
    vi.useFakeTimers()
    process.env.GOOGLE_GEMINI_API_KEY = 'test-key'
    signals = []
    vi.stubGlobal('fetch', vi.fn((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal
        if (!signal) return
        signals.push(signal)
        signal.addEventListener('abort', () => reject(new DOMException('This operation was aborted', 'AbortError')))
      })
    ))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    delete process.env.GOOGLE_GEMINI_API_KEY
  })

  it('is cancelled at the timeout and the route answers with its written fallback', async () => {
    const pending = POST(new Request('http://localhost/api/hope-daily/commentary', {
      method: 'POST',
      body: JSON.stringify({ guess: 'WATER', guessNumber: 1 }),
      headers: { 'Content-Type': 'application/json' },
    }) as never)

    await vi.advanceTimersByTimeAsync(GEMINI_TIMEOUT_MS - 1)
    expect(signals).toHaveLength(1)
    expect(signals[0].aborted).toBe(false)

    await vi.advanceTimersByTimeAsync(1)
    expect(signals[0].aborted).toBe(true)

    const response = await pending
    const data = await response.json()
    expect(response.status).toBe(200)
    expect(data.commentary.length).toBeGreaterThan(0)
  })

  it('waits no longer than ten seconds', () => {
    expect(GEMINI_TIMEOUT_MS).toBeGreaterThanOrEqual(8_000)
    expect(GEMINI_TIMEOUT_MS).toBeLessThanOrEqual(10_000)
  })
})
