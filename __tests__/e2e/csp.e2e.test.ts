import { test, expect, type Page } from '@playwright/test'
import { getThinkerById } from '@/lib/games/timeless-minds/thinkers'
import { ALL_ROUTES } from './helpers/routes'

/**
 * The Content-Security-Policy is enforced, so anything it forgets is broken for visitors. These visit
 * every page and use the sources a plain visit does not reach, and fail on anything the browser refuses.
 */

// A service worker would answer requests itself, out of reach of the stubs below
test.use({
  serviceWorkers: 'block',
  // No outside host resolves, so nothing reaches a real service. The policy is checked before the lookup.
  // Sockets are not stubbed: Playwright's stand-in WebSocket would never be checked against the policy.
  launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] },
})

const ROUTES = [...ALL_ROUTES, '/press', '/games/ancient-voices/disclaimer']

/** Everything the browser refused, from the page's own events and from the console. */
async function watch(page: Page) {
  const refused: string[] = []
  await page.exposeFunction('__refused', (what: string) => refused.push(what))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      const report = (window as unknown as { __refused: (what: string) => void }).__refused
      report(`${event.effectiveDirective} ${event.blockedURI} on ${location.pathname}`)
    })
  })
  page.on('console', (message) => {
    if (/content security policy/i.test(message.text())) refused.push(message.text())
  })
  // Nothing here needs the real world
  await page.route(/\/api\/(game-events|site-visits)/, (route) => route.fulfill({ status: 500, json: { error: 'unavailable' } }))
  return refused
}

/** Violations are reported a moment after the request that caused them. */
const settle = (page: Page) => page.waitForTimeout(500)

test('every page is served with the policy', async ({ request }) => {
  for (const path of [...ROUTES, '/sw.js', '/api/version']) {
    const headers = (await request.get(path)).headers()

    expect(headers['content-security-policy'], path).toContain("frame-ancestors 'none'")
    expect(headers['x-content-type-options'], path).toBe('nosniff')
    expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin')
  }
})

for (const path of ROUTES) {
  test(`${path} asks for nothing the policy refuses`, async ({ page }) => {
    const refused = await watch(page)

    await page.goto(path, { waitUntil: 'load' })
    await expect(page.locator('#main-content')).toBeVisible()
    await settle(page)

    expect(refused).toEqual([])
  })
}

test('a call with The Sage asks for nothing the policy refuses', async ({ page }) => {
  const refused = await watch(page)
  await page.addInitScript(() => {
    window.speechSynthesis.speak = (utterance: SpeechSynthesisUtterance) => {
      setTimeout(() => utterance.onend?.(new Event('end') as SpeechSynthesisEvent), 0)
    }
    window.speechSynthesis.cancel = () => {}
  })
  await page.route('**/api/timeless-minds/tts', (route) => route.fulfill({ status: 503, json: { error: 'unavailable' } }))
  await page.route('**/api/timeless-minds/request-thinker', (route) => route.fulfill({ json: { available: false } }))
  await page.route('**/api/timeless-minds/chat', (route) => route.fulfill({ json: { response: 'Let us look at that.', emotion: 'thoughtful' } }))

  await page.goto('/games/ancient-voices')
  const chooser = page.getByRole('region', { name: 'Who would you like to talk with?' })
  // A tap that lands before the page has woken up does nothing, so it is tried again
  await expect(async () => {
    await chooser.getByRole('button', { name: /^Socrates/ }).click({ timeout: 1000 })
    await expect(chooser).toHaveCount(0, { timeout: 1000 })
  }).toPass()
  await expect(page.locator('p.whitespace-pre-wrap').first()).toHaveText(getThinkerById('socrates')!.openingLine)

  const input = page.getByRole('textbox', { name: 'Message input' })
  await input.fill('I keep putting things off.')
  await input.press('Enter')
  await expect(page.getByText('Let us look at that.').first()).toBeVisible()
  await settle(page)

  expect(refused).toEqual([])
})

test('the portraits, the shared database and the pictures made in the browser are let through', async ({ page }) => {
  const refused = await watch(page)
  const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL
  const hosts = ['https://api.simli.ai', ...(supabase ? [new URL(supabase).origin] : [])]
  for (const host of hosts) {
    await page.route(`${host}/**`, (route) => route.fulfill({ json: {}, headers: { 'Access-Control-Allow-Origin': '*' } }))
  }
  await page.route('https://esm.sh/**', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: 'export default 1', headers: { 'Access-Control-Allow-Origin': '*' } })
  )
  await page.goto('/about')

  await page.evaluate(async (hosts) => {
    // TalkingHead: three through the import map, and textures read back out of the model file
    await import(/* webpackIgnore: true */ 'three' as string)
    await import(/* webpackIgnore: true */ 'three/addons/loaders/GLTFLoader.js' as string)
    await fetch(URL.createObjectURL(new Blob(['texture'])))
    await fetch('data:application/octet-stream;base64,AAAA')
    // Simli and the database, over both kinds of connection
    for (const host of hosts) {
      await fetch(`${host}/ping`)
      new WebSocket(`${host.replace(/^http/, 'ws')}/socket`).close()
    }
    // Keepsakes and audio
    for (const [element, url] of [
      [new Image(), URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: 'image/svg+xml' }))],
      [new Image(), 'data:image/gif;base64,R0lGODlhAQABAAAAACw='],
      [new Audio(), URL.createObjectURL(new Blob([], { type: 'audio/wav' }))],
      [new Audio(), 'data:audio/wav;base64,UklGRg=='],
    ] as const) element.src = url
  }, hosts)
  await settle(page)

  expect(refused).toEqual([])
})

test('a script from anywhere else is refused', async ({ page }) => {
  const refused = await watch(page)
  await page.goto('/about')

  await page.evaluate(() => {
    const script = document.createElement('script')
    script.src = 'https://elsewhere.invalid/script.js'
    document.head.appendChild(script)
  })

  await expect.poll(() => refused.join('\n')).toContain('script-src-elem https://elsewhere.invalid/script.js')
})
