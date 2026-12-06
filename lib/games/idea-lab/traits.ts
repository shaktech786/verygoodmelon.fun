import { HAND_WRITTEN_TRAITS } from './hand-written-traits'

/** What kind of idea it is. Character holds vices as well as virtues, which is why it is not called Virtue. */
export const FAMILIES = ['feeling', 'bond', 'character', 'force', 'insight'] as const
export type Family = (typeof FAMILIES)[number]

/** How an idea honestly sits with a person. */
export const WEIGHTS = ['light', 'bittersweet', 'heavy'] as const
export type Weight = (typeof WEIGHTS)[number]

export interface Traits {
  family: Family
  weight: Weight
}

export const FAMILY_LABELS: Record<Family, string> = {
  feeling: 'Feelings',
  bond: 'Bonds',
  character: 'Character',
  force: 'Forces',
  insight: 'Insights',
}

/** "A heavy feeling": the one-word kind used in a sentence about a single idea. */
export const FAMILY_NOUNS: Record<Family, string> = {
  feeling: 'feeling',
  bond: 'bond',
  character: 'trait of character',
  force: 'force',
  insight: 'insight',
}

/** What each family holds, in the words the sorter is given. */
export const FAMILY_MEANINGS: Record<Family, string> = {
  feeling: 'something felt',
  bond: 'something between people',
  character: 'a way of being or acting, good or bad',
  force: 'something that moves the world or a life',
  insight: 'something known, seen or believed',
}

export const isFamily = (value: unknown): value is Family => FAMILIES.some(family => family === value)
export const isWeight = (value: unknown): value is Weight => WEIGHTS.some(weight => weight === value)

export function asTraits(value: unknown): Traits | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { family, weight } = value as Record<string, unknown>
  return isFamily(family) && isWeight(weight) ? { family, weight } : undefined
}

const nameKey = (name: string) => name.trim().toLowerCase()
const WRITTEN = new Map(Object.entries(HAND_WRITTEN_TRAITS).map(([name, traits]) => {
  const [family, weight] = traits.split(' ')
  return [nameKey(name), { family, weight } as Traits]
}))

/** The traits of an idea the game answers for by hand; undefined for anything a mix or a tool made up. */
export const handWrittenTraits = (name: string): Traits | undefined => WRITTEN.get(nameKey(name))

/** An idea's traits: its own once the shared lab has sorted it, or the hand-written ones for a hand-written idea. */
export function traitsOf(idea: { name: string; family?: unknown; weight?: unknown }): Traits | undefined {
  return asTraits(idea) ?? handWrittenTraits(idea.name)
}

/** "A heavy feeling." */
export const describeTraits = ({ family, weight }: Traits) => `A ${weight} ${FAMILY_NOUNS[family]}.`
