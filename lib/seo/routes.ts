import { SHOWCASE_GAMES } from '@/lib/games/config'
import { THOUGHTS } from '@/lib/thoughts/thoughts-data'

export interface IndexedRoute {
  path: string
  /** Only where the page carries a real date: a guessed one teaches crawlers to ignore them all. */
  lastModified?: string
}

/** Pages that exist but are kept out of search: the design proofs and the service worker's offline page. Each sets noindex itself. */
export const NOINDEX_PATHS: readonly string[] = ['/press', '/press/home', '/offline']

const STATIC_PATHS = ['/', '/games', '/thoughts', '/about', '/support', '/privacy', '/terms', '/games/ancient-voices/disclaimer']

/** Every page meant for search. The sitemap is this list, and a test holds it against the pages on disk. */
export function indexedRoutes(): IndexedRoute[] {
  return [
    ...STATIC_PATHS.map((path) => ({ path })),
    ...SHOWCASE_GAMES.map((game) => ({ path: `/games/${game.slug}` })),
    ...THOUGHTS.map((thought) => ({ path: `/thoughts/${thought.slug}`, lastModified: thought.createdAt })),
  ]
}
