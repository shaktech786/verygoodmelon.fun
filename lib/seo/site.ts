/** The one address the site is indexed under: every canonical link, sitemap entry and share URL is built from it. */
export const SITE_URL = 'https://verygoodmelon.fun'
export const SITE_NAME = 'VeryGoodMelon.Fun'

/** A site path as its full address, the homepage without a trailing slash. */
export function absoluteUrl(path: string): string {
  return path === '/' ? SITE_URL : `${SITE_URL}${path}`
}
