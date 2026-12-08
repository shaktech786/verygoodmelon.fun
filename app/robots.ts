import type { MetadataRoute } from 'next'
import { absoluteUrl } from '@/lib/seo/site'

// Only the API is closed. The proof pages stay crawlable so their noindex tag can be read.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/'] },
    sitemap: absoluteUrl('/sitemap.xml'),
  }
}
