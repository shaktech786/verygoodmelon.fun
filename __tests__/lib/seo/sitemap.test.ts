import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import robots from '@/app/robots'
import sitemap from '@/app/sitemap'
import { SHOWCASE_GAMES } from '@/lib/games/config'
import { NOINDEX_PATHS } from '@/lib/seo/routes'
import { SITE_URL } from '@/lib/seo/site'
import { THOUGHTS } from '@/lib/thoughts/thoughts-data'

const APP_DIR = path.join(process.cwd(), 'app')

/** Every page the app serves, read from the app directory, with each thought standing in for its dynamic segment. */
function pagesOnDisk(dir = APP_DIR): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return name === 'api' ? [] : pagesOnDisk(full)
    if (name !== 'page.tsx') return []
    const route = `/${path.relative(APP_DIR, dir).split(path.sep).join('/')}`.replace(/\/$/, '') || '/'
    return route.includes('[slug]') ? THOUGHTS.map((thought) => route.replace('[slug]', thought.slug)) : [route]
  })
}

const entries = sitemap()
const paths = entries.map((entry) => entry.url.replace(SITE_URL, '') || '/')

describe('sitemap', () => {
  it('lists every page on disk that is meant for search, and nothing that is not a page', () => {
    const indexable = pagesOnDisk().filter((route) => !NOINDEX_PATHS.includes(route))
    expect([...paths].sort()).toEqual(indexable.sort())
  })

  it('lists every game and every thought', () => {
    for (const game of SHOWCASE_GAMES) expect(paths).toContain(`/games/${game.slug}`)
    for (const thought of THOUGHTS) expect(paths).toContain(`/thoughts/${thought.slug}`)
  })

  it('leaves out the proof pages, the offline page and the API', () => {
    expect(paths.filter((route) => /^\/(press|offline|api)/.test(route))).toEqual([])
  })

  it('uses absolute URLs on the one production host, with no trailing slash and no repeats', () => {
    for (const entry of entries) {
      expect(entry.url.startsWith(SITE_URL)).toBe(true)
      expect(entry.url.endsWith('/')).toBe(false)
    }
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('dates a thought by the day it was written and claims no date it cannot know', () => {
    for (const thought of THOUGHTS) {
      const entry = entries.find((candidate) => candidate.url === `${SITE_URL}/thoughts/${thought.slug}`)
      expect(entry?.lastModified).toBe(thought.createdAt)
    }
    const game = entries.find((candidate) => candidate.url === `${SITE_URL}/games/${SHOWCASE_GAMES[0].slug}`)
    expect(game?.lastModified).toBeUndefined()
  })
})

describe('robots', () => {
  const rules = [robots().rules].flat()

  it('lets every crawler read the site and points at the sitemap', () => {
    expect(rules).toHaveLength(1)
    expect(rules[0].userAgent).toBe('*')
    expect(rules[0].allow).toBe('/')
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`)
  })

  it('keeps crawlers out of the API only, so pages, share images and noindex tags stay readable', () => {
    expect(rules[0].disallow).toEqual(['/api/'])
  })
})
