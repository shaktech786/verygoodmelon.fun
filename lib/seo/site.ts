/** The one address the site is indexed under: every canonical link, sitemap entry and share URL is built from it. */
export const SITE_URL = 'https://verygoodmelon.fun'
export const SITE_NAME = 'VeryGoodMelon.Fun'
export const HOME_TITLE = `${SITE_NAME} - Thoughtful Games to Reduce Anxiety`
export const HOME_DESCRIPTION =
  'Creative, accessible games designed to help you relax. No ads, no sign-up, no stress - just thoughtful experiences.'

/** A site path as its full address, the homepage without a trailing slash. */
export function absoluteUrl(path: string): string {
  return path === '/' ? SITE_URL : `${SITE_URL}${path}`
}
