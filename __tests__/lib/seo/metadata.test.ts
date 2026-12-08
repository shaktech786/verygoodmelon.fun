import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SHOWCASE_GAMES } from '@/lib/games/config'
import { excerpt, gameMetadata, pageMetadata } from '@/lib/seo/metadata'
import { NOINDEX_PATHS } from '@/lib/seo/routes'
import { llmsText } from '@/lib/seo/llms'
import { SITE_NAME, SITE_URL } from '@/lib/seo/site'

const APP_DIR = path.join(process.cwd(), 'app')

function pageFiles(dir = APP_DIR): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) return name === 'api' ? [] : pageFiles(full)
    return name === 'page.tsx' ? [full] : []
  })
}

const routeOf = (file: string) => `/${path.relative(APP_DIR, path.dirname(file)).split(path.sep).join('/')}`.replace(/\/$/, '') || '/'

describe('pageMetadata', () => {
  const metadata = pageMetadata({ title: 'About', description: 'Why the site exists.', path: '/about' })

  it('gives the page its own title, description and canonical address', () => {
    expect(metadata.title).toBe('About')
    expect(metadata.description).toBe('Why the site exists.')
    expect(metadata.alternates).toEqual({ canonical: '/about' })
  })

  it('shares as itself, not as the homepage, with the full-size site card', () => {
    expect(metadata.openGraph).toMatchObject({
      title: 'About',
      description: 'Why the site exists.',
      url: '/about',
      siteName: SITE_NAME,
      type: 'website',
      images: [{ url: '/opengraph-image', width: 1200, height: 630 }],
    })
  })

  it('marks a dated page as an article', () => {
    const dated = pageMetadata({ title: 'A thought', description: 'Words.', path: '/thoughts/a', publishedTime: '2025-11-12T00:00:00Z' })
    expect(dated.openGraph).toMatchObject({ type: 'article', publishedTime: '2025-11-12T00:00:00Z' })
  })
})

describe('excerpt', () => {
  const long = 'There is a special kind of anxiety that comes from trying to arrive somewhere faster than time allows. You skip meals, skim paragraphs, reply before you have finished reading.'

  it('leaves a short line as it is', () => {
    expect(excerpt('A short line.')).toBe('A short line.')
  })

  it('ends a long one on a whole word and an ellipsis, inside the limit', () => {
    const cut = excerpt(long)
    expect(cut.length).toBeLessThanOrEqual(160)
    expect(cut.endsWith('…')).toBe(true)
    expect(long.startsWith(cut.slice(0, -1))).toBe(true)
    expect(long[cut.length - 1]).toMatch(/[\s,.]/)
  })

  it('does not leave punctuation hanging before the ellipsis', () => {
    expect(excerpt('One two, three four', 10)).toBe('One two…')
  })
})

describe('gameMetadata', () => {
  it("takes the title and address from the game's config", () => {
    const metadata = gameMetadata('mind-debate', 'Two minds, one question.')
    expect(metadata.title).toBe('The Arena')
    expect(metadata.alternates).toEqual({ canonical: '/games/the-arena' })
    expect(metadata.openGraph).toMatchObject({ title: 'The Arena', description: 'Two minds, one question.', url: '/games/the-arena' })
  })

  it("leaves the image to the game's own share card", () => {
    expect(gameMetadata('mind-debate', 'Two minds.').openGraph).not.toHaveProperty('images')
  })

  it('refuses a game that is not in the config', () => {
    expect(() => gameMetadata('no-such-game', 'Nothing.')).toThrow()
  })
})

describe('every page meant for search', () => {
  it('sets its own canonical address through one of the metadata helpers', () => {
    const missing = pageFiles()
      .filter((file) => !NOINDEX_PATHS.includes(routeOf(file)))
      .filter((file) => !/\b(pageMetadata|gameMetadata)\(/.test(readFileSync(file, 'utf8')))
      .map(routeOf)
    expect(missing).toEqual([])
  })

  it('has a share card for every game', () => {
    for (const game of SHOWCASE_GAMES) {
      expect(statSync(path.join(APP_DIR, 'games', game.slug, 'opengraph-image.tsx')).isFile()).toBe(true)
    }
  })
})

describe('llmsText', () => {
  const text = llmsText()

  it('opens with the site name and links every game by its full address', () => {
    expect(text.startsWith(`# ${SITE_NAME}\n`)).toBe(true)
    for (const game of SHOWCASE_GAMES) {
      expect(text).toContain(`[${game.title}](${SITE_URL}/games/${game.slug}): ${game.hook}`)
    }
  })
})
