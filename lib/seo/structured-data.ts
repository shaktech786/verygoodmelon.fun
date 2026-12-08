import { SHOWCASE_GAMES, type GameConfig } from '@/lib/games/config'
import { SITE_NAME, absoluteUrl } from './site'

export type JsonLd = Record<string, unknown>

export interface Crumb {
  name: string
  path: string
}

interface ListItem {
  '@type': 'ListItem'
  position: number
  name: string
  item?: string
  url?: string
}

interface ListJsonLd extends JsonLd {
  '@type': 'BreadcrumbList' | 'ItemList'
  itemListElement: ListItem[]
}

const CONTEXT = 'https://schema.org'
const WEBSITE_ID = `${absoluteUrl('/')}/#website`

export function websiteJsonLd(): JsonLd {
  return { '@context': CONTEXT, '@type': 'WebSite', '@id': WEBSITE_ID, name: SITE_NAME, url: absoluteUrl('/'), inLanguage: 'en' }
}

/** A game as search engines read it. Only what the site itself says: no ratings, reviews, prices or dates. */
export function gameJsonLd(game: GameConfig): JsonLd {
  const url = absoluteUrl(`/games/${game.slug}`)
  return {
    '@context': CONTEXT,
    '@type': ['VideoGame', 'WebApplication'],
    name: game.title,
    description: game.description,
    url,
    image: `${url}/opengraph-image`,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    inLanguage: 'en',
    isAccessibleForFree: true,
    isPartOf: { '@id': WEBSITE_ID },
  }
}

export function breadcrumbJsonLd(crumbs: Crumb[]): ListJsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: absoluteUrl(crumb.path) })),
  }
}

export function gameListJsonLd(): ListJsonLd {
  return {
    '@context': CONTEXT,
    '@type': 'ItemList',
    itemListElement: SHOWCASE_GAMES.map((game, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: game.title,
      url: absoluteUrl(`/games/${game.slug}`),
    })),
  }
}

/** JSON for a script tag: "<" is escaped so no value can close the tag (the Next.js JSON-LD guide's advice). */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
