import { describe, it, expect } from 'vitest'
import { HAND_WRITTEN_NAMES, type Concept } from '@/lib/games/idea-lab/concepts'
import { HAND_WRITTEN_TRAITS } from '@/lib/games/idea-lab/hand-written-traits'
import { parseDiscoveries } from '@/lib/games/idea-lab/progress'
import {
  SET_REWARDS, SORTING_FROM_IDEAS, earnedStarters, familySets, newlyWhole, stillToFind, unsorted, wholeSets,
} from '@/lib/games/idea-lab/sets'
import { buildSortPrompt } from '@/lib/games/idea-lab/sort-prompt'
import { FAMILIES, WEIGHTS, asTraits, describeTraits, handWrittenTraits, traitsOf } from '@/lib/games/idea-lab/traits'

const idea = (name: string, extra: Partial<Concept> = {}): Concept => ({ id: name.toLowerCase(), name, emoji: '✨', ...extra })
/** Hand-written ideas with nothing in common, to fill a cabinet without touching the family under test. */
const FILLER = ['Wisdom', 'Legacy', 'Trust', 'Patience', 'Storm'].map(name => idea(name))

describe('the hand-written ideas’ traits', () => {
  it('gives every idea the game answers for by hand a family and a weight, and no other idea', () => {
    expect(HAND_WRITTEN_NAMES.filter(name => !handWrittenTraits(name))).toEqual([])
    expect(Object.keys(HAND_WRITTEN_TRAITS).filter(name => !HAND_WRITTEN_NAMES.includes(name))).toEqual([])
  })

  it('uses only the families and weights the lab knows', () => {
    for (const traits of Object.values(HAND_WRITTEN_TRAITS)) {
      const [family, weight] = traits.split(' ')
      expect(FAMILIES).toContain(family)
      expect(WEIGHTS).toContain(weight)
    }
  })

  it('does not call everything light: hard ideas are heavy and mixed ones bittersweet', () => {
    expect(handWrittenTraits('Grief')).toEqual({ family: 'feeling', weight: 'heavy' })
    expect(handWrittenTraits('nostalgia')).toEqual({ family: 'feeling', weight: 'bittersweet' })
    expect(handWrittenTraits('Denial')).toEqual({ family: 'character', weight: 'heavy' })
    expect(handWrittenTraits(' Mortality ')).toEqual({ family: 'insight', weight: 'heavy' })
  })

  it('leaves an idea a mix made up to the shared lab', () => {
    expect(handWrittenTraits('Suspense')).toBeUndefined()
    expect(traitsOf(idea('Suspense'))).toBeUndefined()
    expect(traitsOf(idea('Suspense', { family: 'feeling', weight: 'bittersweet' }))).toEqual({ family: 'feeling', weight: 'bittersweet' })
  })

  it('reads traits only when both are ones it knows', () => {
    expect(asTraits({ family: 'bond', weight: 'heavy' })).toEqual({ family: 'bond', weight: 'heavy' })
    expect(asTraits({ family: 'mood', weight: 'heavy' })).toBeUndefined()
    expect(asTraits({ family: 'bond' })).toBeUndefined()
    expect(asTraits(null)).toBeUndefined()
    expect(describeTraits({ family: 'character', weight: 'heavy' })).toBe('A heavy trait of character.')
  })
})

