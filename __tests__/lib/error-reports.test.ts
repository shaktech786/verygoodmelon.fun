import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const init = vi.fn()
vi.mock('@sentry/nextjs', () => ({ init, captureRouterTransitionStart: vi.fn() }))

describe('error reports', () => {
  beforeEach(() => {
    vi.resetModules()
    init.mockClear()
  })

  afterEach(() => vi.unstubAllEnvs())

  it.each(['@/instrumentation-client', '@/sentry.server.config', '@/sentry.edge.config'])(
    '%s measures no visits, so nothing is sent unless something breaks',
    async (file) => {
      await import(file)

      const options = init.mock.calls[0][0]
      expect(options.tracesSampleRate).toBeUndefined()
      expect(options.replaysSessionSampleRate).toBeUndefined()
      expect(options.sendDefaultPii).toBeUndefined()
    }
  )

  it('drops the ping the browser would send for every page opened', async () => {
    await import('@/instrumentation-client')

    const kept = init.mock.calls[0][0].integrations([{ name: 'BrowserSession' }, { name: 'GlobalHandlers' }])
    expect(kept).toEqual([{ name: 'GlobalHandlers' }])
  })
})
