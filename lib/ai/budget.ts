/**
 * One budget in front of everything that costs money or makes work for the maintainer. Server only.
 *
 * The counts are kept in the database so every server instance shares them. Nothing in them
 * describes a visitor: a route name or the whole site, a time window and a number. Per-visitor
 * limits stay in memory (proxy.ts and the routes), as the privacy page promises.
 */

import { createClient } from '@supabase/supabase-js'
import { TTS_DAILY_CHARACTER_BUDGET } from '@/lib/games/timeless-minds/tts-guard'
import { noteDatabaseUnavailable } from '@/lib/supabase/unavailable'

export type ModelRoute =
  | 'calm-garden-suggest'
  | 'cascade-mutate'
  | 'feedback'
  | 'first-words-reflect'
  | 'hope-daily-commentary'
  | 'idea-lab-combine'
  | 'idea-lab-traits'
  | 'idea-lab-transform'
  | 'last-words-reflect'
  | 'mind-debate'
  | 'mind-debate-judge'
  | 'thoughts-fresh'
  | 'timeless-minds-chat'
  | 'timeless-minds-farewell'

// Set well above a busy day of real play and low enough that a script hammering the site costs
// little: replies are a few hundred tokens, so a full day of calls is small change. One route may
// not spend the whole day's share in an hour or two.
export const DAILY_MODEL_CALLS = 2000
export const HOURLY_CALLS_PER_ROUTE = 300
/** Each feedback note opens an issue the maintainer has to read. */
export const DAILY_FEEDBACK_ISSUES = 20

const HOUR_SECONDS = 60 * 60
const DAY_SECONDS = 24 * HOUR_SECONDS

// Every model reply waits on this, so a slow database is given up on quickly
const STORE_TIMEOUT_MS = 1000

/** Thrown in place of a model client; each route's own catch then serves its written fallback. */
export class ModelBudgetSpent extends Error {
  constructor(route: ModelRoute) {
    super(`No model budget left for ${route}`)
    this.name = 'ModelBudgetSpent'
  }
}

interface Limit {
  bucket: ModelRoute | 'all-models' | 'feedback-issues' | 'speech-characters'
  windowSeconds: number
  max: number
  cost: number
}

/** This instance's own count, for when the shared one cannot be asked. */
const local = new Map<Limit['bucket'], { windowStart: number; count: number }>()

function localEntry({ bucket, windowSeconds }: Limit) {
  const windowMs = windowSeconds * 1000
  const windowStart = Math.floor(Date.now() / windowMs) * windowMs
  const entry = local.get(bucket)
  if (entry?.windowStart === windowStart) return entry
  const fresh = { windowStart, count: 0 }
  local.set(bucket, fresh)
  return fresh
}

const fitsLocally = (limits: readonly Limit[]) => limits.every(limit => localEntry(limit).count + limit.cost <= limit.max)

const countLocally = (limits: readonly Limit[]) => limits.forEach(limit => { localEntry(limit).count += limit.cost })

/** The shared verdict, or null when there is none to be had. */
async function askStore(limits: readonly Limit[]): Promise<boolean | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  try {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await db
      .rpc('reserve_shared_limits', {
        p_buckets: limits.map(limit => limit.bucket),
        p_window_seconds: limits.map(limit => limit.windowSeconds),
        p_max: limits.map(limit => limit.max),
        p_cost: limits.map(limit => limit.cost),
      })
      .abortSignal(AbortSignal.timeout(STORE_TIMEOUT_MS))
    if (error) throw error
    return typeof data === 'boolean' ? data : null
  } catch (cause) {
    noteDatabaseUnavailable('The shared limits', cause)
    return null
  }
}

/** Takes from every limit, or from none. */
async function take(limits: readonly Limit[]): Promise<boolean> {
  const shared = await askStore(limits)
  if (shared === false) return false
  if (shared === null && !fitsLocally(limits)) return false
  // Counted here even when the store granted it, so losing the store does not start the count again
  countLocally(limits)
  return true
}

/** Sets aside this many model calls for a route; false when they are not to be made. */
export function reserve(route: ModelRoute, calls = 1): Promise<boolean> {
  return take([
    { bucket: route, windowSeconds: HOUR_SECONDS, max: HOURLY_CALLS_PER_ROUTE, cost: calls },
    { bucket: 'all-models', windowSeconds: DAY_SECONDS, max: DAILY_MODEL_CALLS, cost: calls },
  ])
}

/** Sets aside characters of bought speech; false when the day's are spent. */
export function reserveSpeech(characters: number): Promise<boolean> {
  return take([{ bucket: 'speech-characters', windowSeconds: DAY_SECONDS, max: TTS_DAILY_CHARACTER_BUDGET, cost: characters }])
}

export function reserveFeedbackIssue(): Promise<boolean> {
  return take([{ bucket: 'feedback-issues', windowSeconds: DAY_SECONDS, max: DAILY_FEEDBACK_ISSUES, cost: 1 }])
}
