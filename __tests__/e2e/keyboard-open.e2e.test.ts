import { expect, test, type Locator, type Page } from '@playwright/test'
import { puzzleFor } from '@/lib/games/hope-daily/daily'
import { wordList } from '@/lib/games/hope-daily/words'
import { waitForHydrationOnEveryLoad } from './helpers/hydration'

waitForHydrationOnEveryLoad()

/**
 * Writing on a phone with its keyboard open. The keyboard takes the lower half of the screen, so at every step that asks
 * for words the line being typed and the button that sends it both have to fit in what is left.
 */

const PHONE = { width: 390, height: 664 }
/** What is left of that phone's screen above an open keyboard. */
const KEYBOARD_OPEN = { width: 390, height: 365 }
const SENTENCE = 'I keep thinking about what I would say if there were only a moment left to say it. '

test.use({ viewport: PHONE, hasTouch: true, isMobile: true, serviceWorkers: 'block' })

const PUZZLE = puzzleFor(wordList.find((entry) => entry.word === 'SOLAR')!)

/** Nothing here may reach a paid model or write a row. */
async function open(page: Page, slug: string) {
  await page.route('**/api/**', (r) => r.fulfill({ status: 503, json: { error: 'unavailable' } }))
  await page.route('**/api/hope-daily', (r) => r.fulfill({ json: PUZZLE }))
  await page.route('**/api/first-words/reflect', (r) => r.fulfill({ json: { reflection: 'Carry it home.', intention: 'Put on one song.', safe: true } }))
  await page.goto(`/games/${slug}`)
}

/** Where the last line of the writing is, and what is drawn on top of it, if anything. */
function lineBeingTyped(field: Locator) {
  return field.evaluate((el: HTMLInputElement | HTMLTextAreaElement) => {
    const style = getComputedStyle(el)
    const box = el.getBoundingClientRect()
    let top = box.top
    let bottom = box.bottom
    if (el instanceof HTMLTextAreaElement) {
      const copy = el.cloneNode() as HTMLTextAreaElement
      copy.value = el.value
      copy.style.cssText = `position:absolute;visibility:hidden;height:0;min-height:0;width:${el.offsetWidth}px`
      el.parentElement!.append(copy)
      bottom = box.top + el.clientTop + copy.scrollHeight - parseFloat(style.paddingBottom) - el.scrollTop
      top = bottom - parseFloat(style.lineHeight)
      copy.remove()
    }
    // The letters, not the room above and below them on the ruled line
    const spare = (bottom - top - parseFloat(style.fontSize)) / 2
    top += spare
    bottom -= spare
    const x = box.left + box.width / 2
    const over = [top, bottom].map((y) => document.elementFromPoint(x, y)).find((hit) => hit !== el)
    return { onScreen: top >= 0 && bottom <= innerHeight, coveredBy: over ? `${over.tagName}.${over.className}` : null, top: Math.round(top), bottom: Math.round(bottom) }
  })
}

