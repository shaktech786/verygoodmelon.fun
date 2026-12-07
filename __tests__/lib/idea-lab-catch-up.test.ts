import { describe, expect, it } from 'vitest'
import { readsAsCounter } from '../e2e/helpers/counters'
import { CAUGHT_UP_NOTE, parsePlaces, unclaimed } from '@/lib/games/idea-lab/catch-up'
import { BASE_CONCEPTS, type Concept } from '@/lib/games/idea-lab/concepts'

const idea = (name: string, extra: Partial<Concept> = {}): Concept =>
  ({ id: name.toLowerCase().replace(/\s+/g, '-'), name, emoji: '✨', ...extra })

const dread = idea('Dread')
const hollow = idea('Hollow Calm')
const jealousy = idea('Jealousy')
const bench = (held: Concept[]) => [...BASE_CONCEPTS, ...held]

describe('ideas the lab has never been asked about', () => {
  it('claims a made-up idea by the pair that made it', () => {
    const held = [dread, hollow]
    const remembered = { 'death+fear': 'dread', 'dread+time': 'hollow-calm' }
    expect(unclaimed(held, remembered, bench(held), [])).toEqual([
      { id: 'dread', claim: { concept1: 'Death', concept2: 'Fear', name: 'Dread' } },
      { id: 'hollow-calm', claim: { concept1: 'Dread', concept2: 'Time', name: 'Hollow Calm' } },
    ])
  })

  it('claims an idea a tool made by the tool and the idea it was used on', () => {
    const quiet = idea('Quiet Intensity')
    const held = [dread, quiet]
    expect(unclaimed(held, { 'death+fear': 'dread', 'dread+tool:age': 'quiet-intensity' }, bench(held), ['dread'])).toEqual([
      { id: 'quiet-intensity', claim: { tool: 'age', concept: 'Dread', name: 'Quiet Intensity' } },
    ])
  })

  it('leaves out what has a place already, was given, was hand-written or was asked about before', () => {
    const held = [
      idea('Dread', { found: 3 }),
      idea('Hollow Calm', { gifted: true }),
      jealousy,
      idea('Tide'),
    ]
    const remembered = { 'death+fear': 'dread', 'dread+time': 'hollow-calm', 'fear+love': 'jealousy', 'nature+time': 'tide' }
    expect(unclaimed(held, remembered, bench(held), ['tide'])).toEqual([])
    expect(unclaimed(held, remembered, bench(held), []).map(waiting => waiting.id)).toEqual(['tide'])
  })

  it('leaves out an idea whose making the browser no longer remembers', () => {
    const held = [dread, hollow]
    expect(unclaimed(held, {}, bench(held), [])).toEqual([])
    // A pair naming an idea that is no longer on the bench cannot be claimed either
    expect(unclaimed(held, { 'dread+gone': 'hollow-calm' }, bench(held), []).map(waiting => waiting.id)).toEqual([])
  })

  it('reads the route’s reply with care, and tells an empty answer from no answer', () => {
    expect(parsePlaces({ places: { Dread: 1, Tide: 12, Odd: 0, Worse: 'first', Half: 1.5 } })).toEqual(new Map([['Dread', 1], ['Tide', 12]]))
    expect(parsePlaces({ places: {} })).toEqual(new Map())
    for (const reply of [null, {}, { places: null }, { error: 'x' }, 'ok']) expect(parsePlaces(reply)).toBeNull()
  })

  it('tells the player once, without counting', () => {
    expect(readsAsCounter(CAUGHT_UP_NOTE)).toBe(false)
    expect(CAUGHT_UP_NOTE).not.toMatch(/\d/)
  })
})
