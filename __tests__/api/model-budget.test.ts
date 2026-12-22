import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const generateContent = vi.fn()
const sendMessage = vi.fn()

vi.mock('@google/genai', () => ({
  ThinkingLevel: { MINIMAL: 'MINIMAL' },
  GoogleGenAI: class MockGemini {
    models = { generateContent }
    chats = { create: () => ({ sendMessage }) }
  },
}))

const rpc = vi.fn()

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc: (name: string, args: unknown) => ({
      abortSignal: (signal: AbortSignal) => rpc(name, args, signal),
    }),
  }),
}))

// No data cache here: every visit writes the day's thought again
vi.mock('next/cache', () => ({ unstable_cache: <F>(fn: F) => fn }))

import { POST as calmGarden } from '@/app/api/calm-garden/suggest/route'
import { POST as cascade } from '@/app/api/cascade/mutate/route'
import { POST as feedback } from '@/app/api/feedback/route'
import { POST as hopeCommentary } from '@/app/api/hope-daily/commentary/route'
import { POST as traits } from '@/app/api/idea-lab/traits/route'
import { POST as combine } from '@/app/api/idea-lab/combine/route'
import { POST as transform } from '@/app/api/idea-lab/transform/route'
import { POST as debate } from '@/app/api/mind-debate/route'
import { POST as debateClosing } from '@/app/api/mind-debate/judge/route'
import { GET as freshThought } from '@/app/api/thoughts/fresh/route'
import { POST as sageChat } from '@/app/api/timeless-minds/chat/route'
import { POST as sageFarewell } from '@/app/api/timeless-minds/farewell/route'
import { POST as firstWords } from '@/app/api/first-words/reflect/route'
import { POST as lastWords } from '@/app/api/last-words/reflect/route'
import { getGemini } from '@/lib/ai/gemini'
import {
  DAILY_FEEDBACK_ISSUES,
  DAILY_MODEL_CALLS,
  HOURLY_CALLS_PER_ROUTE,
  ModelBudgetSpent,
  reserve,
  reserveFeedbackIssue,
} from '@/lib/ai/budget'

const HOUR_MS = 3_600_000

let visitor = 0

