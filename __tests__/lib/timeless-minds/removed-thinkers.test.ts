import { execFileSync } from 'node:child_process'
import { describe, it, expect } from 'vitest'
import simliFaces from '@/data/simli-face-ids.json'
import { parseKeptLines } from '@/lib/games/timeless-minds/kept-lines'
import { ALL_GAMES } from '@/lib/games/config'
import { getThinkerById, thinkers } from '@/lib/games/timeless-minds/thinkers'

// The owner asked for these three to go
const REMOVED = ['stephen-hawking', 'bruce-lee', 'oscar-wilde']

describe('thinkers taken out of The Sage', () => {
  it.each(REMOVED)('%s cannot be called, and nothing of theirs is still shipped', (id) => {
    expect(getThinkerById(id)).toBeUndefined()
    expect(Object.keys(simliFaces)).not.toContain(id)
    const files = execFileSync('git', ['ls-files', 'public/games/timeless-minds'], { encoding: 'utf8' })
    expect(files.split('\n').filter((file) => file.includes(id))).toEqual([])
  })

  it('leaves everyone else, and the game says how many there are', () => {
    expect(thinkers).toHaveLength(36)
    expect(ALL_GAMES.find((game) => game.id === 'timeless-minds')?.description).toContain(`${thinkers.length} great minds`)
  })

  it('still opens a line someone kept from one of them', () => {
    const line = { id: 'a', text: 'Be kind.', thinkerId: 'bruce-lee', thinkerName: 'Bruce Lee', keptOn: '2026-12-01' }
    expect(parseKeptLines(JSON.stringify([line]))).toEqual([line])
  })
})
