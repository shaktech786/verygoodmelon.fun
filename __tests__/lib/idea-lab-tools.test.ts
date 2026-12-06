import { describe, it, expect } from 'vitest'
import { HAND_WRITTEN_NAMES } from '@/lib/games/idea-lab/concepts'
import { GOLD_NAMES, buildToolPrompt } from '@/lib/games/idea-lab/tool-prompt'
import { TOOLS, arrivedTools, isToolId, nextToolHint, toolConcept, toolOf } from '@/lib/games/idea-lab/tools'

const ids = (ideas: number, workDone: boolean) => arrivedTools(ideas, workDone).map(tool => tool.id)

describe('when the lab’s tools arrive', () => {
  it('opens with no tools at all, so a first visit has one move', () => {
    expect(ids(0, false)).toEqual([])
    expect(ids(9, false)).toEqual([])
  })

  it('brings Distill at ten ideas and Age at twenty-five', () => {
    expect(ids(10, false)).toEqual(['distill'])
    expect(ids(24, false)).toEqual(['distill'])
    expect(ids(25, false)).toEqual(['distill', 'age'])
  })

  it('brings Invert when the first Work is finished, however many ideas that took', () => {
    expect(ids(12, true)).toEqual(['distill', 'invert'])
    expect(ids(40, true)).toEqual(['distill', 'age', 'invert'])
  })

  it('says nothing about tools to a brand-new player, then one quiet line about the nearest, never a countdown', () => {
    expect(nextToolHint(0, false)).toBe('')
    expect(nextToolHint(2, false)).toBe('')
    expect(nextToolHint(3, false)).toBe('Keep making ideas and a new tool will arrive.')
    expect(nextToolHint(7, false)).toBe('A new tool is close. Keep mixing.')
    expect(nextToolHint(10, false)).toBe('Keep making ideas and a new tool will arrive.')
    expect(nextToolHint(30, false)).toBe('Find all seven golds and a new tool will arrive.')
    expect(nextToolHint(30, true)).toBe('')
    for (let ideas = 0; ideas < 40; ideas++) expect(nextToolHint(ideas, false)).not.toMatch(/\d/)
  })
})

describe('a tool on the bench', () => {
  it('takes an idea’s shape under an id no idea can have', () => {
    for (const tool of TOOLS) {
      const onBench = toolConcept(tool)
      expect(onBench.id).toBe(`tool:${tool.id}`)
      expect(toolOf(onBench)).toBe(tool)
    }
    expect(toolOf({ id: 'distill' })).toBeUndefined()
    expect(toolOf({ id: 'tool:unknown' })).toBeUndefined()
    expect(toolOf(undefined)).toBeUndefined()
  })

  it('is told apart from anything else a request might send', () => {
    expect(isToolId('distill')).toBe(true)
    expect(isToolId('age')).toBe(true)
    expect(isToolId('invert')).toBe(true)
    expect(isToolId('melt')).toBe(false)
    expect(isToolId(undefined)).toBe(false)
  })
})

describe('what a tool is asked', () => {
  it.each(TOOLS.map(tool => tool.id))('%s names the idea and never asks for a silver lining', (tool) => {
    const prompt = buildToolPrompt(tool, '  Loyalty ')
    expect(prompt).toContain('"Loyalty"')
    expect(prompt).toContain('Never add a silver lining')
    expect(prompt).toContain('never force gloom')
    expect(prompt).toContain('Respond with only this JSON')
  })

  it('tells Age that time ripens as often as it wears down, and Invert that opposites fall either way', () => {
    const age = buildToolPrompt('age', 'Grudge')
    expect(age).toContain('Time is not kind or cruel')
    expect(age).toContain('let a light idea ripen at least as often as it sours')
    expect(age).toContain('never a general ending such as Isolation')
    expect(buildToolPrompt('invert', 'Trust')).toContain('A light idea has a dark opposite and a dark idea a light one')
    expect(buildToolPrompt('distill', 'Ritual')).toContain('simpler and more basic')
  })

  it('keeps every gold out of reach, so a riddle is only ever answered by its own recipe', () => {
    const prompt = buildToolPrompt('invert', 'Grief')
    expect(GOLD_NAMES).toHaveLength(14)
    for (const gold of GOLD_NAMES) expect(prompt).toContain(gold)
    expect(GOLD_NAMES.every(gold => HAND_WRITTEN_NAMES.includes(gold))).toBe(true)
  })

  it('never shows a gold as an example of a good answer', () => {
    for (const tool of TOOLS) {
      const examples = buildToolPrompt(tool.id, 'Loyalty').split('Examples of the range:')[1]
      for (const line of examples.split('\n').filter(example => example.includes(' = '))) {
        const answer = line.split(' = ')[1].split(':')[0]
        expect(GOLD_NAMES).not.toContain(answer)
      }
    }
  })

  it('steers a second try away from what was turned down the first time', () => {
    expect(buildToolPrompt('invert', 'Grief', ['Joy'])).toMatch(/must not be any of these names: .*Joy\./)
  })
})
