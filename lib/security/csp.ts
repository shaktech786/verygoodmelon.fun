/**
 * The Content-Security-Policy, sent as a fixed header from next.config.ts. It names only what the
 * site really loads; __tests__/e2e/csp.e2e.test.ts fails on anything it forgets.
 */

interface PolicyOptions {
  isDev: boolean
  /** NEXT_PUBLIC_SUPABASE_URL, when there is one. */
  supabaseUrl?: string
  /** NEXT_PUBLIC_SENTRY_DSN, when there is one: the browser sends error reports to its host. */
  errorDsn?: string
}

/** The import map's home for three, which the TalkingHead portrait loads. */
const MODULE_CDN = 'https://esm.sh'
const SIMLI = ['https://api.simli.ai', 'wss://api.simli.ai']
/** Vercel's analytics scripts are same-origin once deployed, and come from here in development. */
const DEV_ANALYTICS = 'https://va.vercel-scripts.com'

function supabaseSources(supabaseUrl?: string): string[] {
  if (!supabaseUrl) return []
  const { origin } = new URL(supabaseUrl)
  return [origin, origin.replace(/^http/, 'ws')]
}

export function contentSecurityPolicy({ isDev, supabaseUrl, errorDsn }: PolicyOptions): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // Inline scripts stay allowed: nonces would force every page to render per request, costing the
    // static pages the speed that Lighthouse gates on.
    'script-src': ["'self'", "'unsafe-inline'", MODULE_CDN, ...(isDev ? ["'unsafe-eval'", DEV_ANALYTICS] : [])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'media-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'"],
    // blob: and data: are how a 3D model's textures are read back; the service worker fetches the
    // module CDN itself
    'connect-src': ["'self'", 'data:', 'blob:', MODULE_CDN, ...SIMLI, ...supabaseSources(supabaseUrl), ...(errorDsn ? [new URL(errorDsn).origin] : [])],
    'worker-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  }
  return Object.entries(directives).map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ')
}

export function securityHeaders(options: PolicyOptions): { key: string; value: string }[] {
  return [
    { key: 'Content-Security-Policy', value: contentSecurityPolicy(options) },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  ]
}
