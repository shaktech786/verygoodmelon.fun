import { describe, it, expect } from 'vitest'
import { BASE_CONCEPTS, findKnownCombination } from '@/lib/games/idea-lab/concepts'
import {
  DAILY_NAMED_AFTER, DAILY_PLAINER_AFTER, DAILY_RIDDLES, afterMix, answersDaily, dailyLevel, dayKey, freshDaily, namedClue,
  parseDaily, riddleFor,
} from '@/lib/games/idea-lab/daily'
import { isGoldInAnyWork } from '@/lib/games/idea-lab/golds'
import { readsAsCounter } from '../e2e/helpers/counters'

const BASE_NAMES = BASE_CONCEPTS.map(concept => concept.name)
const named = (text: string, word: string) => new RegExp(`\\b${word}\\b`, 'i').test(text)

describe('the daily riddles', () => {
  it('has four weeks of them, no answer and no pair used twice', () => {
    expect(DAILY_RIDDLES.length).toBeGreaterThanOrEqual(28)
    expect(new Set(DAILY_RIDDLES.map(riddle => riddle.answer)).size).toBe(DAILY_RIDDLES.length)
    expect(new Set(DAILY_RIDDLES.map(riddle => [...riddle.pair].sort().join('+'))).size).toBe(DAILY_RIDDLES.length)
  })

  it('hides two different starting ideas that make the answer by hand, so anyone can solve it on any visit', () => {
    for (const { answer, pair } of DAILY_RIDDLES) {
      expect(BASE_NAMES, answer).toContain(pair[0])
      expect(BASE_NAMES, answer).toContain(pair[1])
      expect(pair[0], answer).not.toBe(pair[1])
      expect(findKnownCombination(pair[0], pair[1])?.name, answer).toBe(answer)
    }
  })

  it('leaves the golds to the Works', () => {
    expect(DAILY_RIDDLES.filter(riddle => isGoldInAnyWork(riddle.answer))).toEqual([])
  })

  it('names no starting idea and no answer in the riddle or its plainer line', () => {
    for (const { answer, riddle, plainer } of DAILY_RIDDLES) {
      for (const word of [...BASE_NAMES, answer]) {
        expect(named(riddle, word), `${answer}: "${riddle}" names ${word}`).toBe(false)
        expect(named(plainer, word), `${answer}: "${plainer}" names ${word}`).toBe(false)
      }
    }
  })

  it('never reads as a counter, a score or a clock', () => {
    for (const { riddle, plainer } of DAILY_RIDDLES) {
      expect(readsAsCounter(riddle), riddle).toBe(false)
      expect(readsAsCounter(plainer), plainer).toBe(false)
    }
  })

  it('does not only offer gentle ideas: hard ones take their turn too', () => {
    const hard = ['Jealousy', 'Grief', 'Denial', 'Anxiety', 'Insecurity', 'Overwhelm', 'Entropy']
    for (const answer of hard) expect(DAILY_RIDDLES.map(riddle => riddle.answer)).toContain(answer)
  })
})

describe('which riddle a day gets', () => {
  it('is the same all day for everyone, by the UTC day', () => {
    expect(dayKey(new Date('2026-12-06T00:00:00Z'))).toBe('2026-12-06')
    expect(dayKey(new Date('2026-12-06T23:59:59Z'))).toBe('2026-12-06')
    expect(riddleFor('2026-12-06')).toBe(riddleFor('2026-12-06'))
  })

  it('moves to the next riddle each day and comes round again after the last', () => {
    const first = riddleFor('2026-12-06')
    const index = DAILY_RIDDLES.indexOf(first)
    expect(riddleFor('2026-12-07')).toBe(DAILY_RIDDLES[(index + 1) % DAILY_RIDDLES.length])
    const later = new Date(Date.parse('2026-12-06T00:00:00Z') + DAILY_RIDDLES.length * 86_400_000)
    expect(riddleFor(dayKey(later))).toBe(first)
  })

  it('still has a riddle for a day it cannot read', () => {
    expect(riddleFor('not a day')).toBe(DAILY_RIDDLES[0])
  })
})

describe('a day’s progress on the riddle', () => {
  const riddle = DAILY_RIDDLES[0]
  const today = '2026-12-06'

  it('answers with the hidden pair in either order, whatever the case', () => {
    expect(answersDaily(riddle, riddle.pair[0], riddle.pair[1])).toBe(true)
    expect(answersDaily(riddle, riddle.pair[1].toLowerCase(), ` ${riddle.pair[0]} `)).toBe(true)
    expect(answersDaily(riddle, riddle.pair[0], 'Order')).toBe(false)
  })

  it('counts a miss, keeps an answer, and never un-answers', () => {
    const missed = afterMix(freshDaily(today), riddle, 'Order', 'Chaos')
    expect(missed).toEqual({ day: today, tries: 1, solved: false })
    const solved = afterMix(missed, riddle, riddle.pair[1], riddle.pair[0])
    expect(solved).toEqual({ day: today, tries: 1, solved: true })
    expect(afterMix(solved, riddle, 'Order', 'Chaos')).toBe(solved)
  })

  it('grows plainer after a few misses and names its two ideas after a few more', () => {
    expect(dailyLevel({ day: today, tries: DAILY_PLAINER_AFTER - 1, solved: false })).toBe(0)
    expect(dailyLevel({ day: today, tries: DAILY_PLAINER_AFTER, solved: false })).toBe(1)
    expect(dailyLevel({ day: today, tries: DAILY_NAMED_AFTER, solved: false })).toBe(2)
    expect(namedClue(riddle)).toBe(`${riddle.pair[0]} and ${riddle.pair[1]}.`)
  })

  it('starts fresh on a new day, and on a save it cannot read', () => {
    const saved = JSON.stringify({ day: today, tries: 3, solved: true })
    expect(parseDaily(saved, today)).toEqual({ day: today, tries: 3, solved: true })
    expect(parseDaily(saved, '2026-12-07')).toEqual(freshDaily('2026-12-07'))
    expect(parseDaily('{not json', today)).toEqual(freshDaily(today))
    expect(parseDaily(JSON.stringify({ day: today, tries: -1, solved: false }), today)).toEqual(freshDaily(today))
    expect(parseDaily(null, today)).toEqual(freshDaily(today))
  })
})