describe('families and what makes one whole', () => {
  const feelings = [idea('Jealousy'), idea('Yearning'), idea('Awe')]

  it('groups made ideas by family, in the lab’s order, leaving out families with nothing in them', () => {
    const sets = familySets([idea('Wisdom'), idea('Jealousy'), idea('Trust'), idea('Grief')])
    expect(sets.map(set => set.label)).toEqual(['Feelings', 'Bonds', 'Insights'])
    expect(sets[0].ideas.map(made => made.name)).toEqual(['Jealousy', 'Grief'])
  })

  it('says which weights a family still lacks, in words and never in numbers', () => {
    const [set] = familySets([idea('Jealousy')])
    expect(set.missing).toEqual(['light', 'bittersweet'])
    expect(stillToFind(set.missing)).toBe('Still to find: a light one and a bittersweet one.')
    expect(stillToFind(['heavy'])).toBe('Still to find: a heavy one.')
    expect(stillToFind(['light', 'bittersweet', 'heavy'])).toBe('Still to find: a light one, a bittersweet one and a heavy one.')
    expect(stillToFind([])).toBe('')
    for (const weights of [['heavy'], ['light', 'heavy'], [...WEIGHTS]] as const) expect(stillToFind(weights)).not.toMatch(/\d/)
  })

  it('makes a family whole with one light, one bittersweet and one heavy idea', () => {
    const [set] = familySets(feelings)
    expect(set.whole).toBe(true)
    expect(set.reward.name).toBe('Longing')
  })

  it('has no families at all until the cabinet has grown enough to sort', () => {
    expect(feelings.length).toBeLessThan(SORTING_FROM_IDEAS)
    expect(wholeSets(feelings)).toEqual([])
    expect(earnedStarters(feelings)).toEqual([])
    expect(earnedStarters([...feelings, ...FILLER]).map(starter => starter.name)).toEqual(['Longing'])
  })

  it('gives a whole family’s starting idea once, and not to someone who already made it themselves', () => {
    const made = [...feelings, ...FILLER]
    expect(earnedStarters([...made, idea('Longing', { family: 'feeling', weight: 'bittersweet' })])).toEqual([])
  })

  it('notices a family made whole by one more idea, or by the cabinet starting to sort', () => {
    const before = [idea('Jealousy'), idea('Yearning'), ...FILLER]
    expect(newlyWhole(before, [...before, idea('Awe')]).map(set => set.family)).toEqual(['feeling'])
    expect(newlyWhole(before, [...before, idea('Grief')])).toEqual([])
    expect(newlyWhole(feelings, [...feelings, ...FILLER]).map(set => set.family)).toEqual(['feeling'])
    expect(newlyWhole([...feelings, ...FILLER], [...feelings, ...FILLER, idea('Grief')])).toEqual([])
  })

  it('counts an idea the shared lab sorted the same as a hand-written one', () => {
    const made = [idea('Trust'), idea('Promise'), idea('Suspicion', { family: 'bond', weight: 'heavy' }), ...FILLER]
    expect(wholeSets(made).map(set => set.family)).toContain('bond')
    expect(unsorted([...made, idea('Suspense')]).map(loose => loose.name)).toEqual(['Suspense'])
  })

  it('rewards with starting ideas that are new to the game, one per family', () => {
    for (const family of FAMILIES) {
      const reward = SET_REWARDS[family]
      expect(HAND_WRITTEN_NAMES).not.toContain(reward.name)
      expect(reward.isBase).toBe(true)
      expect(reward.family).toBe(family)
    }
    expect(new Set(Object.values(SET_REWARDS).map(reward => reward.id)).size).toBe(FAMILIES.length)
  })
})

describe('saved traits', () => {
  it('keeps an idea’s family and weight when the save is read back, and drops traits it does not know', () => {
    const saved = JSON.stringify([
      { id: 'suspense', name: 'Suspense', emoji: '⏳', family: 'feeling', weight: 'bittersweet' },
      { id: 'dread', name: 'Dread', emoji: '🌑', family: 'mood', weight: 'heavy' },
      { id: 'resolve', name: 'Resolve', emoji: '🪨' },
    ])
    expect(parseDiscoveries(saved)).toEqual([
      { id: 'suspense', name: 'Suspense', emoji: '⏳', family: 'feeling', weight: 'bittersweet' },
      { id: 'dread', name: 'Dread', emoji: '🌑' },
      { id: 'resolve', name: 'Resolve', emoji: '🪨' },
    ])
  })
})

describe('what the sorter is asked', () => {
  it('names every idea, every family and weight, and asks for weight honestly', () => {
    const prompt = buildSortPrompt(['Dread', 'Quiet Intensity'])
    expect(prompt).toContain('Ideas: Dread, Quiet Intensity')
    for (const family of FAMILIES) expect(prompt).toContain(`${family} (`)
    expect(prompt).toContain('light, bittersweet, heavy')
    expect(prompt).toContain('Do not soften a hard idea or darken a gentle one')
    expect(prompt).toContain('never as a safe middle')
  })
})
