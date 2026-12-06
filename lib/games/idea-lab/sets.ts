import type { Concept } from './concepts'
import { FAMILIES, FAMILY_LABELS, WEIGHTS, traitsOf, type Family, type Weight } from './traits'

/** The cabinet stays one plain shelf until it holds this many ideas; after that it sorts them by family. */
export const SORTING_FROM_IDEAS = 5

/**
 * A family is whole once the player has made a light idea, a bittersweet one and a heavy one in it.
 * Each whole family gives one new starting idea: more to mix with, and nothing to compare with anyone.
 */
export const SET_REWARDS: Record<Family, Concept> = {
  feeling: { id: 'longing', name: 'Longing', emoji: '🌙', isBase: true, family: 'feeling', weight: 'bittersweet' },
  bond: { id: 'home', name: 'Home', emoji: '🏡', isBase: true, family: 'bond', weight: 'light' },
  character: { id: 'kindness', name: 'Kindness', emoji: '🫶', isBase: true, family: 'character', weight: 'light' },
  force: { id: 'luck', name: 'Luck', emoji: '🍀', isBase: true, family: 'force', weight: 'bittersweet' },
  insight: { id: 'doubt', name: 'Doubt', emoji: '🌫️', isBase: true, family: 'insight', weight: 'heavy' },
}

export interface FamilySet {
  family: Family
  label: string
  /** The made ideas of this family, in the order given. */
  ideas: Concept[]
  /** The weights still to find, in the order light, bittersweet, heavy. */
  missing: Weight[]
  whole: boolean
  reward: Concept
}

/** Every family the player has made at least one idea in, in the lab's fixed order. Starting ideas never count. */
export function familySets(made: readonly Concept[]): FamilySet[] {
  return FAMILIES.map((family) => {
    const ideas = made.filter(idea => traitsOf(idea)?.family === family)
    const held = new Set(ideas.map(idea => traitsOf(idea)?.weight))
    const missing = WEIGHTS.filter(weight => !held.has(weight))
    return { family, label: FAMILY_LABELS[family], ideas, missing, whole: missing.length === 0, reward: SET_REWARDS[family] }
  }).filter(set => set.ideas.length > 0)
}

/** The ideas the lab cannot place yet: made, but not sorted by the shared lab so far. */
export const unsorted = (made: readonly Concept[]) => made.filter(idea => !traitsOf(idea))

/** Whether the cabinet has grown enough to sort itself: before that there are no families and nothing to make whole. */
export const isSorting = (made: readonly Concept[]) => made.length >= SORTING_FROM_IDEAS

/** The families this player has made whole. */
export function wholeSets(made: readonly Concept[]): FamilySet[] {
  return isSorting(made) ? familySets(made).filter(set => set.whole) : []
}

/** The families made whole between one state of the cabinet and the next. */
export function newlyWhole(before: readonly Concept[], after: readonly Concept[]): FamilySet[] {
  const already = new Set(wholeSets(before).map(set => set.family))
  return wholeSets(after).filter(set => !already.has(set.family))
}

/**
 * The starting ideas this player has earned by making families whole. One the player has already
 * made for themselves is left out: it is on their shelf as their own.
 */
export function earnedStarters(made: readonly Concept[]): Concept[] {
  const owned = new Set(made.map(idea => idea.name.toLowerCase()))
  return wholeSets(made).filter(set => !owned.has(set.reward.name.toLowerCase())).map(set => set.reward)
}

/** What the live region says when a family is made whole. */
export const wholeAnnouncement = (set: FamilySet) => `A family is whole: ${set.label}. ${set.reward.name} has joined your concepts.`

const NEEDS: Record<Weight, string> = { light: 'a light one', bittersweet: 'a bittersweet one', heavy: 'a heavy one' }

/** "Still to find: a bittersweet one and a heavy one." Never a number: the site keeps counts of what is left out of sight. */
export function stillToFind(missing: readonly Weight[]): string {
  if (missing.length === 0) return ''
  const needs = missing.map(weight => NEEDS[weight])
  const listed = needs.length === 1 ? needs[0] : `${needs.slice(0, -1).join(', ')} and ${needs[needs.length - 1]}`
  return `Still to find: ${listed}.`
}
