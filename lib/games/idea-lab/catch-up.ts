import type { Concept } from './concepts'
import { TOOLS, toolConcept, toolOf } from './tools'
import { isMadeUp } from './world'

/** How an idea was made: two ideas mixed, or one tool used on one idea. */
export type Making = { concept1: string; concept2: string } | { tool: string; concept: string }

/** One idea a player holds and how they made it, for the lab to say where they stand among its finders. */
export type Claim = Making & { name: string }

/** One request catches up a screenful of ideas. */
export const CLAIMS_PER_ASK = 40

const TOOL_CONCEPTS = TOOLS.map(toolConcept)

/** How this idea was made, read from the remembered combinations; null when the browser no longer knows. */
function makingOf(idea: Concept, combinations: Record<string, string>, concepts: readonly Concept[]): Making | null {
  const known = [...concepts, ...TOOL_CONCEPTS]
  for (const [key, resultId] of Object.entries(combinations)) {
    if (resultId !== idea.id) continue
    const parts = key.split('+')
    if (parts.length !== 2) continue
    const first = known.find(c => c.id === parts[0])
    const second = known.find(c => c.id === parts[1])
    if (!first || !second) continue
    const tool = toolOf(first) ?? toolOf(second)
    if (!tool) return { concept1: first.name, concept2: second.name }
    const subject = toolOf(first) ? second : first
    if (!toolOf(subject)) return { tool: tool.id, concept: subject.name }
  }
  return null
}

/**
 * The ideas a player holds that the lab has never been asked about: made up rather than hand-written,
 * made at this bench rather than given, with no place among their finders yet. These are the ideas of a
 * page that was left open through an update, or of a find that could not be sent at the time.
 * `asked` is every idea already asked about, so each is asked about once.
 */
export function unclaimed(
  discoveries: readonly Concept[],
  combinations: Record<string, string>,
  concepts: readonly Concept[],
  asked: readonly string[],
): { id: string; claim: Claim }[] {
  return discoveries.flatMap((idea) => {
    if (idea.found || idea.gifted || !isMadeUp(idea) || asked.includes(idea.id)) return []
    const making = makingOf(idea, combinations, concepts)
    return making ? [{ id: idea.id, claim: { ...making, name: idea.name } }] : []
  })
}

/** A reply from the claims route: a place for each idea it could count, or null when the lab could not say at all. */
export function parsePlaces(value: unknown): Map<string, number> | null {
  const places: unknown = typeof value === 'object' && value !== null ? (value as { places?: unknown }).places : null
  if (typeof places !== 'object' || places === null) return null
  return new Map(Object.entries(places).filter((entry): entry is [string, number] =>
    typeof entry[1] === 'number' && Number.isInteger(entry[1]) && entry[1] > 0))
}

/** What a player is told once, when the lab has caught up and some of their ideas turn out to be firsts. */
export const CAUGHT_UP_NOTE = 'The lab has caught up with your shelf. Ideas you reached before anyone else are now marked as first finds.'
