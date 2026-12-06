import { describe, it, expect } from 'vitest'
import { EARLY_FIND_PLACES, findSentence, findTier } from '@/lib/games/idea-lab/finds'
import { parseDiscoveries, parseFirstMixes } from '@/lib/games/idea-lab/progress'

describe('where a player stands among an idea’s finders', () => {
  it('names the first, the early and everyone after', () => {
    expect(findTier(1)).toBe('first')
    expect(findTier(2)).toBe('early')
    expect(findTier(EARLY_FIND_PLACES)).toBe('early')
    expect(findTier(EARLY_FIND_PLACES + 1)).toBe('shared')
    expect(findTier(4212)).toBe('shared')
  })

  it('says nothing about an idea with no place', () => {
    expect(findTier(undefined)).toBeNull()
    expect(findTier(0)).toBeNull()
    expect(findSentence(undefined)).toBe('')
  })

  it('puts it in one plain sentence', () => {
    expect(findSentence(1)).toBe('Nobody had reached this idea before you.')
    expect(findSentence(2)).toBe('Only 1 other player had reached this before you.')
    expect(findSentence(4)).toBe('Only 3 other players had reached this before you.')
    expect(findSentence(38)).toBe('37 other players had found this too.')
  })
})

describe('saved finds', () => {
  it('keeps an idea’s place when the save is read back', () => {
    const saved = JSON.stringify([{ id: 'resolve', name: 'Resolve', emoji: '🪨', description: 'A line.', found: 1 }])
    expect(parseDiscoveries(saved)).toEqual([{ id: 'resolve', name: 'Resolve', emoji: '🪨', description: 'A line.', found: 1 }])
  })

  it('reads a save from before finds were counted exactly as it was', () => {
    const saved = JSON.stringify([
      { id: 'jealousy', name: 'Jealousy', emoji: '💚', description: 'When love fears loss.' },
      { id: 'dread', name: 'Dread', emoji: '⏳' },
    ])
    expect(parseDiscoveries(saved)).toEqual([
      { id: 'jealousy', name: 'Jealousy', emoji: '💚', description: 'When love fears loss.' },
      { id: 'dread', name: 'Dread', emoji: '⏳' },
    ])
  })

  it('drops a place that is not a whole number from one up, and keeps the idea', () => {
    const saved = JSON.stringify([
      { id: 'a', name: 'A', emoji: '✨', found: 0 },
      { id: 'b', name: 'B', emoji: '✨', found: 'first' },
      { id: 'c', name: 'C', emoji: '✨', found: 2.5 },
    ])
    expect(parseDiscoveries(saved)).toEqual([
      { id: 'a', name: 'A', emoji: '✨' },
      { id: 'b', name: 'B', emoji: '✨' },
      { id: 'c', name: 'C', emoji: '✨' },
    ])
  })

  it('reads the pairs a player mixed first, and an absent or damaged list as none', () => {
    expect(parseFirstMixes('["dread+hope", 7, "fear+will"]')).toEqual(['dread+hope', 'fear+will'])
    expect(parseFirstMixes(null)).toEqual([])
    expect(parseFirstMixes('{not json')).toEqual([])
    expect(parseFirstMixes('"dread+hope"')).toEqual([])
  })
})
