import type { Metadata } from 'next'
import { ALL_GAMES } from '@/lib/games/config'
import { SITE_NAME } from './site'

interface PageMeta {
  title: string
  description: string
  path: string
  /** A dated piece of writing shares as an article. */
  publishedTime?: string
}

const SITE_CARD = { url: '/opengraph-image', width: 1200, height: 630, alt: SITE_NAME }

/*
 * Next.js merges metadata shallowly: a page that sets no openGraph inherits the whole of its parent's, address and
 * title included, and one that sets it loses the parent's image. So each page states its own, in full, here.
 */
function shareFields(title: string, description: string, path: string) {
  return { title, description, url: path, siteName: SITE_NAME, locale: 'en_US' }
}

/** Text cut to fit a description: whole words only, then an ellipsis. */
export function excerpt(text: string, max = 160): string {
  if (text.length <= max) return text
  const room = text.slice(0, max)
  return `${room.slice(0, room.lastIndexOf(' ')).replace(/[\s,.;:—-]+$/, '')}…`
}

/** A page's title, description, canonical address and share card. Paths resolve against metadataBase in the root layout. */
export function pageMetadata({ title, description, path, publishedTime }: PageMeta): Metadata {
  const share = { ...shareFields(title, description, path), images: [SITE_CARD] }
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: publishedTime ? { ...share, type: 'article', publishedTime } : { ...share, type: 'website' },
  }
}

/** A game page's metadata, named and addressed from the game config. The image is the opengraph-image file beside the page. */
export function gameMetadata(gameId: string, description: string): Metadata {
  const game = ALL_GAMES.find((candidate) => candidate.id === gameId)
  if (!game) throw new Error(`No game with id "${gameId}" in lib/games/config.ts`)
  const path = `/games/${game.slug}`
  return {
    title: game.title,
    description,
    alternates: { canonical: path },
    openGraph: { ...shareFields(game.title, description, path), type: 'website' },
  }
}
