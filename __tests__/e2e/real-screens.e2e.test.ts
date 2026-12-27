import { expect, test, type Page } from '@playwright/test'
import { puzzleFor } from '@/lib/games/hope-daily/daily'
import { wordList } from '@/lib/games/hope-daily/words'
import { ALL_ROUTES, GAME_ROUTES, REAL_SCREENS } from './helpers/routes'

const NOTHING = 'nothing to use on the first screen'

/**
 * Every page at the sizes phones and tablets really give it.
 * A fault is written "screen: rule". Known faults name the story that fixes them, and a fixed one has to leave the list.
 */
const KNOWN_FAULTS: Record<string, Record<string, string>> = {
  '/games/the-silver-lining': { [`small phone: ${NOTHING}`]: 'VGM-22', [`phone on its side: ${NOTHING}`]: 'VGM-22' },
  '/games/ancient-voices': { [`phone on its side: ${NOTHING}`]: 'VGM-22' },
  '/games/the-crossroads': { [`phone on its side: ${NOTHING}`]: 'VGM-22' },
  '/games/final-breath': { [`phone on its side: ${NOTHING}`]: 'VGM-22' },
  '/games/the-long-breath': { [`phone on its side: ${NOTHING}`]: 'VGM-22' },
  '/games/first-breath': { [`small phone: ${NOTHING}`]: 'VGM-22', [`phone on its side: ${NOTHING}`]: 'VGM-22' },
  '/games/idea-lab': { [`small phone: ${NOTHING}`]: 'VGM-22', [`phone on its side: ${NOTHING}`]: 'VGM-22' },
  '/games/thought-pockets': { [`small phone: ${NOTHING}`]: 'VGM-22', [`phone on its side: ${NOTHING}`]: 'VGM-22' },
}

const MIN_TEXT = 12
const MIN_TARGET = 44
const MIN_INLINE_TARGET = 24

test.use({ hasTouch: true, isMobile: true, serviceWorkers: 'block', reducedMotion: 'reduce' })

// The story changes every day, and so does the room it takes, so the check always plays the same one
const PUZZLE = puzzleFor(wordList.find((entry) => entry.word === 'SOLAR')!)

/** Nothing here may reach a paid model or write a row. */
async function stubServer(page: Page) {
  await page.route('**/api/**', (r) => r.fulfill({ status: 503, json: { error: 'unavailable' } }))
  await page.route('**/api/hope-daily', (r) => r.fulfill({ json: PUZZLE }))
}

/** Waits until the page has stopped changing height, so a screen is judged once it has settled. */
async function settled(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(async () => {
    const started = performance.now()
    let height = -1
    let since = started
    while (performance.now() - since < 400 && performance.now() - started < 5000) {
      if (document.documentElement.scrollHeight !== height) {
        height = document.documentElement.scrollHeight
        since = performance.now()
      }
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  })
}

/** What is wrong with the page as it stands, one line per broken rule, with the evidence after it. */
function faultsOnScreen(page: Page, isGame: boolean) {
  return page.evaluate(({ width, isGame, NOTHING, MIN_TEXT, MIN_TARGET, MIN_INLINE_TARGET }) => {
    const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    const label = (el: Element) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)
    const isFixed = (el: Element) => {
      for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') return true
      return false
    }
    // Hidden-for-readers controls are clipped to a pixel or two and are nobody's touch target
    const controls = [...document.querySelectorAll('button, a[href], input, textarea, select, [role=button], [role=slider]')]
      // The time travel tool is only there in development
      .filter((el) => shown(el) && !el.closest('[aria-label="Development time travel"]'))
      .map((el) => ({ el, box: el.getBoundingClientRect(), fixed: isFixed(el) }))
      .filter(({ box }) => box.width > 2 && box.height > 2)

    const faults: { rule: string; evidence: string }[] = []
    const report = (rule: string, found: string[]) => {
      if (found.length) faults.push({ rule, evidence: [...new Set(found)].slice(0, 6).join('; ') })
    }

    // Not innerWidth: a phone zooms out to fit what overflows, and that grows with it
    const overflow = document.documentElement.scrollWidth - width
    report('scrolls sideways', overflow > 0 ? [`${overflow} px`] : [])

    const small: string[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement
      if (!el || !walker.currentNode.textContent?.trim() || !shown(el) || el.getBoundingClientRect().width <= 2) continue
      if (parseFloat(getComputedStyle(el).fontSize) < MIN_TEXT) small.push(label(el))
    }
    report('text too small', small)

    report('touch target too small', controls.flatMap(({ el, box }) => {
      const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline'
      const labels = el instanceof HTMLInputElement ? [...(el.labels ?? [])].map((l) => l.getBoundingClientRect()) : []
      const size = Math.max(...[box, ...labels].map((b) => Math.min(b.width, b.height)))
      return size < (inline ? MIN_INLINE_TARGET : MIN_TARGET) - 0.5 ? [`${label(el)} ${Math.round(box.width)}x${Math.round(box.height)}`] : []
    }))

    const fixed = controls.filter((c) => c.fixed)
    report('control covered', controls.filter((c) => !c.fixed).flatMap(({ el, box }) =>
      fixed.filter((f) => box.left < f.box.right && box.right > f.box.left && box.top < f.box.bottom && box.bottom > f.box.top)
        .map((f) => `${label(el)} under ${label(f.el)}`)))

    if (isGame && window.scrollY === 0) {
      const tops = [...document.querySelectorAll('.sp-stage canvas, .sp-stage button, .sp-stage input, .sp-stage textarea, .sp-stage [role=slider]')]
        .filter(shown).map((el) => el.getBoundingClientRect()).filter((b) => b.width > 2 && b.height > 2).map((b) => b.top)
      const first = Math.min(...tops)
      report(NOTHING, first > window.innerHeight - MIN_TARGET ? [`first at ${Math.round(first)} of ${window.innerHeight}`] : [])
    }
    return faults
  }, { width: page.viewportSize()!.width, isGame, NOTHING, MIN_TEXT, MIN_TARGET, MIN_INLINE_TARGET })
}

