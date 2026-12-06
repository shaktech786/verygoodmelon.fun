import { describe, it, expect } from 'vitest'
import { BASE_CONCEPTS, HAND_WRITTEN_NAMES, findKnownCombination, findKnownResult } from '@/lib/games/idea-lab/concepts'
import { WORKS } from '@/lib/games/idea-lab/golds'
import { MIX_EXAMPLES, buildMixPrompt } from '@/lib/games/idea-lab/mix-prompt'

describe('The Alchemist open-ended mix', () => {
  it('names the two ideas being mixed', () => {
    const prompt = buildMixPrompt(' Grief ', 'Joy')

    expect(prompt).toContain('"Grief" and "Joy"')
  })

  it('reserves every starting idea and every hand-written result, each listed once', () => {
    expect(new Set(HAND_WRITTEN_NAMES).size).toBe(HAND_WRITTEN_NAMES.length)
    for (const concept of BASE_CONCEPTS) expect(HAND_WRITTEN_NAMES).toContain(concept.name)
    for (const first of BASE_CONCEPTS) {
      for (const second of BASE_CONCEPTS) {
        if (first.id === second.id) continue
        expect(HAND_WRITTEN_NAMES, `${first.name} + ${second.name}`).toContain(findKnownCombination(first.name, second.name)?.name)
      }
    }
  })

  it('reserves every gold, so a riddle is only ever answered by its own recipe', () => {
    const prompt = buildMixPrompt('Dread', 'Hope')

    for (const gold of WORKS.flat()) {
      expect(HAND_WRITTEN_NAMES, gold.name).toContain(gold.name)
      expect(prompt, gold.name).toContain(gold.name)
    }
  })

  it('shows a range of examples, hard and light, none of them a reserved name', () => {
    for (const example of MIX_EXAMPLES) {
      expect(findKnownResult(example.name), example.name).toBeUndefined()
      expect(findKnownCombination(example.first, example.second), example.name).toBeUndefined()
      expect(example.description.split(/\s+/).length, example.name).toBeLessThanOrEqual(16)
      expect(buildMixPrompt('Grief', 'Joy')).toContain(`${example.first} + ${example.second} = ${example.name}`)
    }
  })

  it('never promises that a heavy mix will come out lighter', () => {
    const prompt = buildMixPrompt('Love', 'Denial')

    expect(prompt).not.toMatch(/turns heavy feelings into/i)
    expect(prompt).toMatch(/a light idea does not cancel a heavy one/i)
    expect(prompt).toMatch(/calm and gentle/i)
    expect(prompt).toMatch(/never name or describe self-harm/i)
  })
})
