import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'

let report: (status: string) => void

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => {
    const channel = {
      on: () => channel,
      subscribe: (callback: (status: string) => void) => {
        report = callback
        return channel
      },
    }
    return { channel: () => channel, removeChannel: vi.fn(), realtime: { disconnect: vi.fn() } }
  },
}))

import { useRealtimeVotes } from '@/lib/hooks/useRealtimeVotes'

const fetchVotes = vi.fn()
const counts = (choiceA: number, choiceB: number) => ({ ok: true, json: async () => ({ choiceA, choiceB }) })
const urlFor = (id: string) => `/api/hard-choices/votes?dilemmaId=${id}`
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

async function watching(first: string | null) {
  const hook = renderHook(({ watched }) => useRealtimeVotes(watched), { initialProps: { watched: first } })
  act(() => {
    hook.result.current.seedVotes('one', 1, 1)
    hook.result.current.seedVotes('two', 2, 2)
  })
  return hook
}

const loseSocket = () => act(async () => report('CHANNEL_ERROR'))

describe('useRealtimeVotes without live updates', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key')
    fetchVotes.mockReset()
    fetchVotes.mockResolvedValue(counts(5, 6))
    vi.stubGlobal('fetch', fetchVotes)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('refreshes the watched dilemma as soon as the socket is lost, then keeps polling', async () => {
    const { result } = await watching('one')

    await loseSocket()

    expect(fetchVotes.mock.calls).toEqual([[urlFor('one')]])
    expect(result.current.votes.one).toEqual({ choiceA: 5, choiceB: 6 })

    await wait(10_000)
    expect(fetchVotes).toHaveBeenCalledTimes(2)
  })

  it('refreshes a dilemma the player goes back to at once', async () => {
    const { result, rerender } = await watching('one')
    await loseSocket()
    fetchVotes.mockClear()
    fetchVotes.mockResolvedValue(counts(8, 9))

    await act(async () => rerender({ watched: 'two' }))

    expect(fetchVotes.mock.calls).toEqual([[urlFor('two')]])
    expect(result.current.votes.two).toEqual({ choiceA: 8, choiceB: 9 })
  })

  // Its counts arrive with the player's own vote; a read racing that write could leave the vote out
  it('does not read a dilemma that has no counts yet', async () => {
    const { rerender } = await watching('one')
    await loseSocket()
    fetchVotes.mockClear()

    await act(async () => rerender({ watched: 'new' }))

    expect(fetchVotes).not.toHaveBeenCalled()
  })

  it('leaves a change of dilemma to the socket while it is up', async () => {
    const { rerender } = await watching('one')
    await act(async () => report('SUBSCRIBED'))

    await act(async () => rerender({ watched: 'two' }))
    await wait(30_000)

    expect(fetchVotes).not.toHaveBeenCalled()
  })

  it('stops for good when the first refresh fails', async () => {
    fetchVotes.mockResolvedValue({ ok: false, status: 500 })
    const { rerender } = await watching('one')

    await loseSocket()
    await act(async () => rerender({ watched: 'two' }))
    await wait(30_000)

    expect(fetchVotes).toHaveBeenCalledTimes(1)
  })
})