/** One deliberate break for each rule, so a check that has stopped looking is noticed. */
const BREAKS: Record<string, string> = {
  'scrolls sideways': '<div style="width:200vw;height:1px"></div>',
  'text too small': '<p style="font-size:11px">Too small to read</p>',
  'touch target too small': '<button style="width:30px;height:30px">x</button>',
  'control covered': '<button style="position:absolute;top:0;left:0;width:60px;height:60px">Under</button><button style="position:fixed;top:0;left:0;width:60px;height:60px">Over</button>',
  [NOTHING]: '<style>.sp-strip { margin-top: 120vh }</style>',
}

for (const [rule, html] of Object.entries(BREAKS)) {
  test(`the check notices a page where: ${rule}`, async ({ page }) => {
    await stubServer(page)
    await page.setViewportSize({ width: 390, height: 664 })
    await page.goto('/games/quiet-grove')
    await expect(page.locator('.sp-stage').locator('button, canvas, input, textarea').first()).toBeVisible()
    await settled(page)
    const rules = async () => (await faultsOnScreen(page, true)).map((fault) => fault.rule)
    expect(await rules()).toEqual([])
    // Put back if the page, still waking up, clears what it did not draw
    await expect(async () => {
      await page.evaluate((broken) => document.body.insertAdjacentHTML('beforeend', broken), html)
      expect(await rules()).toContain(rule)
    }).toPass()
  })
}

for (const route of ALL_ROUTES) {
  test(`${route} works at every real phone and tablet size`, async ({ page }) => {
    await stubServer(page)
    const isGame = GAME_ROUTES.includes(route)
    const found = new Map<string, string>()

    for (const screen of REAL_SCREENS) {
      await page.setViewportSize({ width: screen.width, height: screen.height })
      // A game may lay itself out as it opens, so it opens afresh at each size. A content page only has to be resized,
      // and /privacy finishes loading only once its live numbers have given up on a database that CI does not have.
      if (isGame || screen === REAL_SCREENS[0]) await page.goto(route)
      if (isGame) await expect(page.locator('.sp-stage').locator('button, canvas, input, textarea').first()).toBeVisible()
      await settled(page)

      // At the top, and at the very end, where nothing covered can be scrolled clear
      for (const place of ['top', 'end'] as const) {
        await page.evaluate((to) => window.scrollTo({ top: to === 'top' ? 0 : document.documentElement.scrollHeight, behavior: 'instant' }), place)
        for (const { rule, evidence } of await faultsOnScreen(page, isGame)) found.set(`${screen.name}: ${rule}`, evidence)
      }
    }

    const known = KNOWN_FAULTS[route] ?? {}
    const unexpected = [...found].filter(([fault]) => !(fault in known)).map(([fault, evidence]) => `${fault} (${evidence})`)
    const fixed = Object.keys(known).filter((fault) => !found.has(fault))
    expect.soft(unexpected, 'new faults').toEqual([])
    expect.soft(fixed, 'fixed faults still listed in KNOWN_FAULTS').toEqual([])
  })
}