async function writeWithKeyboardOpen(page: Page, field: Locator, send: Locator, words = SENTENCE.repeat(2)) {
  await page.setViewportSize(PHONE)
  await field.tap()
  await page.setViewportSize(KEYBOARD_OPEN)
  await field.fill('')
  await page.keyboard.type(words)
  // The page may still be gliding to where it settles
  await expect(async () => {
    expect(await lineBeingTyped(field)).toMatchObject({ onScreen: true, coveredBy: null })
    await expect(send).toBeInViewport({ ratio: 0.99, timeout: 100 })
  }).toPass({ timeout: 4000 })
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test('The Arena: each part of a pairing', async ({ page }) => {
  await open(page, 'the-arena')
  for (const label of ['First debater', 'Second debater', 'Topic']) {
    await writeWithKeyboardOpen(page, page.getByLabel(label), page.getByRole('button', { name: /^Begin/ }), 'Marcus Aurelius')
  }
})

test('The Keeper: the worry', async ({ page }) => {
  await open(page, 'the-slow-post')
  await writeWithKeyboardOpen(page, page.getByLabel('Your worry'), button(page, 'Fold it up'))
})

test('The Plain Speaker: every step that asks for words', async ({ page }) => {
  await open(page, 'the-threshold')
  await button(page, 'Next').or(page.getByRole('button', { name: /Telling someone something hard/ })).first().waitFor()
  await page.getByRole('button', { name: /Telling someone something hard/ }).tap()
  await writeWithKeyboardOpen(page, page.getByLabel('Who the talk is with'), button(page, 'Next'), 'My sister')
  let written = 0
  for (let step = 0; step < 14; step++) {
    const forward = button(page, 'Next').or(button(page, 'Skip'))
    if (!(await forward.isVisible())) break
    await page.setViewportSize(PHONE)
    const heading = await page.locator('#hard-talk h2').first().textContent()
    await forward.tap()
    await expect(page.locator('#hard-talk h2').first()).not.toHaveText(heading!)
    const own = page.getByText('In my own words', { exact: true })
    if (await own.isVisible()) await own.tap()
    const box = page.locator('#hard-talk textarea')
    if ((await box.count()) === 0) continue
    await test.step((await page.locator('#hard-talk h2').first().textContent())!, () => writeWithKeyboardOpen(page, box, button(page, 'Next')))
    written++
  }
  expect(written, 'steps with a page to write on').toBeGreaterThanOrEqual(2)
})

test('The Awakening: the first words, then the plan for tomorrow', async ({ page }) => {
  await open(page, 'first-breath')
  await writeWithKeyboardOpen(page, page.getByRole('textbox', { name: 'Your first words on arriving' }), button(page, 'Speak'))
  await button(page, 'Speak').tap()
  await expect(page.getByRole('heading', { name: 'Before you wake' })).toBeFocused()
  await writeWithKeyboardOpen(page, page.getByRole('textbox', { name: 'One small thing to bring back into tomorrow' }), button(page, 'Wake up'), 'Call Grandad after breakfast and ask about the boats')
})

test('The Final Word: the last words', async ({ page }) => {
  await open(page, 'final-breath')
  await writeWithKeyboardOpen(page, page.getByRole('textbox', { name: 'Your final words' }), button(page, 'Leave these words'))
})

test('The Optimist: the missing word', async ({ page }) => {
  await open(page, 'the-silver-lining')
  await writeWithKeyboardOpen(page, page.locator('.sp-stage input[type=text]').first(), button(page, 'Try this word'), 'PLANT')
})

test('where the keyboard covers the page without making it shorter, the words and the button stay above it', async ({ page }) => {
  await page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), { width: 390, height: innerHeight, offsetTop: 0, offsetLeft: 0, scale: 1 })
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true })
  })
  await open(page, 'final-breath')
  const field = page.getByRole('textbox', { name: 'Your final words' })
  await field.tap()
  await page.evaluate((height) => {
    Object.assign(window.visualViewport!, { height })
    window.visualViewport!.dispatchEvent(new Event('resize'))
  }, KEYBOARD_OPEN.height)
  await page.keyboard.type(SENTENCE)
  await expect(async () => {
    const line = await lineBeingTyped(field)
    expect(line.coveredBy).toBeNull()
    expect(line.top).toBeGreaterThanOrEqual(0)
    expect(line.bottom).toBeLessThanOrEqual(KEYBOARD_OPEN.height)
    const send = (await button(page, 'Leave these words').boundingBox())!
    expect(send.y + send.height).toBeLessThanOrEqual(KEYBOARD_OPEN.height)
  }).toPass({ timeout: 4000 })
})

/** Everything to read or press that the pinned row still covers once it has been brought into view, as Tab or a screen reader does. */
async function hiddenByRow(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const before = scrollY
    const hidden: string[] = []
    for (const el of document.querySelectorAll<HTMLElement>('.sp-stage :is(button, a[href], input, textarea, p, h2, h3, blockquote, label)')) {
      const row = document.querySelector<HTMLElement>('.sp-stage .sp-tray.is-pinned')
      const size = el.getBoundingClientRect()
      if (!row || row.contains(el) || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || size.width <= 2 || size.height <= 2) continue
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
      const box = el.getBoundingClientRect()
      const cover = row.getBoundingClientRect()
      const overlap = Math.min(box.bottom, cover.bottom) - Math.max(box.top, cover.top)
      if (overlap > 1 && box.height < innerHeight - cover.height) hidden.push(`${el.tagName} "${(el.textContent || el.id).trim().slice(0, 40)}" by ${Math.round(overlap)} px`)
    }
    scrollTo({ top: before, behavior: 'instant' })
    return hidden
  })
}

const PLAY_SIZES = [
  { name: 'iPhone', ...PHONE },
  { name: 'iPad', width: 768, height: 954 },
]

