import type { GameConfig } from '@/lib/games/config'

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

export function websiteJsonLd(): JsonLd {
  return {}
}

export function gameJsonLd(game: GameConfig): JsonLd {
  return { name: game.title }
}

export function breadcrumbJsonLd(crumbs: Crumb[]): ListJsonLd {
  return { '@type': 'BreadcrumbList', itemListElement: crumbs.map(() => ({ '@type': 'ListItem', position: 0, name: '' })) }
}

export function gameListJsonLd(): ListJsonLd {
  return { '@type': 'ItemList', itemListElement: [] }
}

export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data)
}
