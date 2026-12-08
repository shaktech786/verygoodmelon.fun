export interface IndexedRoute {
  path: string
  lastModified?: string
}

export const NOINDEX_PATHS: readonly string[] = []

export function indexedRoutes(): IndexedRoute[] {
  return []
}