for (const size of PLAY_SIZES) {
  test.describe(`played to the end on an ${size.name}, nothing is stuck under the pinned row`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' })

    const clear = async (page: Page, step: string) => {
      // The row reports its height once the page is awake
      await page.waitForFunction(() => !document.querySelector('.sp-stage .sp-tray.is-pinned') || document.documentElement.style.getPropertyValue('--tray-room') !== '')
      expect.soft(await hiddenByRow(page), step).toEqual([])
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${step}: no sideways scroll`).toBeLessThanOrEqual(size.width)
    }

    test('The Arena', async ({ page }) => {
      await open(page, 'the-arena')
      await page.route('**/api/mind-debate', (r) => {
        const { round, person1, person2 } = r.request().postDataJSON() as { round: number; person1: string; person2: string }
        return r.fulfill({ json: { speaker: round % 2 ? person1 : person2, argument: SENTENCE.repeat(4), round } })
      })
      await page.route('**/api/mind-debate/judge', (r) =>
        r.fulfill({ json: { firstInsight: SENTENCE, secondInsight: SENTENCE, revealed: SENTENCE, question: 'Which of your habits did you actually choose?' } }))
      await clear(page, 'setting up')
      await page.getByLabel('First debater').fill('Marcus Aurelius')
      await page.getByLabel('Second debater').fill('Mary Wollstonecraft')
      await page.getByLabel('Topic').fill('Is a quiet life a good life?')
      await page.getByRole('checkbox', { name: /^Turn by turn/ }).uncheck()
      await page.getByRole('button', { name: /^Begin/ }).tap()
      await expect(page.getByRole('region', { name: /^Debate:/ })).toBeVisible()
      await clear(page, 'debating')
      await expect(page.getByRole('region', { name: 'Closing thoughts' })).toBeVisible({ timeout: 20000 })
      await clear(page, 'closing')
    })

    test('The Keeper', async ({ page }) => {
      await page.clock.install({ time: new Date('2026-11-21T10:00:00') })
      await open(page, 'the-slow-post')
      await clear(page, 'writing')
      await page.getByLabel('Your worry').fill(SENTENCE.repeat(3))
      await page.getByRole('radio', { name: /In about a week/ }).check()
      await button(page, 'Fold it up').tap()
      await expect(page.getByRole('heading', { name: 'Ready to seal it?' })).toBeVisible()
      await clear(page, 'folded')
      await button(page, 'Seal it').tap()
      await expect(page.getByRole('heading', { name: 'Sealed.' })).toBeVisible()
      await clear(page, 'sealed')
      await page.clock.setSystemTime(new Date('2026-11-29T10:00:00'))
      await page.reload()
      await page.getByRole('button', { name: /^Ready sealed/ }).tap()
      await clear(page, 'ready to open')
      await button(page, 'Open it').tap()
      await page.getByRole('radio', { name: 'It happened', exact: true }).locator('..').tap()
      const note = page.getByLabel(/A line to your past self/)
      await expect(note).toBeVisible()
      await clear(page, 'answering')
      if (size.name === 'iPhone') {
        await writeWithKeyboardOpen(page, note, button(page, 'Close the capsule'))
        await page.setViewportSize(PHONE)
      }
      await button(page, 'Close the capsule').tap()
      await expect(page.getByRole('heading', { name: 'Closed.' })).toBeVisible()
      await clear(page, 'closed')
    })

    test('The Plain Speaker', async ({ page }) => {
      await open(page, 'the-threshold')
      await clear(page, 'choosing the talk')
      await page.getByRole('button', { name: /Telling someone something hard/ }).tap()
      const title = page.locator('#hard-talk h2').first()
      const forward = button(page, 'Next').or(button(page, 'Skip'))
      while (await forward.isVisible()) {
        const heading = (await title.textContent())!
        await clear(page, heading)
        await forward.tap()
        await expect(title).not.toHaveText(heading)
      }
      await expect(title).toHaveText('One line to carry in')
      await clear(page, 'the last card')
    })

    test('The Awakening', async ({ page }) => {
      await open(page, 'first-breath')
      await clear(page, 'arriving')
      await page.getByRole('textbox', { name: 'Your first words on arriving' }).fill(SENTENCE.repeat(3))
      await button(page, 'Speak').tap()
      await expect(button(page, 'Wake up')).toBeVisible()
      await clear(page, 'before waking')
      // A second tap straight after Speak is ignored, so that waking is a choice
      await page.waitForTimeout(600)
      await button(page, 'Wake up').tap()
      await expect(page.getByRole('heading', { name: 'Good morning' })).toBeVisible()
      await clear(page, 'morning')
    })

    test('The Final Word', async ({ page }) => {
      await open(page, 'final-breath')
      await page.route('**/api/last-words/reflect', (r) => r.fulfill({ json: { reflection: SENTENCE, safe: true } }))
      await clear(page, 'writing')
      await page.getByRole('textbox', { name: 'Your final words' }).fill(SENTENCE.repeat(3))
      await button(page, 'Leave these words').tap()
      await button(page, 'Blow out the candle').tap()
      await clear(page, 'after the candle')
    })
  })
}
