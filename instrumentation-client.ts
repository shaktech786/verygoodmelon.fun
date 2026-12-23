import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: process.env.NODE_ENV === 'production' && !!process.env.NEXT_PUBLIC_SENTRY_DSN,
  // The privacy page promises a report only when something breaks, so no visit pings and no tracing
  integrations: (defaults) => defaults.filter(({ name }) => name !== 'BrowserSession'),
})

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