function request(body: unknown): never {
  visitor += 1
  return new Request('http://localhost/api/test', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.2.${visitor >> 8}.${visitor & 255}` },
  }) as never
}

const ROUTES: Record<string, () => Promise<Response>> = {
  'calm-garden-suggest': () => calmGarden(request({ elements: [{ type: 'daisy', x: 0.5, y: 0.5 }], season: 'spring', timeOfDay: 'day' })),
  'cascade-mutate': () => cascade(request({ wave: 0, category: 'movement', options: ['arrow_keys', 'mouse_follow'] })),
  'cascade-mutate naming': () => cascade(request({ isNaming: true })),
  'feedback': () => feedback(request({ feedback: 'The garden is lovely' })),
  'hope-daily-commentary': () => hopeCommentary(request({ guess: 'WATER', guessNumber: 1 })),
  'idea-lab-traits': () => traits(request({ names: ['Quiet Intensity'] })),
  'idea-lab-combine': () => combine(request({ concept1: 'Dread', concept2: 'Seasons' })),
  'idea-lab-transform': () => transform(request({ tool: 'invert', concept: 'Quiet Intensity' })),
  'mind-debate': () => debate(request({ person1: 'Socrates', person2: 'Zeus', topic: 'Is rest earned?', round: 1, totalRounds: 4, history: [] })),
  'mind-debate-judge': () => debateClosing(request({ person1: 'Socrates', person2: 'Zeus', topic: 'Is rest earned?', history: [{ speaker: 'Socrates', argument: 'Ask what rest is.' }] })),
  'thoughts-fresh': () => freshThought(),
  'timeless-minds-chat': () => sageChat(request({ thinkerId: 'socrates', message: 'I keep putting things off.', conversationHistory: [] })),
  'timeless-minds-farewell': () => sageFarewell(request({ thinkerId: 'socrates', conversationHistory: [{ role: 'user', content: 'Goodbye' }] })),
  'first-words-reflect': () => firstWords(request({ message: 'I am so tired of all of it, I do not want to go home' })),
  'last-words-reflect': () => lastWords(request({ message: 'Be kind to each other' })),
}

/** What the visitor gets: status and body. */
async function answer(run: () => Promise<Response>) {
  const response = await run()
  return { status: response.status, body: await response.json() }
}

/** A shared store that grants or refuses every model call, and keeps nothing else. A feedback issue is its own limit. */
function sharedStore(granted: boolean) {
  rpc.mockImplementation(async (name: string, args: { p_buckets?: string[] }) => ({
    data: name === 'reserve_shared_limits' ? granted || !args.p_buckets?.includes('all-models') : null,
    error: null,
  }))
}

const reservations = () => rpc.mock.calls.filter(([name]) => name === 'reserve_shared_limits').map(([, args]) => args)
const modelCalls = () => generateContent.mock.calls.length + sendMessage.mock.calls.length

// The in-memory counters outlive a test, so each test starts on its own day
let day = 0

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.UTC(2027, 0, ++day, 12))
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  process.env.GOOGLE_GEMINI_API_KEY = 'test-key'
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.example.test'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'
  process.env.GITHUB_TOKEN = 'test-token'
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ html_url: 'https://example.test/issues/1', number: 1 })))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete process.env.GOOGLE_GEMINI_API_KEY
  delete process.env.NEXT_PUBLIC_SUPABASE_URL
  delete process.env.SUPABASE_SERVICE_ROLE_KEY
  delete process.env.GITHUB_TOKEN
})

describe('every route that reaches the model', () => {
  it.each(Object.keys(ROUTES))('%s reserves from the shared budget before it calls the model', async (route) => {
    sharedStore(true)
    generateContent.mockRejectedValue(new Error('unavailable'))
    sendMessage.mockRejectedValue(new Error('unavailable'))

    await answer(ROUTES[route])

    expect(modelCalls()).toBeGreaterThan(0)
    expect(reservations().length).toBeGreaterThan(0)
    const firstReservation = Math.min(...rpc.mock.calls.flatMap(([name], i) => name === 'reserve_shared_limits' ? [rpc.mock.invocationCallOrder[i]] : []))
    const firstModelCall = Math.min(...generateContent.mock.invocationCallOrder, ...sendMessage.mock.invocationCallOrder)
    expect(firstReservation).toBeLessThan(firstModelCall)
  })

  it.each(Object.keys(ROUTES))('%s answers a refused budget exactly as it answers a model failure', async (route) => {
    sharedStore(true)
    generateContent.mockRejectedValue(new Error('unavailable'))
    sendMessage.mockRejectedValue(new Error('unavailable'))
    const whenTheModelFails = await answer(ROUTES[route])

    generateContent.mockClear()
    sendMessage.mockClear()
    sharedStore(false)
    const whenRefused = await answer(ROUTES[route])

    expect(modelCalls()).toBe(0)
    expect(whenRefused).toEqual(whenTheModelFails)
    expect(whenRefused.status).not.toBe(429)
  })
})

describe('words that may need support, when the budget is spent', () => {
  beforeEach(() => sharedStore(false))

  it.each(['first-words-reflect', 'last-words-reflect'])('%s still marks them unjudged, so the page offers support', async (route) => {
    const { status, body } = await answer(ROUTES[route])

    expect(status).toBe(200)
    expect(body.unjudged).toBe(true)
    expect(body).not.toHaveProperty('safe')
    expect(body.reflection).toBeTruthy()
  })

  it('still answers plain distress with care, without asking for any budget', async () => {
    const reflected = await answer(() => firstWords(request({ message: 'I am going to kill myself tonight' })))
    const chatted = await answer(() => sageChat(request({ thinkerId: 'socrates', message: 'I want to kill myself', conversationHistory: [] })))

    expect(reflected.body.care).toBe(true)
    expect(chatted.body.care).toBe(true)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('asks for both calls of a reflection at once', async () => {
    await answer(ROUTES['first-words-reflect'])

    expect(reservations()).toEqual([expect.objectContaining({ p_cost: [2, 2] })])
  })
})

describe('what the shared store is told', () => {
  it('is route names and numbers only, never anything about a visitor', async () => {
    sharedStore(true)
    generateContent.mockRejectedValue(new Error('unavailable'))
    sendMessage.mockRejectedValue(new Error('unavailable'))
    for (const run of Object.values(ROUTES)) await answer(run)

    const sent = reservations() as { p_buckets: string[]; p_window_seconds: number[]; p_max: number[]; p_cost: number[] }[]
    const known = ['all-models', 'feedback-issues', ...Object.keys(ROUTES)]
    for (const args of sent) {
      expect(Object.keys(args).sort()).toEqual(['p_buckets', 'p_cost', 'p_max', 'p_window_seconds'])
      for (const bucket of args.p_buckets) expect(known).toContain(bucket)
      for (const number of [...args.p_window_seconds, ...args.p_max, ...args.p_cost]) expect(Number.isInteger(number)).toBe(true)
    }
  })

  it('counts one call against its route for the hour and the whole site for the day', async () => {
    sharedStore(true)

    await reserve('mind-debate')

    expect(reservations()).toEqual([{
      p_buckets: ['mind-debate', 'all-models'],
      p_window_seconds: [3600, 86_400],
      p_max: [HOURLY_CALLS_PER_ROUTE, DAILY_MODEL_CALLS],
      p_cost: [1, 1],
    }])
  })
})

describe('when the shared store cannot answer', () => {
  const unanswering: Record<string, () => void> = {
    'there is no database configured': () => {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY
    },
    'the function is not there yet': () => {
      rpc.mockResolvedValue({ data: null, error: { message: 'function reserve_shared_limits does not exist' } })
    },
    'the request throws': () => {
      rpc.mockRejectedValue(new Error('getaddrinfo ENOTFOUND'))
    },
    'the answer is not a yes or no': () => {
      rpc.mockResolvedValue({ data: null, error: null })
    },
  }

  it.each(Object.keys(unanswering))('when %s, this instance counts for itself and refuses once spent', async (reason) => {
    unanswering[reason]()

    expect(await reserve('mind-debate', HOURLY_CALLS_PER_ROUTE)).toBe(true)
    expect(await reserve('mind-debate')).toBe(false)
    await expect(getGemini('mind-debate')).rejects.toBeInstanceOf(ModelBudgetSpent)
    expect(await reserve('mind-debate-judge')).toBe(true)

    vi.setSystemTime(Date.now() + HOUR_MS)
    expect(await reserve('mind-debate')).toBe(true)
  })

  it('holds the daily limit across every route, and takes nothing from a refused call', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    const perHour = Math.floor(DAILY_MODEL_CALLS / HOURLY_CALLS_PER_ROUTE)
    for (let hour = 0; hour < perHour; hour++) {
      vi.setSystemTime(Date.UTC(2027, 0, day, hour))
      expect(await reserve('mind-debate', HOURLY_CALLS_PER_ROUTE)).toBe(true)
    }
    const left = DAILY_MODEL_CALLS - perHour * HOURLY_CALLS_PER_ROUTE
    vi.setSystemTime(Date.UTC(2027, 0, day, 23))

    expect(await reserve('feedback', left + 1)).toBe(false)
    expect(await reserve('feedback', left)).toBe(true)
    expect(await reserve('mind-debate-judge')).toBe(false)
  })

  it('remembers what the shared store granted, so losing it does not start the count again', async () => {
    sharedStore(true)
    await reserve('mind-debate', HOURLY_CALLS_PER_ROUTE)

    rpc.mockRejectedValue(new Error('gone'))

    expect(await reserve('mind-debate')).toBe(false)
  })

  it('gives up on a store that does not reply within a second', async () => {
    vi.useRealTimers()
    rpc.mockImplementation((_name: string, _args: unknown, signal: AbortSignal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
    }))
    const started = Date.now()

    expect(await reserve('calm-garden-suggest')).toBe(true)
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('keeps the feedback issues to their daily number too', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    for (let i = 0; i < DAILY_FEEDBACK_ISSUES; i++) expect(await reserveFeedbackIssue()).toBe(true)

    expect(await reserveFeedbackIssue()).toBe(false)
  })
})
