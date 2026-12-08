import type { MetadataRoute } from 'next'
import { indexedRoutes } from '@/lib/seo/routes'
import { absoluteUrl } from '@/lib/seo/site'

export default function sitemap(): MetadataRoute.Sitemap {
  return indexedRoutes().map(({ path, lastModified }) => ({ url: absoluteUrl(path), lastModified }))
}
