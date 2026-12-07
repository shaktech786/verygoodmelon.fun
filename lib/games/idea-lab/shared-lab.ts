import { createClient } from '@supabase/supabase-js'
import { noteDatabaseUnavailable } from '@/lib/supabase/unavailable'
import { asTraits, type Traits } from './traits'

/**
 * The lab every player shares: one answer per pair of ideas, and a count of how many players have
 * reached each idea and each pair. Nothing kept here describes a person: there is no player id.
 *
 * Recipes are kept for good. Finds are counted per season, so starting a new season opens every
 * "first find" again while every recipe stays. Change this one word to start a new season.
 */
export const FIND_SEASON = 'beta'

/** A shared answer, and whether this player is the first of the season to make the pair. */
export interface SharedMix {
  name: string
  emoji: string
  description: string
  firstMix: boolean
}

// The shared lab is a nicety: a slow database must never hold up a mix that the model could answer.
const DATABASE_TIMEOUT_MS = 2500

/** The same idea however it was typed: "Quiet  Intensity" and "quiet intensity" are one. */
export const ideaKey = (name: string) => name.trim().toLowerCase().replace(/[\s-]+/g, ' ').replace(/’/g, '\'')

/** The pair in either order. Idea names hold no '+', so two pairs never share a key. */
export const pairKey = (first: string, second: string) => [ideaKey(first), ideaKey(second)].sort().join('+')

/** A tool used on one idea. Idea names hold no '>', so a tool's work never shares a key with a pair. */
export const toolKey = (tool: string, idea: string) => `${tool}>${ideaKey(idea)}`

function database() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

interface MixRow {
  idea_name: string
  idea_emoji: string
  mix_description: string
  mix_ordinal: number
}

const isMixRow = (row: unknown): row is MixRow => {
  if (typeof row !== 'object' || row === null) return false
  const { idea_name, idea_emoji, mix_description, mix_ordinal } = row as Record<string, unknown>
  return typeof idea_name === 'string' && typeof idea_emoji === 'string'
    && typeof mix_description === 'string' && typeof mix_ordinal === 'number'
}

/** Runs one database function, answering null when the lab has no database or it does not reply in time. */
async function call(name: string, args: Record<string, unknown>): Promise<unknown> {
  const db = database()
  if (!db) return null
  try {
    const { data, error } = await db.rpc(name, args).abortSignal(AbortSignal.timeout(DATABASE_TIMEOUT_MS))
    if (error) throw error
    return data
  } catch (cause) {
    noteDatabaseUnavailable('The Alchemist\'s shared lab', cause)
    return null
  }
}

function asSharedMix(data: unknown): SharedMix | null {
  const row = Array.isArray(data) ? data[0] : data
  if (!isMixRow(row)) return null
  return { name: row.idea_name, emoji: row.idea_emoji, description: row.mix_description, firstMix: row.mix_ordinal === 1 }
}

/** What this pair, or this tool on this idea, already makes for everyone; null when nobody has made it (or the lab cannot say). */
export async function findSharedMix(key: string): Promise<SharedMix | null> {
  return asSharedMix(await call('alchemist_shared_mix', { p_pair_key: key, p_season: FIND_SEASON }))
}

/**
 * Keeps a new mix for everyone and answers with what is now the shared answer for the pair, which
 * is another player's if they mixed it a moment sooner. Null when the lab could not keep it.
 */
export async function saveSharedMix(
  key: string,
  parts: readonly [string, string],
  result: { name: string; emoji: string; description: string },
  handWritten: boolean,
): Promise<SharedMix | null> {
  return asSharedMix(await call('alchemist_save_mix', {
    p_pair_key: key,
    p_first: parts[0].trim(),
    p_second: parts[1].trim(),
    p_idea_key: ideaKey(result.name),
    p_name: result.name,
    p_emoji: result.emoji,
    p_description: result.description,
    p_hand_written: handWritten,
    p_season: FIND_SEASON,
  }))
}

/**
 * Counts a player reaching an idea for the first time, and answers with their place among this
 * season's finders (1 is the first). Null when that mix does not make that idea, the idea is a
 * hand-written one, or the lab cannot say.
 */
export async function countIdeaFind(key: string, name: string): Promise<number | null> {
  const place = await call('alchemist_found_idea', {
    p_pair_key: key,
    p_idea_key: ideaKey(name),
    p_season: FIND_SEASON,
  })
  return typeof place === 'number' && Number.isInteger(place) && place > 0 ? place : null
}

interface TraitsRow {
  idea_key: string
  family: string
  weight: string
}

