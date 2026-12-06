import { HAND_WRITTEN_NAMES, type Concept } from './concepts'
import { FAMILIES, WEIGHTS, traitsOf, type Family, type Weight } from './traits'

/** What the shared lab says about everything players have made up: a count per family and weight, and the newest names. */
export interface World {
  cells: { family: Family; weight: Weight; ideas: number }[]
  latest: { name: string; emoji: string }[]
}

export const EMPTY_WORLD: World = { cells: [], latest: [] }

/** The most marks one cell of the map ever draws, however large the lab grows. */
export const MAX_MARKS = 12

export type CellStanding = 'both' | 'yours' | 'others' | 'nobody'

export interface MapCell {
  family: Family
  weight: Weight
  /** Marks to draw: the player's own, filled, then everyone else's, open. */
  yours: number
  others: number
  standing: CellStanding
}

/** What a screen reader hears for a cell, and what a sighted player reads under an empty one. */
export const STANDING_WORDS: Record<CellStanding, string> = {
  both: 'Made by you and by others',
  yours: 'Made by you alone so far',
  others: 'Made by others, not yet by you',
  nobody: 'Nobody has made one yet',
}

const WRITTEN = new Set(HAND_WRITTEN_NAMES.map(name => name.toLowerCase()))

/** Whether a player made this idea up: the hand-written ones are the game's own, and are not on the map. */
export const isMadeUp = (idea: Concept) => !WRITTEN.has(idea.name.trim().toLowerCase())

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

/**
 * The map: five families by three weights. A mark is one idea while the lab is small; once any cell holds
 * more than a cell can draw, every cell is scaled against the fullest one, so the map keeps its shape at
 * any size and never becomes a wall of full cells. Where the player and others have both made ideas, each
 * always keeps at least one mark.
 */
export function mapCells(world: World, made: readonly Concept[]): MapCell[] {
  const count = (family: Family, weight: Weight) =>
    world.cells.find(cell => cell.family === family && cell.weight === weight)?.ideas ?? 0
  const mine = made.filter(isMadeUp)
  const fullest = Math.max(MAX_MARKS, ...world.cells.map(cell => cell.ideas))

  return FAMILIES.flatMap(family => WEIGHTS.map((weight): MapCell => {
    const held = mine.filter((idea) => {
      const traits = traitsOf(idea)
      return traits?.family === family && traits.weight === weight
    }).length
    // An idea made a moment ago may not be in the lab's count yet; it is still the player's
    const total = Math.max(count(family, weight), held)
    const everyoneElse = total - held
    if (total === 0) return { family, weight, yours: 0, others: 0, standing: 'nobody' }
    const marks = clamp(Math.round((MAX_MARKS * total) / fullest), 1, MAX_MARKS)
    if (held === 0) return { family, weight, yours: 0, others: marks, standing: 'others' }
    if (everyoneElse === 0) return { family, weight, yours: marks, others: 0, standing: 'yours' }
    const room = Math.max(marks, 2)
    const yours = clamp(Math.round((room * held) / total), 1, room - 1)
    return { family, weight, yours, others: room - yours, standing: 'both' }
  }))
}

/** A reply from the world route, read with care: anything malformed is left out. */
export function parseWorld(value: unknown): World {
  if (typeof value !== 'object' || value === null) return EMPTY_WORLD
  const { cells, latest } = value as Record<string, unknown>
  return {
    cells: (Array.isArray(cells) ? cells : []).flatMap((cell: unknown) => {
      const { family, weight, ideas } = (typeof cell === 'object' && cell !== null ? cell : {}) as Record<string, unknown>
      const known = FAMILIES.find(f => f === family)
      const sits = WEIGHTS.find(w => w === weight)
      return known && sits && typeof ideas === 'number' && Number.isInteger(ideas) && ideas > 0 ? [{ family: known, weight: sits, ideas }] : []
    }),
    latest: (Array.isArray(latest) ? latest : []).flatMap((idea: unknown) => {
      const { name, emoji } = (typeof idea === 'object' && idea !== null ? idea : {}) as Record<string, unknown>
      return typeof name === 'string' && name && typeof emoji === 'string' ? [{ name, emoji }] : []
    }),
  }
}
