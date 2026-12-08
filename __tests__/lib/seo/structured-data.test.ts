import { describe, expect, it } from 'vitest'
import { SHOWCASE_GAMES, getGameBySlug } from '@/lib/games/config'
import { SITE_NAME, SITE_URL } from '@/lib/seo/site'
import { breadcrumbJsonLd, gameJsonLd, gameListJsonLd, serializeJsonLd, websiteJsonLd } from '@/lib/seo/structured-data'

const INVENTED = ['aggregateRating', 'review', 'offers', 'datePublished', 'author']

describe('websiteJsonLd', () => {
  it('names the site and its address', () => {
    expect(websiteJsonLd()).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      url: SITE_URL,
    })
  })
})

describe('gameJsonLd', () => {
  const game = getGameBySlug('the-arena')!
  const data = gameJsonLd(game)

  it('describes the game with the words its packet shows', () => {
    expect(data).toMatchObject({
      '@context': 'https://schema.org',
      '@type': ['VideoGame', 'WebApplication'],
      name: 'The Arena',
      description: game.description,
      url: `${SITE_URL}/games/the-arena`,
      image: `${SITE_URL}/games/the-arena/opengraph-image`,
    })
  })

  it('says only what the site says: free, in a browser, in English', () => {
    expect(data).toMatchObject({ isAccessibleForFree: true, operatingSystem: 'Any', applicationCategory: 'GameApplication', inLanguage: 'en' })
  })

  it('invents no ratings, reviews, prices, dates or authors, for any game', () => {
    for (const each of SHOWCASE_GAMES) {
      for (const key of INVENTED) expect(gameJsonLd(each)).not.toHaveProperty(key)
    }
  })
})

describe('breadcrumbJsonLd', () => {
  it('numbers the trail from one and gives each step its full address', () => {
    const data = breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Games', path: '/games' },
      { name: 'The Arena', path: '/games/the-arena' },
    ])
    expect(data['@type']).toBe('BreadcrumbList')
    expect(data.itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Games', item: `${SITE_URL}/games` },
      { '@type': 'ListItem', position: 3, name: 'The Arena', item: `${SITE_URL}/games/the-arena` },
    ])
  })
})

describe('gameListJsonLd', () => {
  it('lists every game on the rack, in order, by its address', () => {
    const data = gameListJsonLd()
    expect(data['@type']).toBe('ItemList')
    expect(data.itemListElement.map((item) => item.url)).toEqual(SHOWCASE_GAMES.map((game) => `${SITE_URL}/games/${game.slug}`))
    expect(data.itemListElement.map((item) => item.position)).toEqual(SHOWCASE_GAMES.map((_, index) => index + 1))
  })
})

describe('serializeJsonLd', () => {
  it('cannot close the script tag it is written into', () => {
    const text = serializeJsonLd({ name: '</script><script>alert(1)</script>' })
    expect(text).not.toContain('<')
    expect(JSON.parse(text)).toEqual({ name: '</script><script>alert(1)</script>' })
  })
})
