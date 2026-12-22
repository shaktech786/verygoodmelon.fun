import { NextRequest, NextResponse } from 'next/server'
import { GEMINI_MODEL, MINIMAL_THINKING, getGemini } from '@/lib/ai/gemini'
import { MAX_NAME_WORDS, isConceptName, pointsAtHarm } from '@/lib/games/idea-lab/make-idea'
import { findTraits, ideaKey, keepTraits } from '@/lib/games/idea-lab/shared-lab'
import { buildSortPrompt } from '@/lib/games/idea-lab/sort-prompt'
import { asTraits, handWrittenTraits, type Traits } from '@/lib/games/idea-lab/traits'

// A cabinet asks about the ideas it holds, a screenful at a time
const MAX_NAMES = 40
// Sorting a new idea costs a little model time, so one request sorts a handful and the rest wait for the next
const MAX_NEW = 12
const NO_STORE = { 'Cache-Control': 'no-store' }

const isSortable = (value: unknown): value is string =>
  isConceptName(value) && value.trim().split(/\s+/).length <= MAX_NAME_WORDS + 1 && !pointsAtHarm(value)

/** Asks for a family and a weight for each idea; an idea with no usable answer is simply left out. */
async function sort(names: readonly string[]): Promise<{ name: string; traits: Traits }[]> {
  const result = await (await getGemini('idea-lab-traits')).models.generateContent({
    model: GEMINI_MODEL,
    contents: buildSortPrompt(names),
    config: { temperature: 0.2, topP: 0.9, maxOutputTokens: 600, ...MINIMAL_THINKING },
  })
  const jsonMatch = (result.text ?? '').match(/\{[\s\S]*\}/)
  if (!jsonMatch) throw new Error('Invalid sorting format')
  const parsed: unknown = JSON.parse(jsonMatch[0])
  if (typeof parsed !== 'object' || parsed === null) throw new Error('Invalid sorting format')

  const byKey = new Map(Object.entries(parsed).map(([name, value]) => [ideaKey(name), asTraits(value)]))
  return names.flatMap((name) => {
    const traits = byKey.get(ideaKey(name))
    return traits ? [{ name, traits }] : []
  })
}

/**
 * What kind of idea each of these is, and how it sits: a hand-written idea from the game's own table,
 * any other from the shared lab, which sorts an idea once and keeps that for every player.
 * An idea that cannot be sorted right now comes back as null and is asked about again another time.
 */
export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null)
  const given = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).names : undefined
  if (!Array.isArray(given) || given.length === 0 || given.length > MAX_NAMES || !given.every(isConceptName)) {
    return NextResponse.json({ error: 'A short list of concepts is required' }, { status: 400, headers: NO_STORE })
  }

  const names = [...new Set(given.map(name => name.trim()))]
  const traits: Record<string, Traits | null> = {}
  for (const name of names) traits[name] = handWrittenTraits(name) ?? null

  const madeUp = names.filter(name => traits[name] === null && isSortable(name))
  const kept = await findTraits(madeUp)
  for (const name of madeUp) traits[name] = kept.get(ideaKey(name)) ?? null

  const unsorted = madeUp.filter(name => traits[name] === null).slice(0, MAX_NEW)
  if (unsorted.length > 0) {
    try {
      const sorted = await sort(unsorted)
      const now = await keepTraits(sorted)
      // What the lab now keeps wins; when it could not keep anything, this sorting still serves this player for now
      for (const { name, traits: fresh } of sorted) traits[name] = now.get(ideaKey(name)) ?? fresh
    } catch (error) {
      console.error('Idea Lab sorting error:', error)
    }
  }

  return NextResponse.json({ traits }, { headers: NO_STORE })
}
