import { describe, it, expect } from 'vitest'
import { contentSecurityPolicy, securityHeaders } from '@/lib/security/csp'

function directives(policy: string): Record<string, string[]> {
  return Object.fromEntries(policy.split('; ').map((directive) => {
    const [name, ...sources] = directive.split(' ')
    return [name, sources]
  }))
}

const production = directives(contentSecurityPolicy({
  isDev: false,
  supabaseUrl: 'https://db.example.test/rest/v1',
  errorDsn: 'https://publickey@errors.example.test/7',
}))

describe('the content security policy', () => {
  it('lets nothing in from elsewhere unless a directive names it', () => {
    expect(production['default-src']).toEqual(["'self'"])
    expect(production['object-src']).toEqual(["'none'"])
    expect(production['base-uri']).toEqual(["'self'"])
    expect(production['form-action']).toEqual(["'self'"])
    expect(production['frame-ancestors']).toEqual(["'none'"])
  })

  it('names exactly the outside hosts the site uses', () => {
    const outside = Object.values(production).flat().filter((source) => /^(?:https|wss):/.test(source))

    expect([...new Set(outside)].sort()).toEqual([
      'https://api.simli.ai',
      'https://db.example.test',
      'https://errors.example.test',
      'https://esm.sh',
      'wss://api.simli.ai',
      'wss://db.example.test',
    ])
    expect(production['script-src']).toEqual(["'self'", "'unsafe-inline'", 'https://esm.sh'])
    // The service worker fetches the import map's modules itself, which counts as a connection
    expect(production['connect-src']).toContain('https://esm.sh')
  })

  it('never allows evaluated code in production', () => {
    expect(contentSecurityPolicy({ isDev: false })).not.toContain('eval')
    expect(directives(contentSecurityPolicy({ isDev: true }))['script-src']).toEqual(
      expect.arrayContaining(["'unsafe-eval'", 'https://va.vercel-scripts.com'])
    )
  })

  it('names no database when none is configured', () => {
    for (const supabaseUrl of [undefined, '']) {
      const connect = directives(contentSecurityPolicy({ isDev: false, supabaseUrl }))['connect-src']
      expect(connect.join(' ')).not.toContain('example')
    }
  })

  it('lets error reports reach the tracker, without repeating its key', () => {
    expect(production['connect-src']).toContain('https://errors.example.test')
    expect(Object.values(production).flat().join(' ')).not.toContain('publickey')
  })

  it('goes out with the other two security headers', () => {
    const headers = Object.fromEntries(securityHeaders({ isDev: false }).map(({ key, value }) => [key, value]))

    expect(headers).toEqual({
      'Content-Security-Policy': contentSecurityPolicy({ isDev: false }),
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
    })
  })
})