function asTraitsMap(data: unknown): Map<string, Traits> {
  const kept = new Map<string, Traits>()
  if (!Array.isArray(data)) return kept
  for (const row of data as Partial<TraitsRow>[]) {
    const traits = asTraits(row)
    if (typeof row?.idea_key === 'string' && traits) kept.set(row.idea_key, traits)
  }
  return kept
}

/** The sorting the shared lab already keeps for these ideas, by idea key; empty when it keeps none or cannot say. */
export async function findTraits(names: readonly string[]): Promise<Map<string, Traits>> {
  if (names.length === 0) return new Map()
  return asTraitsMap(await call('alchemist_idea_traits', { p_keys: names.map(ideaKey) }))
}

/**
 * Keeps a sorting for each idea that has none, and answers with what is now kept for all of them:
 * an idea another player sorted a moment sooner keeps theirs. Empty when the lab could not keep any.
 */
export async function keepTraits(sorted: readonly { name: string; traits: Traits }[]): Promise<Map<string, Traits>> {
  if (sorted.length === 0) return new Map()
  return asTraitsMap(await call('alchemist_sort_ideas', {
    p_keys: sorted.map(({ name }) => ideaKey(name)),
    p_families: sorted.map(({ traits }) => traits.family),
    p_weights: sorted.map(({ traits }) => traits.weight),
  }))
}

const asCount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null

/** Counts one more player answering that day's riddle; how many have now, or null when the lab cannot say. */
export async function countDailySolve(day: string): Promise<number | null> {
  return asCount(await call('alchemist_daily_solved', { p_day: day }))
}

/** How many players have answered that day's riddle so far; null when the lab cannot say. */
export async function dailySolvers(day: string): Promise<number | null> {
  return asCount(await call('alchemist_daily_solvers', { p_day: day }))
}

/** How many made-up ideas players have made in one family and weight. */
export interface WorldCell extends Traits {
  ideas: number
}

/** The shape of everything players have made up, cell by cell; empty when nothing is sorted yet or the lab cannot say. */
export async function worldShape(): Promise<WorldCell[]> {
  const data = await call('alchemist_world', {})
  if (!Array.isArray(data)) return []
  return data.flatMap((row: unknown) => {
    const traits = asTraits(row)
    const ideas = asCount((row as { ideas?: unknown } | null)?.ideas)
    return traits && ideas ? [{ ...traits, ideas }] : []
  })
}

export interface NamedIdea {
  name: string
  emoji: string
}

/** The newest made-up ideas, newest first. */
export async function latestIdeas(limit: number): Promise<NamedIdea[]> {
  const data = await call('alchemist_latest', { p_limit: limit })
  if (!Array.isArray(data)) return []
  return data.flatMap((row: unknown) => {
    const { idea_name, idea_emoji } = (typeof row === 'object' && row !== null ? row : {}) as Record<string, unknown>
    return typeof idea_name === 'string' && typeof idea_emoji === 'string' ? [{ name: idea_name, emoji: idea_emoji }] : []
  })
}

/** A made-up idea by name, with the line from the first mix that made it; null when nobody has made it (or the lab cannot say). */
export async function findSharedIdea(name: string): Promise<(NamedIdea & { description: string }) | null> {
  const data = await call('alchemist_gift', { p_idea_key: ideaKey(name) })
  const row: unknown = Array.isArray(data) ? data[0] : data
  const { idea_name, idea_emoji, mix_description } = (typeof row === 'object' && row !== null ? row : {}) as Record<string, unknown>
  if (typeof idea_name !== 'string' || typeof idea_emoji !== 'string' || typeof mix_description !== 'string') return null
  return { name: idea_name, emoji: idea_emoji, description: mix_description }
}

/**
 * Counts a player among the finders of each idea they already hold, in one call, and answers with their
 * place for each idea the lab could count. An idea that pair does not really make, or a hand-written
 * one, is left out. Null when the lab cannot say at all, so the browser knows to ask again another day.
 */
export async function countIdeaFinds(claims: readonly { key: string; name: string }[]): Promise<Map<string, number> | null> {
  if (claims.length === 0) return new Map()
  const data = await call('alchemist_found_ideas', {
    p_pair_keys: claims.map(claim => claim.key),
    p_idea_keys: claims.map(claim => ideaKey(claim.name)),
    p_season: FIND_SEASON,
  })
  if (!Array.isArray(data)) return null
  const places = new Map<string, number>()
  for (const row of data as unknown[]) {
    const { idea_key, place } = (typeof row === 'object' && row !== null ? row : {}) as Record<string, unknown>
    if (typeof idea_key === 'string' && typeof place === 'number' && Number.isInteger(place) && place > 0) places.set(idea_key, place)
  }
  return places
}
