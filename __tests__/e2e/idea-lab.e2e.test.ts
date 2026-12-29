import { expectKeepsakeSaves } from './helpers/keepsake'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Page, type Route } from '@playwright/test'
import { expectOneGo } from './helpers/design'
import { REAL_SCREENS } from './helpers/routes'
import { dayKey, riddleFor } from '../../lib/games/idea-lab/daily'

/**
 * The Alchemist (Idea Lab): pick two concepts and discover what they make together.
 * Seven golds hide behind riddles that grow plainer after a few tries; finding all seven
 * ends the Work with a letter written from the order they were found.
 * Discoveries, remembered pairs and riddle progress live in localStorage.
 *
 * The curated pairs are answered in the page itself; any other pair is answered from a fixed
 * table here, so runs never reach the live service.
 */

const TABLE: Record<string, { name: string; emoji: string; description: string }> = {
  'jealousy+time': { name: 'Loyalty', emoji: '🤝', description: 'Devotion that keeps showing up.' },
  'chaos+jealousy': { name: 'Restlessness', emoji: '🌪️', description: 'A heart that cannot settle.' },
  // The service answering with a name the player already has.
  'jealousy+nature': { name: 'Love', emoji: '💕', description: 'Even envy grows from something tender.' },
}

const AXE_SOURCE = readFileSync(path.join(process.cwd(), 'node_modules/axe-core/axe.min.js'), 'utf8')
const FIRST_WORK = ['Healing', 'Acceptance', 'Courage', 'Compassion', 'Meaning', 'Intimacy', 'Virtue']
const SECOND_WORK = ['Gratitude', 'Resilience', 'Forgiveness', 'Serenity', 'Belonging', 'Humility', 'Joy']

const pairKey = (a: string, b: string) => [a.toLowerCase(), b.toLowerCase()].sort().join('+')

/** Answers from TABLE, makes up a plain new idea for any other pair, or refuses pairs listed in `refuse`. */
async function mockCombine(page: Page, refuse: string[] = []) {
  const calls: string[] = []
  await page.route('**/api/idea-lab/combine', async (route: Route) => {
    const { concept1, concept2 } = route.request().postDataJSON()
    const key = pairKey(concept1, concept2)
    calls.push(key)
    if (refuse.includes(key)) return route.fulfill({ status: 503, json: { error: 'Combination unavailable' } })
    const answer = TABLE[key] ?? { name: `Idea ${calls.length}`, emoji: '🔮', description: 'Something in between.' }
    return route.fulfill({ json: answer })
  })
  return calls
}

async function quietBackground(page: Page) {
  await page.route(/\/api\/(game-events|site-visits)/, route => route.fulfill({ status: 500, json: { error: 'unavailable' } }))
}

/** Seeds a save before the first load only, so reloads see what the game wrote. */
async function seed(page: Page, values: Record<string, unknown>) {
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    for (const [key, value] of Object.entries(entries)) {
      localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
    }
  }, values)
}

const asDiscoveries = (names: string[]) =>
  names.map(name => ({ id: name.toLowerCase(), name, emoji: '✨', description: `${name}, found earlier.` }))

/** A concept's chip, named by the words on it: the idea, then "gold" and "first" or "early" when it carries them. */
const concept = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}( gold)?( first| early)?$`) })
// The lab's own live region; the letter's keepsake has a quiet status line of its own
const announcement = (page: Page) => page.locator('div[role="status"].sr-only')
const BASE_CONCEPTS = 16
// The lab shows no tally; what the player owns is the concepts row itself.
const owned = (page: Page) => page.getByRole('toolbar', { name: 'Your Concepts' }).getByRole('button')
const shelf = (page: Page) => page.getByRole('region', { name: /golds|is complete/ })
const letter = (page: Page) => page.getByRole('region', { name: /^The (Great|Second) Work$/ })

async function combine(page: Page, a: string, b: string) {
  await concept(page, a).click()
  await concept(page, b).click()
}

async function startLab(page: Page) {
  await page.goto('/games/idea-lab')
  await page.getByRole('button', { name: 'Begin Exploring' }).click()
  await expect(concept(page, 'Love')).toBeVisible()
}

async function axeViolations(page: Page): Promise<string[]> {
  await page.evaluate(AXE_SOURCE)
  return page.evaluate(async () => {
    const axe = (window as unknown as {
      axe: { run: (context: unknown, options: unknown) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> }
    }).axe
    const result = await axe.run({ include: [['main']], exclude: [['nextjs-portal']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } })
    return result.violations.flatMap(v => v.nodes.map(n => `${v.id}: ${n.target.join(' ')}`))
  })
}

/** A day whose riddle has the given answer, so a test knows which riddle the page will show. */
function dayOf(answer: string): string {
  for (let offset = 0; offset < 60; offset++) {
    const day = dayKey(new Date(Date.UTC(2026, 11, 1 + offset)))
    if (riddleFor(day).answer === answer) return day
  }
  throw new Error(`No day has ${answer} for its riddle`)
}

// Every test runs on a day whose riddle hides a pair none of them happens to mix (Knowledge and Self)
const QUIET_DAY = dayOf('Introspection')
const atNoon = (day: string) => new Date(`${day}T12:00:00Z`)

test.beforeEach(async ({ page }) => {
  await quietBackground(page)
  await page.clock.setFixedTime(atNoon(QUIET_DAY))
})

test('a first-time player discovers, goes deeper, and keeps it all after a reload', async ({ page }) => {
  const calls = await mockCombine(page)
  await page.goto('/games/idea-lab')
  await expect(page.getByText('each hidden behind a riddle', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Begin Exploring' }).click()

  await expect(owned(page)).toHaveCount(BASE_CONCEPTS)

  await combine(page, 'Love', 'Fear')
  await expect(announcement(page)).toHaveText('New discovery: Jealousy. When love fears loss, it curdles into possession.')
  await expect(concept(page, 'Jealousy')).toBeVisible()
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 1)

  // A discovery is an ingredient too.
  await combine(page, 'Jealousy', 'Time')
  await expect(announcement(page)).toContainText('New discovery: Loyalty.')
  await combine(page, 'Time', 'Death')
  await expect(announcement(page)).toContainText('New discovery: Legacy.')
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 3)
  await expect(page.getByText(/\d+ (total|discover(y|ies))$/)).toHaveCount(0)

  await page.reload()
  // A returning player goes straight to the lab.
  await expect(concept(page, 'Loyalty')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Begin Exploring' })).toHaveCount(0)
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 3)

  // A remembered pair answers instantly, in either order, without asking again.
  await combine(page, 'Fear', 'Love')
  await expect(announcement(page)).toHaveText('Jealousy, already in your concepts. When love fears loss, it curdles into possession.')
  // Only the open-ended mix needed the service; curated pairs are answered in the page
  expect(calls).toEqual(['jealousy+time'])
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 3)
})

test('on a flaky connection the curated pairs still mix, and only open-ended pairs wait for the service', async ({ page }) => {
  let asked = 0
  await page.route('**/api/idea-lab/combine', (route) => {
    asked++
    return route.abort('internetdisconnected')
  })
  await startLab(page)

  await combine(page, 'Love', 'Fear')
  await expect(announcement(page)).toHaveText('New discovery: Jealousy. When love fears loss, it curdles into possession.')
  await combine(page, 'Order', 'Fear')
  await expect(announcement(page)).toContainText('New discovery: Perfectionism.')
  expect(asked).toBe(0)

  await combine(page, 'Jealousy', 'Time')
  await expect(announcement(page)).toHaveText(/^These two are keeping their secret for now\./)
  expect(asked).toBe(1)
})

test('Begin Exploring hands keyboard focus to the first concept', async ({ page }) => {
  await mockCombine(page)
  await page.goto('/games/idea-lab')
  await page.getByRole('button', { name: 'Begin Exploring' }).focus()
  await page.keyboard.press('Enter')
  await expect(concept(page, 'Love')).toBeFocused()
})

test('choosing the same concept twice puts it back instead of combining it with itself', async ({ page }) => {
  const calls = await mockCombine(page)
  await startLab(page)

  await concept(page, 'Hope').click()
  await expect(concept(page, 'Hope')).toHaveAttribute('aria-pressed', 'true')
  await concept(page, 'Hope').click()
  await expect(concept(page, 'Hope')).toHaveAttribute('aria-pressed', 'false')
  expect(calls).toEqual([])
})

test('after a result, the next pick starts a fresh pair and Clear empties the bench', async ({ page }) => {
  await mockCombine(page)
  await startLab(page)

  await combine(page, 'Chaos', 'Order')
  await expect(announcement(page)).toContainText('New discovery: Balance.')

  await concept(page, 'Love').click()
  await expect(concept(page, 'Love')).toHaveAttribute('aria-pressed', 'true')
  await expect(concept(page, 'Chaos')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText('The dance between structure and spontaneity.')).toHaveCount(0)

  await page.getByRole('button', { name: 'Clear' }).click()
  await expect(concept(page, 'Love')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText('Choose two concepts to combine them.').filter({ visible: true })).toBeVisible()
})

test('when a pair cannot be combined right now, nothing is saved and it can be tried again', async ({ page }) => {
  const calls = await mockCombine(page, ['jealousy+justice'])
  await startLab(page)
  await combine(page, 'Love', 'Fear')
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 1)

  await combine(page, 'Justice', 'Jealousy')
  await expect(announcement(page)).toHaveText(/^These two are keeping their secret for now\./)
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 1)
  await expect(concept(page, 'Mystery')).toHaveCount(0)

  await combine(page, 'Justice', 'Jealousy')
  await expect(announcement(page)).toHaveText(/^These two are keeping their secret for now\./)
  expect(calls).toEqual(['jealousy+justice', 'jealousy+justice'])
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ideaLab_discoveries') ?? '[]').length)
  expect(stored).toBe(1)
})

test('a result that matches a concept the player already has is not counted twice', async ({ page }) => {
  const calls = await mockCombine(page)
  await startLab(page)

  await combine(page, 'Love', 'Fear')
  await combine(page, 'Jealousy', 'Nature')
  await expect(announcement(page)).toContainText('Love, already in your concepts.')
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 1)
  await expect(concept(page, 'Love')).toHaveCount(1)

  await combine(page, 'Nature', 'Jealousy')
  await expect(announcement(page)).toContainText('Love, already in your concepts.')
  expect(calls).toEqual(['jealousy+nature'])
})

test('concepts stay locked while a pair is being combined', async ({ page }) => {
  let release: () => void = () => {}
  await page.route('**/api/idea-lab/combine', async route => {
    await new Promise<void>(resolve => { release = resolve })
    await route.fulfill({ json: TABLE['chaos+jealousy'] })
  })
  await startLab(page)
  await combine(page, 'Love', 'Fear')
  await expect(concept(page, 'Jealousy')).toBeVisible()

  await combine(page, 'Chaos', 'Jealousy')
  await expect(announcement(page)).toHaveText('Combining')
  await expect(concept(page, 'Love')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Reset all discoveries' })).toBeDisabled()

  release()
  await expect(announcement(page)).toContainText('New discovery: Restlessness.')
  await expect(concept(page, 'Love')).toBeEnabled()
})

test('reset asks first, can be cancelled from the keyboard, and clears everything for good', async ({ page }) => {
  await mockCombine(page)
  await startLab(page)
  await combine(page, 'Love', 'Fear')
  await expect(concept(page, 'Jealousy')).toBeVisible()

  const resetButton = page.getByRole('button', { name: 'Reset all discoveries' })
  await resetButton.click()
  const dialog = page.getByRole('dialog', { name: 'Reset all discoveries?' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()

  // Focus stays inside the dialog.
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Reset' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(resetButton).toBeFocused()
  await expect(concept(page, 'Jealousy')).toBeVisible()

  await resetButton.click()
  await dialog.getByRole('button', { name: 'Reset' }).click()
  await expect(concept(page, 'Jealousy')).toHaveCount(0)
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS)
  expect(await page.evaluate(() => localStorage.getItem('ideaLab_progress'))).toBeNull()

  await page.reload()
  await expect(page.getByRole('button', { name: 'Begin Exploring' })).toBeVisible()
})

test('can be played with the keyboard alone', async ({ page }) => {
  await mockCombine(page)
  await page.goto('/games/idea-lab')
  await page.getByRole('button', { name: 'Begin Exploring' }).focus()
  await page.keyboard.press('Enter')

  await concept(page, 'Chaos').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowRight')
  await expect(concept(page, 'Order')).toBeFocused()
  await page.keyboard.press('Space')

  await expect(announcement(page)).toContainText('New discovery: Balance.')
  // Regression: locking the chips while combining used to drop focus to the page
  await expect(concept(page, 'Order')).toBeFocused()
})

test('the concepts are a single Tab stop moved through with the arrow keys, with a way past them to the riddles', async ({ page }) => {
  await mockCombine(page)
  await page.goto('/games/idea-lab')
  await page.getByRole('button', { name: 'Begin Exploring' }).focus()
  await page.keyboard.press('Enter')
  const toolbar = page.getByRole('toolbar', { name: 'Your Concepts' })
  await expect(concept(page, 'Love')).toBeFocused()
  await expect(toolbar.locator('button[tabindex="0"]')).toHaveCount(1)

  await page.keyboard.press('ArrowRight')
  await expect(concept(page, 'Fear')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(concept(page, 'Love')).toBeFocused()
  await page.keyboard.press('End')
  await expect(concept(page, 'Other')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(concept(page, 'Love')).toBeFocused()

  await page.keyboard.press('ArrowDown')
  const below = page.locator(':focus')
  await expect(below).not.toHaveAccessibleName('Love')
  const [loveBox, belowBox] = [await concept(page, 'Love').boundingBox(), await below.boundingBox()]
  expect(belowBox?.y ?? 0).toBeGreaterThan((loveBox?.y ?? 0) + (loveBox?.height ?? 0) - 1)
  await page.keyboard.press('ArrowUp')
  await expect(concept(page, 'Love')).toBeFocused()

  // One Tab leaves the concepts; Shift+Tab comes back to the same one.
  await page.keyboard.press('End')
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="toolbar"]')))).toBe(false)
  await page.keyboard.press('Shift+Tab')
  await expect(concept(page, 'Other')).toBeFocused()

  await page.keyboard.press('Shift+Tab')
  const skip = page.getByRole('link', { name: 'Skip to the riddles' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'The seven golds' })).toBeFocused()
})

test('a finished Work is a few Tabs from the concepts, not one per concept', async ({ page }) => {
  await mockCombine(page)
  const found = ['Courage', 'Grief', 'Healing', 'Anxiety', 'Patience', 'Acceptance', 'Empathy', 'Understanding',
    'Compassion', 'Mortality', 'Legacy', 'Meaning', 'Vulnerability', 'Trust', 'Intimacy', 'Wisdom', 'Virtue']
  await seed(page, { ideaLab_discoveries: asDiscoveries(found) })
  await page.goto('/games/idea-lab')
  await concept(page, 'Love').focus()

  const begin = page.getByRole('button', { name: 'Begin the Second Work' })
  let presses = 0
  while (presses < 10 && !(await begin.evaluate(el => el === document.activeElement))) {
    await page.keyboard.press('Tab')
    presses++
  }
  await expect(begin).toBeFocused()
  // The cabinet, the shared lab's toggle and the shelf each take one stop; the concepts take one between them
  expect(presses).toBeLessThanOrEqual(5)
})

test('damaged saved data does not stop the lab from opening', async ({ page }) => {
  await mockCombine(page)
  await seed(page, { ideaLab_discoveries: '{not json', ideaLab_combinations: '"also wrong"', ideaLab_progress: '[1,2]' })
  await page.goto('/games/idea-lab')
  await page.getByRole('button', { name: 'Begin Exploring' }).click()

  await combine(page, 'Love', 'Fear')
  await expect(announcement(page)).toContainText('New discovery: Jealousy.')
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 1)
  await expect(shelf(page).getByText('Not yet found. Riddle:', { exact: false })).toHaveCount(7)
})

test('discoveries saved before the riddles existed keep loading, golds included', async ({ page }) => {
  await mockCombine(page)
  await seed(page, {
    ideaLab_discoveries: [{ id: 'courage', name: 'Courage', emoji: '🦁', description: 'Acting despite fear.' }, { id: 'grief', name: 'Grief', emoji: '💔' }],
    ideaLab_combinations: { 'fear+hope': 'courage', 'death+love': 'grief' },
  })
  await page.goto('/games/idea-lab')
  await expect(concept(page, 'Grief')).toBeVisible()
  await expect(shelf(page).getByText('Not yet found. Riddle:', { exact: false })).toHaveCount(6)
  await expect(shelf(page)).toContainText('Acting despite fear.')
})

test('every pair of starting ideas is answered by the real route without any outside call', async ({ page }) => {
  await startLab(page)

  // "love+fear" is written in reading order in the curated table.
  await combine(page, 'Love', 'Fear')
  await expect(announcement(page)).toContainText('New discovery: Jealousy.')
  await combine(page, 'Order', 'Fear')
  await expect(announcement(page)).toHaveText('New discovery: Perfectionism. Fear, dressed up as high standards.')
  await combine(page, 'Other', 'Time')
  await expect(announcement(page)).toContainText('New discovery: Friendship.')
})

test('a gold is celebrated with the riddle it answers, and the shelf keeps the rest as riddles', async ({ page }) => {
  await mockCombine(page)
  await startLab(page)

  const golds = shelf(page)
  // No running count of golds: the shelf shows riddles, not a score
  await expect(golds).not.toContainText(/\d+ of \d+/)
  await expect(golds).toContainText('A trembling that keeps walking toward the morning.')
  await expect(golds.getByText('Not yet found. Riddle:', { exact: false })).toHaveCount(7)
  // The riddles point at the ideas without naming them.
  await expect(golds).not.toContainText('Fear, carried by hope.')
  await expect(golds.getByText('Plainer:', { exact: true })).toHaveCount(0)

  await combine(page, 'Hope', 'Fear')
  await expect(announcement(page)).toHaveText('Gold: Courage. It answers: A trembling that keeps walking toward the morning. Acting despite fear because something matters more.')
  await expect(page.locator('[aria-hidden="true"]').getByText('It answers:', { exact: false }).filter({ visible: true })).toBeVisible()
  await expect(page.getByText(/One of the seven golds|\d+ of \d+/)).toHaveCount(0)
  await expect(golds).toContainText('Acting despite fear because something matters more.')
  await expect(golds.getByText('Not yet found. Riddle:', { exact: false })).toHaveCount(6)
})

test('riddles grow plainer one at a time, oldest first, and never take a clue back', async ({ page }) => {
  await mockCombine(page)
  await startLab(page)
  const golds = shelf(page)
  const plainer = golds.getByText('Plainer:', { exact: true })
  const ingredients = golds.getByText('Ingredients:', { exact: true })
  const bases = ['Love', 'Time', 'Death', 'Knowledge', 'Power', 'Freedom', 'Truth', 'Beauty', 'Justice', 'Chaos', 'Order', 'Nature', 'Self']

  for (let i = 0; i < 4; i++) await combine(page, bases[i], bases[i + 1])
  await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 4)
  await expect(plainer).toHaveCount(0)

  await combine(page, bases[4], bases[5])
  await expect(announcement(page)).toContainText('A riddle has grown plainer: Let love meet its ending, then let the dawn sit beside it.')
  await expect(plainer).toHaveCount(1)
  await expect(golds.getByRole('listitem').filter({ hasText: 'New clue' })).toContainText('A broken heart', { ignoreCase: true })

  for (let i = 5; i < 10; i++) await combine(page, bases[i], bases[i + 1])
  await expect(announcement(page)).toContainText('A riddle now names its ingredients: Grief (Love and Death) with Hope.')
  await expect(ingredients).toHaveCount(1)
  await expect(plainer).toHaveCount(1)

  // Finding a gold restarts the count; the next clue goes to the next riddle still hidden.
  await combine(page, 'Hope', 'Fear')
  await expect(announcement(page)).toContainText('Gold: Courage')
  for (const [a, b] of [['Order', 'Nature'], ['Nature', 'Self'], ['Self', 'Love'], ['Death', 'Truth']]) await combine(page, a, b)
  await expect(plainer).toHaveCount(1)
  await combine(page, 'Justice', 'Love')
  await expect(announcement(page)).toContainText('A riddle has grown plainer: Stretch a fear across the hours')
  await expect(plainer).toHaveCount(2)
  await expect(ingredients).toHaveCount(1)

  await page.reload()
  await expect(shelf(page).getByText('Plainer:', { exact: true })).toHaveCount(2)
  await expect(shelf(page).getByText('Ingredients:', { exact: true })).toHaveCount(1)
})

test('a save from when one clue level covered every riddle keeps the clues it had shown', async ({ page }) => {
  await mockCombine(page)
  await seed(page, {
    ideaLab_discoveries: asDiscoveries(['Courage']),
    ideaLab_progress: { work: 0, triesSinceGold: 9, hintLevel: 1 },
  })
  await page.goto('/games/idea-lab')
  await expect(shelf(page).getByText('Plainer:', { exact: true })).toHaveCount(6)
  await expect(shelf(page).getByText('Ingredients:', { exact: true })).toHaveCount(0)

  await combine(page, 'Love', 'Fear')
  await expect(announcement(page)).toHaveText(/^New discovery: Jealousy\./)
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ideaLab_progress') ?? 'null'))
  expect(saved).toEqual({ work: 0, triesSinceClue: 1, hints: [1, 1, 1, 1, 1, 1, 1] })
})

test('the seventh gold ends the Work with a letter that takes focus, then the Second Work begins', async ({ page }) => {
  await mockCombine(page)
  const found = ['Jealousy', 'Courage', 'Grief', 'Healing', 'Anxiety', 'Patience', 'Acceptance', 'Empathy', 'Understanding',
    'Compassion', 'Mortality', 'Legacy', 'Meaning', 'Vulnerability', 'Trust', 'Intimacy', 'Wisdom']
  await seed(page, { ideaLab_discoveries: asDiscoveries(found) })
  await page.goto('/games/idea-lab')
  await expect(shelf(page).getByText('Not yet found. Riddle:', { exact: false })).toHaveCount(1)

  await combine(page, 'Wisdom', 'Courage')
  await expect(announcement(page)).toContainText('The Great Work is complete. A letter has been written for you.')
  const scene = letter(page)
  await expect(scene.getByRole('heading', { name: 'The Great Work' })).toBeFocused()
  const lines = scene.getByRole('listitem')
  await expect(lines).toHaveCount(7)
  await expect(lines.first()).toContainText('First, you found Courage, which was only ever fear with somewhere to go.')
  await expect(lines.last()).toContainText('And last, you found Virtue')
  await expect(scene).toContainText('The very first thing you made here was Jealousy')
  await expect(scene).not.toContainText(/\d+ discoveries|everything after began there/)
  // The letter is a keepsake to save
  await expectKeepsakeSaves(page, { within: scene, fileName: /^the-alchemist-\d{4}-\d{2}-\d{2}\.png$/, describedAs: /The Great Work.*Courage, Healing/ })
  await expect(shelf(page).getByRole('heading', { name: 'The Great Work is complete' })).toBeVisible()

  await scene.getByRole('button', { name: 'Keep wandering' }).click()
  await expect(scene).toHaveCount(0)
  // Back to the concept the player last picked.
  await expect(concept(page, 'Courage')).toBeFocused()

  await shelf(page).getByRole('button', { name: 'Read the letter from the Great Work' }).click()
  await expect(letter(page).getByRole('heading', { name: 'The Great Work' })).toBeFocused()
  await letter(page).getByRole('button', { name: 'Begin the Second Work' }).click()

  await expect(announcement(page)).toHaveText('The Second Work begins. Seven new riddles are on the shelf.')
  await expect(page.getByRole('heading', { name: 'The Second Work: seven new golds' })).toBeFocused()
  await expect(shelf(page).getByText('Not yet found. Riddle:', { exact: false })).toHaveCount(7)
  await expect(shelf(page)).toContainText('The owl, looking in a mirror.')

  // Golds of the second Work are made from what the player already knows.
  await combine(page, 'Wisdom', 'Self')
  await expect(announcement(page)).toContainText('Gold: Humility. It answers:')

  await page.reload()
  await expect(page.getByRole('heading', { name: 'The Second Work: seven new golds' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Read the letter from the Great Work' })).toBeVisible()
})

test('every gold of both Works can be reached from the starting ideas through the real curated pairs', async ({ page }) => {
  test.setTimeout(90_000)
  await startLab(page)
  const firstWork: Array<[string, string]> = [
    ['Hope', 'Fear'], ['Love', 'Death'], ['Grief', 'Hope'], ['Fear', 'Time'], ['Time', 'Hope'],
    ['Anxiety', 'Patience'], ['Love', 'Other'], ['Knowledge', 'Other'], ['Empathy', 'Understanding'],
    ['Fear', 'Death'], ['Time', 'Death'], ['Mortality', 'Legacy'], ['Love', 'Truth'], ['Love', 'Freedom'],
    ['Vulnerability', 'Trust'], ['Time', 'Knowledge'], ['Wisdom', 'Courage'],
  ]
  for (const [a, b] of firstWork) {
    await combine(page, a, b)
    await expect(announcement(page)).toContainText(/New discovery|Gold:/)
  }
  await expect(letter(page).getByRole('heading', { name: 'The Great Work' })).toBeFocused()
  await letter(page).getByRole('button', { name: 'Begin the Second Work' }).click()

  const secondWork: Array<[string, string]> = [
    ['Death', 'Beauty'], ['Impermanence', 'Love'], ['Courage', 'Time'], ['Empathy', 'Justice'], ['Chaos', 'Order'],
    ['Balance', 'Patience'], ['Self', 'Other'], ['Relationship', 'Trust'], ['Wisdom', 'Self'], ['Nature', 'Beauty'],
    ['Wonder', 'Freedom'],
  ]
  for (const [a, b] of secondWork) {
    await combine(page, a, b)
    await expect(announcement(page)).toContainText(/New discovery|Gold:/)
  }
  await expect(letter(page).getByRole('heading', { name: 'The Second Work' })).toBeFocused()
  for (const name of [...FIRST_WORK, ...SECOND_WORK]) await expect(concept(page, name)).toBeVisible()
})

test('has no accessibility violations in light or dark, including the letter', async ({ page }) => {
  await mockCombine(page)
  const found = ['Courage', 'Grief', 'Healing', 'Anxiety', 'Patience', 'Acceptance', 'Empathy', 'Understanding',
    'Compassion', 'Mortality', 'Legacy', 'Meaning', 'Vulnerability', 'Trust', 'Intimacy', 'Wisdom']
  await seed(page, { ideaLab_discoveries: asDiscoveries(found), ideaLab_progress: { work: 0, triesSinceGold: 12, hintLevel: 2 } })
  await page.goto('/games/idea-lab')
  await combine(page, 'Love', 'Fear')
  await expect(announcement(page)).toContainText('New discovery')
  expect(await axeViolations(page)).toEqual([])
  await expectOneGo(page)

  await combine(page, 'Wisdom', 'Courage')
  await expect(letter(page)).toBeVisible()
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  // The letter prints line by line; axe would read a line mid-fade as low contrast
  await page.evaluate(() =>
    Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined)))
  )
  expect(await axeViolations(page)).toEqual([])
  await expectOneGo(page)
})

test('a found gold warms its riddle on the shelf, and what it answers arrives one beat later', async ({ page }) => {
  await mockCombine(page)
  await startLab(page)

  await combine(page, 'Hope', 'Fear')
  const turning = shelf(page).getByRole('listitem').filter({ hasText: 'Just found. Riddle:' })
  await expect(turning).toHaveCount(1)
  await expect(turning).toContainText('A trembling that keeps walking toward the morning.')
  await expect(turning).toHaveClass(/alchemist-gold-turn/)
  // The live region already read it out; the answer on the shelf starts hidden and settles in after the outline has turned gold.
  const answer = turning.locator('.alchemist-gold-answer')
  await expect(answer).toContainText('Courage')
  await expect.poll(() => answer.evaluate(el => Number(getComputedStyle(el).opacity))).toBe(1)
  // The dashed riddle outline has turned to a solid brass edge
  await expect(turning).toHaveCSS('border-top-style', 'solid')
  await expect(turning).toBeInViewport()

  // The next pair files it away with the other golds.
  await concept(page, 'Love').click()
  await expect(shelf(page).getByText('Just found. Riddle:', { exact: false })).toHaveCount(0)
  await expect(shelf(page)).toContainText('Acting despite fear because something matters more.')
})

test('with reduced motion the gold moment is a still frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockCombine(page)
  await startLab(page)

  await combine(page, 'Hope', 'Fear')
  const turning = shelf(page).getByRole('listitem').filter({ hasText: 'Just found. Riddle:' })
  await expect(turning).not.toHaveClass(/alchemist-gold-turn/)
  await expect(turning).toHaveClass(/alchemist-gold-settled/)
  await expect(page.locator('.alchemist-gold-answer')).toHaveCount(0)
  await expect(page.locator('[aria-hidden="true"]').getByText('It answers:', { exact: false }).filter({ visible: true })).toBeVisible()
})

test('the cabinet beside the concepts keeps every idea made, newest first, to be opened and read again', async ({ page }) => {
  await mockCombine(page)
  await startLab(page)
  const cabinet = page.getByRole('region', { name: 'Your cabinet' })
  await expect(cabinet).toContainText('Empty for now.')

  await combine(page, 'Love', 'Fear')
  await expect(announcement(page)).toContainText('New discovery: Jealousy.')
  await combine(page, 'Love', 'Death')
  await expect(announcement(page)).toContainText('New discovery: Grief.')

  const drawers = cabinet.getByRole('button')
  await expect(drawers).toHaveCount(2)
  await expect(drawers.nth(0)).toHaveAccessibleName('Reread Grief')
  await expect(drawers.nth(1)).toHaveAccessibleName('Reread Jealousy')
  await expect(cabinet.locator('button[tabindex="0"]')).toHaveCount(1)

  // Keyboard: arrows move between drawers, Enter opens one in place.
  await drawers.first().focus()
  await page.keyboard.press('ArrowDown')
  await expect(cabinet.getByRole('button', { name: 'Reread Jealousy' })).toBeFocused()
  await page.keyboard.press('Enter')
  const jealousy = cabinet.getByRole('button', { name: 'Reread Jealousy' })
  await expect(jealousy).toHaveAttribute('aria-expanded', 'true')
  const reading = page.locator(`#${await jealousy.getAttribute('aria-controls')}`)
  await expect(reading).toBeVisible()
  await expect(reading).toContainText('When love fears loss, it curdles into possession.')
  await expect(reading).toContainText(/Made from .*Fear and .*Love/)

  // Its place is the empty space under the concepts, not below the riddles.
  const [conceptsBox, cabinetBox, riddlesBox] = await Promise.all([
    page.getByRole('toolbar', { name: 'Your Concepts' }).boundingBox(), cabinet.boundingBox(), shelf(page).boundingBox(),
  ])
  expect(cabinetBox!.y).toBeGreaterThan(conceptsBox!.y + conceptsBox!.height)
  expect(cabinetBox!.x + cabinetBox!.width).toBeLessThanOrEqual(riddlesBox!.x)

  await page.keyboard.press('Enter')
  await expect(reading).toBeHidden()
  expect(await page.evaluate(() => Object.keys(localStorage).filter(key => !key.startsWith('ideaLab_') && /cabinet/i.test(key)))).toEqual([])
})

/** Answers where a player stands among an idea's finders: `places` maps an idea's name to its place. */
async function mockFound(page: Page, places: Record<string, number>, status = 200) {
  const calls: { concept1: string; concept2: string; name: string }[] = []
  await page.route('**/api/idea-lab/found', async (route: Route) => {
    const body = route.request().postDataJSON()
    calls.push(body)
    return route.fulfill({ status, json: status === 200 ? { place: places[body.name] ?? null } : { error: 'unavailable' } })
  })
  return calls
}

/** The shared lab's answers: each pair's idea, and whether this player is the first to mix the pair. */
async function mockSharedLab(page: Page, firstMixes: string[]) {
  await page.route('**/api/idea-lab/combine', async (route: Route) => {
    const { concept1, concept2 } = route.request().postDataJSON()
    const key = pairKey(concept1, concept2)
    return route.fulfill({ json: { ...TABLE[key], firstMix: firstMixes.includes(key) } })
  })
}

/** Lets what is easing in finish first: a line caught half-faded reads to axe as low contrast. */
const settled = (page: Page) =>
  page.evaluate(() => Promise.all(document.getAnimations()
    .filter(animation => animation.effect?.getTiming().iterations !== Infinity)
    .map(animation => animation.finished.catch(() => undefined))))

test.describe('first finds', () => {
  test('the first player to reach an idea is told so, and its card keeps the mark after a reload', async ({ page }) => {
    await mockSharedLab(page, ['jealousy+time'])
    const found = await mockFound(page, { Loyalty: 1 })
    await startLab(page)

    // A hand-written idea is everyone's: nobody is asked who found it first
    await combine(page, 'Love', 'Fear')
    await expect(announcement(page)).toContainText('New discovery: Jealousy.')

    await combine(page, 'Jealousy', 'Time')
    await expect(announcement(page)).toHaveText('First find. Nobody had reached this idea before you.')
    expect(found).toEqual([{ concept1: 'Jealousy', concept2: 'Time', name: 'Loyalty' }])

    const bench = page.locator('[class*="wideBench"]')
    await expect(bench).toContainText('First find')
    await expect(bench).toContainText('Nobody had reached this idea before you.')
    await expect(concept(page, 'Loyalty')).toContainText('first')
    await expect(concept(page, 'Jealousy')).not.toContainText('first')

    const cabinet = page.getByRole('region', { name: 'Your cabinet' })
    const drawer = cabinet.getByRole('button', { name: 'Reread Loyalty first find' })
    await drawer.click()
    await expect(page.locator(`#${await drawer.getAttribute('aria-controls')}`)).toContainText('Nobody had reached this idea before you.')
    await settled(page)
    expect(await axeViolations(page)).toEqual([])

    await page.reload()
    await expect(concept(page, 'Loyalty')).toContainText('first')
    await expect(cabinet.getByRole('button', { name: 'Reread Loyalty first find' })).toBeVisible()
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ideaLab_firstMixes') ?? '[]'))).toEqual(['jealousy+time'])

    // Made again, the pair answers from the browser and still says whose find it was
    await combine(page, 'Time', 'Jealousy')
    await expect(announcement(page)).toHaveText(
      'Loyalty, already in your concepts. Devotion that keeps showing up. First find. Nobody had reached this idea before you.'
    )
    expect(found).toHaveLength(1)
  })

  test('an early finder and a later one each hear where they stand, and only the early one gets a mark', async ({ page }) => {
    await mockSharedLab(page, [])
    await mockFound(page, { Loyalty: 4, Restlessness: 38 })
    await startLab(page)
    await combine(page, 'Love', 'Fear')
    await expect(announcement(page)).toContainText('New discovery: Jealousy.')

    await combine(page, 'Jealousy', 'Time')
    await expect(announcement(page)).toHaveText('Early find. Only 3 other players had reached this before you.')
    await expect(concept(page, 'Loyalty')).toContainText('early')

    await combine(page, 'Chaos', 'Jealousy')
    await expect(announcement(page)).toHaveText('37 other players had found this too.')
    await expect(page.locator('[class*="wideBench"]')).toContainText('37 other players had found this too.')
    await expect(concept(page, 'Restlessness')).not.toContainText(/first|early/)
    expect(await axeViolations(page)).toEqual([])
  })

  test('a pair nobody had mixed is marked even when what it makes is already on the shelf', async ({ page }) => {
    await mockSharedLab(page, ['jealousy+nature'])
    const found = await mockFound(page, {})
    await startLab(page)
    await combine(page, 'Love', 'Fear')
    await expect(announcement(page)).toContainText('New discovery: Jealousy.')

    await combine(page, 'Jealousy', 'Nature')
    await expect(announcement(page)).toContainText('Love, already in your concepts.')
    await expect(announcement(page)).toContainText('First mix. Nobody had put these two together before you.')
    expect(found).toEqual([])
  })

  test('when the shared lab cannot say who was first, the idea is kept all the same', async ({ page }) => {
    await mockSharedLab(page, [])
    await mockFound(page, {}, 500)
    await startLab(page)
    await combine(page, 'Love', 'Fear')
    await expect(announcement(page)).toContainText('New discovery: Jealousy.')

    await combine(page, 'Jealousy', 'Time')
    await expect(announcement(page)).toHaveText('New discovery: Loyalty. Devotion that keeps showing up.')
    await expect(concept(page, 'Loyalty')).not.toContainText(/first|early/)
    await page.reload()
    await expect(concept(page, 'Loyalty')).toBeVisible()
  })

  test('a save from before finds were counted loads as it was, and resetting clears the first mixes too', async ({ page }) => {
    await mockSharedLab(page, [])
    await mockFound(page, {})
    await seed(page, {
      ideaLab_discoveries: [{ id: 'jealousy', name: 'Jealousy', emoji: '💚', description: 'Old.' }, { id: 'dread', name: 'Dread', emoji: '⏳' }],
      ideaLab_combinations: { 'fear+love': 'jealousy' },
      ideaLab_firstMixes: ['dread+jealousy'],
    })
    await page.goto('/games/idea-lab')
    await expect(concept(page, 'Dread')).toBeVisible()
    await expect(concept(page, 'Dread')).not.toContainText(/first|early/)
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 2)

    await page.getByRole('button', { name: 'Reset all discoveries' }).click()
    await page.getByRole('button', { name: 'Reset', exact: true }).click()
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS)
    expect(await page.evaluate(() => localStorage.getItem('ideaLab_firstMixes'))).toBeNull()
  })
})

const TOOL_TABLE: Record<string, { name: string; emoji: string; description: string }> = {
  'distill>jealousy': { name: 'Wanting', emoji: '🫴', description: 'Under the watching, a wish to be chosen.' },
  'distill>love': { name: 'Attention', emoji: '👀', description: 'Before anything else, it is noticing someone.' },
  'invert>grief': { name: 'Trust', emoji: '🤲', description: 'The same closeness, with the grip let go.' },
}

/** A tool's answers, from TOOL_TABLE; a use listed in `refuse` is turned away, and `firsts` are first tries. */
async function mockTools(page: Page, { refuse = [], firsts = [] }: { refuse?: string[]; firsts?: string[] } = {}) {
  const calls: string[] = []
  await page.route('**/api/idea-lab/transform', async (route: Route) => {
    const { tool, concept } = route.request().postDataJSON()
    const key = `${tool}>${concept.toLowerCase()}`
    calls.push(key)
    if (refuse.includes(key)) return route.fulfill({ status: 503, json: { error: 'Tool unavailable' } })
    return route.fulfill({ json: { ...TOOL_TABLE[key], firstMix: firsts.includes(key) } })
  })
  return calls
}

const NINE_IDEAS = ['Grief', 'Legacy', 'Wisdom', 'Vertigo', 'Denial', 'Mortality', 'Anxiety', 'Trust', 'Empathy']
const tools = (page: Page) => page.getByRole('group', { name: 'Tools' })
const tool = (page: Page, name: string) => tools(page).getByRole('button', { name: new RegExp(`^${name}( new)? tool$`) })

test.describe('tools', () => {
  test('a new player sees no tools, then one quiet line, and Distill arrives with the tenth idea', async ({ page }) => {
    await mockCombine(page)
    await startLab(page)
    await expect(tools(page)).toHaveCount(0)
    await expect(page.getByText(/a new tool/)).toHaveCount(0)

    await page.evaluate((ideas) => localStorage.setItem('ideaLab_discoveries', JSON.stringify(ideas)), asDiscoveries(NINE_IDEAS))
    await page.reload()
    await expect(tools(page)).toHaveCount(0)
    await expect(page.getByText('A new tool is close. Keep mixing.')).toBeVisible()

    await combine(page, 'Love', 'Fear')
    await expect(announcement(page)).toContainText('New discovery: Jealousy.')
    await expect(announcement(page)).toContainText('A new tool has arrived: Distill. Boils one idea down to what is at its heart.')
    await expect(tool(page, 'Distill')).toContainText('new')
    await expect(page.getByText('New tool: Distill.')).toBeVisible()
    await expect(page.getByText('Keep making ideas and a new tool will arrive.')).toBeVisible()
    await settled(page)
    expect(await axeViolations(page)).toEqual([])
  })

  test('a tool is picked like an idea, works on one idea, and what it made is kept and told in the cabinet', async ({ page }) => {
    await mockCombine(page)
    const used = await mockTools(page)
    await mockFound(page, {})
    await seed(page, { ideaLab_discoveries: asDiscoveries([...NINE_IDEAS, 'Jealousy']) })
    await page.goto('/games/idea-lab')

    await tool(page, 'Distill').click()
    await expect(tool(page, 'Distill')).toHaveAttribute('aria-pressed', 'true')
    await expect(tool(page, 'Distill')).not.toContainText('new')
    await expect(page.getByText('New tool: Distill.')).toHaveCount(0)
    await expect(page.locator('[class*="wideBench"]')).toContainText('Boils one idea down to what is at its heart. Now pick one idea.')

    await concept(page, 'Jealousy').click()
    await expect(announcement(page)).toHaveText('New discovery: Wanting. Under the watching, a wish to be chosen.')
    expect(used).toEqual(['distill>jealousy'])
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 11)

    const cabinet = page.getByRole('region', { name: 'Your cabinet' })
    const drawer = cabinet.getByRole('button', { name: 'Reread Wanting' })
    await drawer.click()
    await expect(page.locator(`#${await drawer.getAttribute('aria-controls')}`)).toContainText('Jealousy, distilled')

    // What a tool made is itself an idea: it can be mixed, and distilled again
    await combine(page, 'Wanting', 'Time')
    await expect(announcement(page)).toContainText('New discovery: Idea 1.')

    await page.reload()
    await expect(tool(page, 'Distill')).not.toContainText('new')
    // The idea first, then the tool: the same work, remembered without asking again
    await concept(page, 'Jealousy').click()
    await tool(page, 'Distill').click()
    await expect(announcement(page)).toContainText('Wanting, already in your concepts.')
    expect(used).toEqual(['distill>jealousy'])
  })

  test('the first player to use a tool on an idea is told so, and can be the first to find what it makes', async ({ page }) => {
    await mockCombine(page)
    await mockTools(page, { firsts: ['distill>jealousy', 'distill>love'] })
    const found = await mockFound(page, { Attention: 1 })
    await seed(page, { ideaLab_discoveries: asDiscoveries([...NINE_IDEAS, 'Jealousy']), ideaLab_tools: ['distill'] })
    await page.goto('/games/idea-lab')

    await tool(page, 'Distill').click()
    await concept(page, 'Jealousy').click()
    await expect(announcement(page)).toHaveText(
      'New discovery: Wanting. Under the watching, a wish to be chosen. First try. Nobody had distilled this idea before you.'
    )

    await concept(page, 'Love').click()
    await tool(page, 'Distill').click()
    await expect(announcement(page)).toHaveText('First find. Nobody had reached this idea before you.')
    expect(found).toEqual([
      { tool: 'distill', concept: 'Jealousy', name: 'Wanting' },
      { tool: 'distill', concept: 'Love', name: 'Attention' },
    ])
    await expect(concept(page, 'Attention')).toContainText('first')
  })

  test('a second tool swaps in for the first, and a tool that cannot answer keeps nothing', async ({ page }) => {
    await mockCombine(page)
    const used = await mockTools(page, { refuse: ['distill>love'] })
    await seed(page, {
      ideaLab_discoveries: asDiscoveries([...FIRST_WORK, 'Jealousy', 'Grief', 'Trust']),
      ideaLab_tools: ['distill', 'invert'],
    })
    await page.goto('/games/idea-lab')
    await expect(tool(page, 'Distill')).toBeVisible()
    await expect(tool(page, 'Invert')).toBeVisible()
    await expect(tool(page, 'Age')).toHaveCount(0)

    await tool(page, 'Distill').click()
    await tool(page, 'Invert').click()
    await expect(tool(page, 'Distill')).toHaveAttribute('aria-pressed', 'false')
    await expect(tool(page, 'Invert')).toHaveAttribute('aria-pressed', 'true')
    expect(used).toEqual([])

    // Trust is already on the shelf, so the tool has found the way to an idea the player owns
    await concept(page, 'Grief').click()
    await expect(announcement(page)).toContainText('Trust, already in your concepts.')

    await tool(page, 'Distill').click()
    await concept(page, 'Love').click()
    await expect(announcement(page)).toHaveText('This one is keeping its secret for now. Try another idea, or come back to it later.')
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 10)
  })

  test('finishing the first Work brings Invert', async ({ page }) => {
    await mockCombine(page)
    await seed(page, { ideaLab_discoveries: asDiscoveries(FIRST_WORK.filter(gold => gold !== 'Courage')) })
    await page.goto('/games/idea-lab')
    await expect(tools(page)).toHaveCount(0)
    await expect(page.getByText('Keep making ideas and a new tool will arrive.')).toBeVisible()

    await combine(page, 'Hope', 'Fear')
    await expect(announcement(page)).toContainText('The Great Work is complete.')
    await expect(announcement(page)).toContainText('A new tool has arrived: Invert. Turns one idea over, to show what stands opposite it.')
    await expect(tool(page, 'Invert')).toBeVisible()
    await expect(tool(page, 'Distill')).toHaveCount(0)
  })

  test('resetting puts the tools away again', async ({ page }) => {
    await mockCombine(page)
    await seed(page, { ideaLab_discoveries: asDiscoveries([...NINE_IDEAS, 'Jealousy']), ideaLab_tools: ['distill'] })
    await page.goto('/games/idea-lab')
    await expect(tool(page, 'Distill')).toBeVisible()

    await page.getByRole('button', { name: 'Reset all discoveries' }).click()
    await page.getByRole('button', { name: 'Reset', exact: true }).click()
    await expect(tools(page)).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('ideaLab_tools'))).toBeNull()
  })
})

/** The shared lab's sorting: `sortings` maps an idea's name to its family and weight; anything else is "not yet". */
async function mockTraits(page: Page, sortings: Record<string, { family: string; weight: string }>, status = 200) {
  const calls: string[][] = []
  await page.route('**/api/idea-lab/traits', async (route: Route) => {
    const { names } = route.request().postDataJSON() as { names: string[] }
    calls.push(names)
    if (status !== 200) return route.fulfill({ status, json: { error: 'unavailable' } })
    return route.fulfill({ json: { traits: Object.fromEntries(names.map(name => [name, sortings[name] ?? null])) } })
  })
  return calls
}

const family = (page: Page, name: string) => page.getByRole('region', { name: 'Your cabinet' }).getByRole('group', { name })

test.describe('families', () => {
  test('a small cabinet is one plain shelf; with the fifth idea it sorts into families and says what each still lacks', async ({ page }) => {
    await mockCombine(page)
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Grief', 'Trust', 'Wisdom', 'Legacy']) })
    await page.goto('/games/idea-lab')
    const cabinet = page.getByRole('region', { name: 'Your cabinet' })
    await expect(cabinet.getByRole('button')).toHaveCount(4)
    await expect(cabinet.getByRole('group')).toHaveCount(0)
    await expect(cabinet.getByRole('button', { name: 'Reread Grief', exact: true })).toBeVisible()

    await combine(page, 'Love', 'Fear')
    await expect(announcement(page)).toContainText('New discovery: Jealousy.')
    await expect(announcement(page)).toContainText('Your cabinet now sorts your ideas into families.')
    await expect(cabinet.getByRole('heading', { level: 3 })).toHaveText(['Feelings', 'Bonds', 'Forces', 'Insights'])
    await expect(family(page, 'Feelings')).toContainText('Still to find: a light one and a bittersweet one.')
    await expect(family(page, 'Bonds')).toContainText('Still to find: a bittersweet one and a heavy one.')
    await expect(family(page, 'Feelings').getByRole('button')).toHaveCount(2)

    // The weight is said as well as drawn
    const drawer = cabinet.getByRole('button', { name: 'Reread Jealousy heavy' })
    await drawer.click()
    await expect(page.locator(`#${await drawer.getAttribute('aria-controls')}`)).toContainText('A heavy feeling.')
    await settled(page)
    expect(await axeViolations(page)).toEqual([])

    // Arrow keys walk the whole cabinet, family after family
    await family(page, 'Feelings').getByRole('button').last().focus()
    await page.keyboard.press('ArrowDown')
    await expect(family(page, 'Bonds').getByRole('button').first()).toBeFocused()
  })

  test('a family made whole gives a new starting idea, which stays after a reload and can be mixed', async ({ page }) => {
    await mockCombine(page)
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Grief', 'Wisdom', 'Legacy', 'Trust', 'Yearning']) })
    await page.goto('/games/idea-lab')
    await expect(family(page, 'Feelings')).toContainText('Still to find: a light one.')
    await expect(concept(page, 'Longing')).toHaveCount(0)
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 5)

    await combine(page, 'Fear', 'Beauty')
    await expect(announcement(page)).toContainText('New discovery: Awe.')
    await expect(announcement(page)).toContainText('A family is whole: Feelings. Longing has joined your concepts.')
    await expect(concept(page, 'Longing')).toBeVisible()
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 7)
    await expect(family(page, 'Feelings')).toContainText('Whole. Longing has joined your concepts.')

    await page.reload()
    await expect(concept(page, 'Longing')).toBeVisible()
    await combine(page, 'Longing', 'Time')
    await expect(announcement(page)).toContainText('New discovery: Idea 1.')
  })

  test('an idea a mix made up is sorted by the shared lab, kept in the save, and asked about only while an answer may come', async ({ page }) => {
    await mockCombine(page)
    const asked = await mockTraits(page, { Dread: { family: 'feeling', weight: 'heavy' } })
    await seed(page, {
      ideaLab_discoveries: [
        ...asDiscoveries(['Grief', 'Trust', 'Wisdom']),
        { id: 'dread', name: 'Dread', emoji: '🌑', description: 'Fear with a date on it.' },
        { id: 'suspense', name: 'Suspense', emoji: '⏳', description: 'Holding your breath.' },
      ],
    })
    await page.goto('/games/idea-lab')

    await expect(family(page, 'Feelings').getByRole('button', { name: 'Reread Dread heavy' })).toBeVisible()
    await expect(family(page, 'Not yet sorted').getByRole('button')).toHaveCount(1)
    await expect(family(page, 'Not yet sorted').getByRole('button')).toHaveAccessibleName('Reread Suspense')
    await expect.poll(() => asked).toEqual([['Dread', 'Suspense'], ['Suspense']])
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ideaLab_discoveries') ?? '[]'))
    expect(saved.find((idea: { id: string }) => idea.id === 'dread')).toMatchObject({ family: 'feeling', weight: 'heavy' })
    expect(saved.find((idea: { id: string }) => idea.id === 'suspense')).not.toHaveProperty('family')

    await page.reload()
    await expect(family(page, 'Feelings').getByRole('button', { name: 'Reread Dread heavy' })).toBeVisible()
  })

  test('when sorting is unavailable the made-up ideas wait in a group of their own, and everything else works', async ({ page }) => {
    await mockCombine(page)
    await mockTraits(page, {}, 500)
    await seed(page, {
      ideaLab_discoveries: [...asDiscoveries(['Grief', 'Trust', 'Wisdom', 'Legacy']), { id: 'dread', name: 'Dread', emoji: '🌑' }],
    })
    await page.goto('/games/idea-lab')
    await expect(family(page, 'Not yet sorted').getByRole('button')).toHaveCount(1)
    await expect(family(page, 'Feelings').getByRole('button')).toHaveCount(1)

    await combine(page, 'Love', 'Fear')
    await expect(announcement(page)).toContainText('New discovery: Jealousy.')
    await expect(family(page, 'Feelings').getByRole('button')).toHaveCount(2)
  })
})

const daily = (page: Page) => page.getByRole('region', { name: 'Today’s riddle' })

test.describe('the daily riddle', () => {
  test('waits until a new player has made three ideas, then shows the riddle the day gives everyone', async ({ page }) => {
    await mockCombine(page)
    await startLab(page)
    await expect(daily(page)).toHaveCount(0)

    await combine(page, 'Love', 'Fear')
    await combine(page, 'Time', 'Death')
    await expect(announcement(page)).toContainText('New discovery: Legacy.')
    await expect(daily(page)).toHaveCount(0)
    await combine(page, 'Hope', 'Fear')
    await expect(announcement(page)).toContainText('Gold: Courage')

    await expect(daily(page)).toContainText('A lamp carried down into your own cellar.')
    await expect(daily(page)).toContainText('One riddle a day, the same for everyone.')
    await expect(daily(page).getByText('Plainer:')).toHaveCount(0)
    await settled(page)
    expect(await axeViolations(page)).toEqual([])
  })

  test('answering it is said, kept for the day, and tomorrow brings another', async ({ page }) => {
    await mockCombine(page)
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy', 'Legacy', 'Trust']) })
    await page.goto('/games/idea-lab')
    await expect(daily(page)).toContainText('A lamp carried down into your own cellar.')

    await combine(page, 'Self', 'Knowledge')
    await expect(announcement(page)).toContainText('New discovery: Introspection.')
    await expect(announcement(page)).toContainText('Today’s riddle is answered: Introspection.')
    await expect(daily(page)).toContainText('Answered. Everyone has this riddle today, and a new one comes tomorrow.')
    await expect(daily(page)).toContainText('Turning the mind inward to examine itself.')

    await page.reload()
    await expect(daily(page)).toContainText('Answered.')

    const tomorrow = dayKey(new Date(atNoon(QUIET_DAY).getTime() + 86_400_000))
    await page.clock.setFixedTime(atNoon(tomorrow))
    await page.reload()
    await expect(daily(page)).toContainText(riddleFor(tomorrow).riddle)
    await expect(daily(page)).not.toContainText('Answered.')
  })

  test('it grows plainer after a few mixes without the answer, then names its two ideas, and never counts', async ({ page }) => {
    await mockCombine(page)
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy', 'Legacy', 'Trust']) })
    await page.goto('/games/idea-lab')
    const pairs = [['Order', 'Fear'], ['Chaos', 'Order'], ['Love', 'Death'], ['Time', 'Hope'], ['Love', 'Time'], ['Fear', 'Time'], ['Truth', 'Self'], ['Death', 'Hope']]

    for (const [a, b] of pairs.slice(0, 3)) await combine(page, a, b)
    await expect(daily(page).getByText('Plainer:')).toHaveCount(0)
    await combine(page, pairs[3][0], pairs[3][1])
    await expect(announcement(page)).toContainText('Today’s riddle has grown plainer: Learning, pointed inward.')
    await expect(daily(page)).toContainText('Plainer: Learning, pointed inward.')

    for (const [a, b] of pairs.slice(4)) await combine(page, a, b)
    await expect(announcement(page)).toContainText('Today’s riddle now names its ingredients: Knowledge and Self.')
    await expect(daily(page)).toContainText('Ingredients: Knowledge and Self.')
    await expect(daily(page)).not.toContainText(/\d/)
  })
})

/** The day's count of solvers: a GET says how many so far, a POST adds this player and says how many now. */
async function mockDailyCount(page: Page, day: string, before: number | null) {
  const told: unknown[] = []
  let solvers = before
  await page.route('**/api/idea-lab/daily', async (route: Route) => {
    if (route.request().method() === 'POST') {
      told.push(route.request().postDataJSON())
      solvers = (solvers ?? 0) + 1
    }
    return route.fulfill({ json: { day, solvers } })
  })
  return told
}

async function mockGift(page: Page, ideas: Record<string, { name: string; emoji: string; description: string }>) {
  const asked: string[] = []
  await page.route('**/api/idea-lab/gift**', async (route: Route) => {
    const slug = new URL(route.request().url()).searchParams.get('gift') ?? ''
    asked.push(slug)
    return route.fulfill({ json: { idea: ideas[slug] ?? null } })
  })
  return asked
}

const giftCard = (page: Page) => page.getByRole('region', { name: /^A gift/ })
const sharedLab = (page: Page) => page.getByRole('region', { name: 'The shared lab' })

test.describe('what players share', () => {
  test('the daily riddle says how many players have answered it, and counts this player once', async ({ page }) => {
    await mockCombine(page)
    const told = await mockDailyCount(page, QUIET_DAY, 213)
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy', 'Legacy', 'Trust']) })
    await page.goto('/games/idea-lab')
    await expect(daily(page)).toContainText('213 players have answered it today.')

    await combine(page, 'Self', 'Knowledge')
    await expect(daily(page)).toContainText('You and 213 other players have answered it today.')
    expect(told).toEqual([{ day: QUIET_DAY, concept1: 'Knowledge', concept2: 'Self' }])
    await settled(page)
    expect(await axeViolations(page)).toEqual([])

    // Coming back later the same day, or starting the whole lab again, never counts a second answer
    await page.reload()
    await expect(daily(page)).toContainText('You and 213 other players have answered it today.')
    await page.getByRole('button', { name: 'Reset all discoveries' }).click()
    await page.getByRole('button', { name: 'Reset', exact: true }).click()
    await combine(page, 'Love', 'Fear')
    await combine(page, 'Time', 'Death')
    await combine(page, 'Love', 'Death')
    await expect(daily(page)).toContainText('214 players have answered it today.')
    await combine(page, 'Self', 'Knowledge')
    await expect(daily(page)).toContainText('Answered.')
    expect(told).toHaveLength(1)
  })

  test('the first player of the day to answer is told so, and a lab that cannot count says nothing', async ({ page }) => {
    await mockCombine(page)
    await mockDailyCount(page, QUIET_DAY, 0)
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy', 'Legacy', 'Trust']) })
    await page.goto('/games/idea-lab')
    await expect(daily(page)).toContainText('One riddle a day')
    await expect(daily(page)).not.toContainText('answered it today')
    await combine(page, 'Self', 'Knowledge')
    await expect(daily(page)).toContainText('You are the first to answer it today.')

    await page.unroute('**/api/idea-lab/daily')
    await page.route('**/api/idea-lab/daily', route => route.fulfill({ status: 500, json: { error: 'unavailable' } }))
    await page.evaluate(() => localStorage.removeItem('ideaLab_dailyTold'))
    await page.reload()
    await expect(daily(page)).toContainText('Answered.')
    await expect(daily(page)).not.toContainText('today.')
  })

  test('a gift link offers its idea to a new player, who keeps it and finds it there after a reload', async ({ page }) => {
    await mockCombine(page)
    const asked = await mockGift(page, { wistfulness: { name: 'Wistfulness', emoji: '🍂', description: 'A soft ache for what was.' } })
    await page.goto('/games/idea-lab?gift=wistfulness')

    await expect(giftCard(page)).toContainText('Someone sent you this idea.')
    await expect(giftCard(page)).toContainText('Wistfulness')
    await expect(giftCard(page)).toContainText('A soft ache for what was.')
    expect(asked).toEqual(['wistfulness'])
    await settled(page)
    expect(await axeViolations(page)).toEqual([])
    await expectOneGo(page)

    await giftCard(page).getByRole('button', { name: 'Keep it' }).click()
    await expect(giftCard(page)).toHaveCount(0)
    await expect(announcement(page)).toHaveText('Wistfulness is now in your concepts.')
    await expect(concept(page, 'Wistfulness')).toBeFocused()
    expect(new URL(page.url()).search).toBe('')

    // A gift is an ingredient like any other, and the cabinet remembers how it came
    await combine(page, 'Wistfulness', 'Time')
    await expect(announcement(page)).toContainText('New discovery')
    await page.reload()
    await expect(giftCard(page)).toHaveCount(0)
    const drawer = page.getByRole('region', { name: 'Your cabinet' }).getByRole('button', { name: 'Reread Wistfulness' })
    await drawer.click()
    await expect(page.locator(`#${await drawer.getAttribute('aria-controls')}`)).toContainText('A gift from another player.')
  })

  test('a gift can be left, one already owned is not added twice, and a link that names nothing says so', async ({ page }) => {
    await mockCombine(page)
    await mockGift(page, { jealousy: { name: 'Jealousy', emoji: '💚', description: 'When love fears loss, it curdles into possession.' } })
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy']) })

    await page.goto('/games/idea-lab?gift=jealousy')
    await expect(giftCard(page)).toContainText('It is already in your concepts.')
    await expect(giftCard(page).getByRole('button', { name: 'Keep it' })).toHaveCount(0)
    await giftCard(page).getByRole('button', { name: 'Close' }).click()
    await expect(giftCard(page)).toHaveCount(0)
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 1)

    await page.goto('/games/idea-lab?gift=no-such-idea')
    await expect(giftCard(page)).toContainText('This link does not name an idea that can be given.')
    await giftCard(page).getByRole('button', { name: 'Close' }).click()
    expect(new URL(page.url()).search).toBe('')
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 1)

    await page.evaluate(() => localStorage.clear())
    await mockGift(page, { wistfulness: { name: 'Wistfulness', emoji: '🍂', description: 'A soft ache for what was.' } })
    await page.goto('/games/idea-lab?gift=wistfulness')
    await giftCard(page).getByRole('button', { name: 'Not now' }).click()
    await expect(giftCard(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Begin Exploring' }).click()
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS)
  })

  test('the real gift route gives a hand-written idea, and never a gold', async ({ page }) => {
    await page.goto('/games/idea-lab?gift=self-compassion')
    await expect(giftCard(page)).toContainText('Self-Compassion')
    await expect(giftCard(page)).toContainText('The hardest person to love gently is yourself.')

    await page.goto('/games/idea-lab?gift=healing')
    await expect(giftCard(page)).toContainText('This link does not name an idea that can be given.')
  })

  test('any idea in the cabinet but a gold can be given: its link is copied and names only the idea', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await mockCombine(page)
    await seed(page, {
      ideaLab_discoveries: [
        { id: 'quiet-intensity', name: 'Quiet Intensity', emoji: '🔥', description: 'Dread, kept warm.' },
        ...asDiscoveries(['Healing']),
      ],
    })
    await page.goto('/games/idea-lab')
    const cabinet = page.getByRole('region', { name: 'Your cabinet' })

    await cabinet.getByRole('button', { name: 'Reread Healing' }).click()
    await expect(cabinet.getByRole('button', { name: 'Gift this idea' })).toHaveCount(0)

    await cabinet.getByRole('button', { name: 'Reread Quiet Intensity' }).click()
    await cabinet.getByRole('button', { name: 'Gift this idea' }).click()
    await expect(cabinet.getByText('Link copied. Whoever opens it can keep Quiet Intensity.')).toBeVisible()
    const copied = new URL(await page.evaluate(() => navigator.clipboard.readText()))
    expect(copied.pathname).toBe('/games/idea-lab')
    expect(copied.search).toBe('?gift=quiet-intensity')
    await settled(page)
    expect(await axeViolations(page)).toEqual([])
  })

  test('where a link cannot be copied, it is shown to be copied by hand', async ({ page }) => {
    await mockCombine(page)
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) }, configurable: true })
    })
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy']) })
    await page.goto('/games/idea-lab')
    const cabinet = page.getByRole('region', { name: 'Your cabinet' })
    await cabinet.getByRole('button', { name: 'Reread Jealousy' }).click()
    await cabinet.getByRole('button', { name: 'Gift this idea' }).click()
    await expect(cabinet.getByRole('textbox', { name: 'Gift link for Jealousy' })).toHaveValue(/\/games\/idea-lab\?gift=jealousy$/)
  })

  test('the shared lab’s map arrives with the families, waits to be opened, and draws the player among everyone', async ({ page }) => {
    await mockCombine(page)
    await mockTraits(page, {})
    const asked: string[] = []
    await page.route('**/api/idea-lab/world', async (route: Route) => {
      asked.push(route.request().method())
      return route.fulfill({
        json: {
          cells: [{ family: 'feeling', weight: 'heavy', ideas: 4 }, { family: 'bond', weight: 'light', ideas: 2 }],
          latest: [{ name: 'Hollow Calm', emoji: '🫥' }, { name: 'Dread', emoji: '🌑' }],
        },
      })
    })
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Grief', 'Trust', 'Wisdom', 'Jealousy']) })
    await page.goto('/games/idea-lab')
    await expect(sharedLab(page)).toHaveCount(0)

    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('ideaLab_discoveries') ?? '[]')
      saved.push({ id: 'dread', name: 'Dread', emoji: '🌑', description: 'Fear with a date on it.', family: 'feeling', weight: 'heavy' })
      localStorage.setItem('ideaLab_discoveries', JSON.stringify(saved))
    })
    await page.reload()
    await expect(sharedLab(page)).toBeVisible()
    await expect(sharedLab(page).getByRole('table')).toHaveCount(0)
    expect(asked).toEqual([])

    const toggle = sharedLab(page).getByRole('button', { name: 'The shared lab' })
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    const map = sharedLab(page).getByRole('table', { name: 'Ideas players have made up, by family and by how they sit' })
    await expect(map.getByRole('row', { name: /^Feelings/ }).getByRole('cell').nth(2)).toHaveText('Made by you and by others')
    await expect(map.getByRole('row', { name: /^Bonds/ }).getByRole('cell').nth(0)).toHaveText('Made by others, not yet by you')
    await expect(map.getByRole('row', { name: /^Insights/ }).getByRole('cell').nth(1)).toHaveText('Nobody has made one yet')
    // One filled mark for the player's Dread, three open ones for everyone else's
    const heavyFeelings = map.getByRole('row', { name: /^Feelings/ }).locator('td').nth(2).locator('span[aria-hidden="true"] > span')
    await expect(heavyFeelings).toHaveCount(4)
    await expect(sharedLab(page).getByRole('list', { name: 'Lately made' }).getByRole('listitem')).toHaveText(['🫥 Hollow Calm', '🌑 Dread'])
    await expect(sharedLab(page)).not.toContainText(/\d/)
    await settled(page)
    expect(await axeViolations(page)).toEqual([])
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
    await settled(page)
    expect(await axeViolations(page)).toEqual([])

    // Closing and opening again does not ask the lab twice
    await toggle.click()
    await toggle.click()
    expect(asked).toEqual(['GET'])
  })

  test('when the shared lab cannot answer, the map still draws what this player has made', async ({ page }) => {
    await mockCombine(page)
    await mockTraits(page, {})
    await page.route('**/api/idea-lab/world', route => route.fulfill({ status: 500, json: { error: 'unavailable' } }))
    await seed(page, {
      ideaLab_discoveries: [
        ...asDiscoveries(['Grief', 'Trust', 'Wisdom', 'Jealousy']),
        { id: 'dread', name: 'Dread', emoji: '🌑', description: 'Fear with a date on it.', family: 'feeling', weight: 'heavy' },
      ],
    })
    await page.goto('/games/idea-lab')
    await sharedLab(page).getByRole('button', { name: 'The shared lab' }).click()
    const map = sharedLab(page).getByRole('table')
    await expect(map.getByRole('row', { name: /^Feelings/ }).getByRole('cell').nth(2)).toHaveText('Made by you alone so far')
    await expect(sharedLab(page).getByText('Lately made')).toHaveCount(0)
  })
})

test.describe('ideas made on a page that was left open through an update', () => {
  const held = {
    ideaLab_discoveries: [
      { id: 'dread', name: 'Dread', emoji: '🌑', description: 'Fear with a date on it.' },
      { id: 'hollow-calm', name: 'Hollow Calm', emoji: '🫥', description: 'Quiet with nothing in it.' },
      { id: 'quiet-intensity', name: 'Quiet Intensity', emoji: '🔥', description: 'Dread, kept warm.' },
      { id: 'tide', name: 'Tide', emoji: '🌊', description: 'What comes back.', found: 3 },
      ...asDiscoveries(['Jealousy']),
    ],
    ideaLab_combinations: {
      'death+fear': 'dread', 'dread+time': 'hollow-calm', 'dread+tool:age': 'quiet-intensity', 'nature+time': 'tide', 'fear+love': 'jealousy',
    },
  }
  const NOTE = 'The lab has caught up with your shelf. Ideas you reached before anyone else are now marked as first finds.'

  async function mockClaims(page: Page, reply: unknown) {
    const asked: unknown[] = []
    await page.route('**/api/idea-lab/claims', async (route: Route) => {
      asked.push(route.request().postDataJSON())
      return route.fulfill({ json: reply })
    })
    return asked
  }

  test('the lab is asked once about what the player holds, and first finds are marked and said', async ({ page }) => {
    await mockCombine(page)
    const asked = await mockClaims(page, { places: { Dread: 1, 'Hollow Calm': 5 } })
    await seed(page, held)
    await page.goto('/games/idea-lab')
    const cabinet = page.getByRole('region', { name: 'Your cabinet' })

    await expect(cabinet).toContainText(NOTE)
    await expect(announcement(page)).toHaveText(NOTE)
    // Only what was made up at this bench and never placed is claimed: not the hand-written idea, not the one with a place
    expect(asked).toEqual([{
      claims: [
        { concept1: 'Death', concept2: 'Fear', name: 'Dread' },
        { concept1: 'Dread', concept2: 'Time', name: 'Hollow Calm' },
        { tool: 'age', concept: 'Dread', name: 'Quiet Intensity' },
      ],
    }])

    const dread = cabinet.getByRole('button', { name: 'Reread Dread' })
    await dread.click()
    await expect(page.locator(`#${await dread.getAttribute('aria-controls')}`)).toContainText('Nobody had reached this idea before you.')
    const hollow = cabinet.getByRole('button', { name: 'Reread Hollow Calm' })
    await hollow.click()
    await expect(page.locator(`#${await hollow.getAttribute('aria-controls')}`)).toContainText('Only 4 other players had reached this before you.')
    await settled(page)
    expect(await axeViolations(page)).toEqual([])

    const saved = await page.evaluate(() => ({
      places: Object.fromEntries(JSON.parse(localStorage.getItem('ideaLab_discoveries') ?? '[]').map((c: { name: string; found?: number }) => [c.name, c.found ?? null])),
      asked: JSON.parse(localStorage.getItem('ideaLab_asked') ?? '[]'),
    }))
    expect(saved.places).toEqual({ Dread: 1, 'Hollow Calm': 5, 'Quiet Intensity': null, Tide: 3, Jealousy: null })
    expect(saved.asked).toEqual(['dread', 'hollow-calm', 'quiet-intensity'])

    // Said once: the marks stay, the note does not come back, and the lab is not asked again
    await page.reload()
    await expect(cabinet.getByRole('button', { name: 'Reread Dread' })).toBeVisible()
    await expect(cabinet).not.toContainText(NOTE)
    expect(asked).toHaveLength(1)
  })

  test('when the lab cannot say, nothing is marked and it is asked again the next time', async ({ page }) => {
    await mockCombine(page)
    const asked = await mockClaims(page, { places: null })
    await seed(page, held)
    await page.goto('/games/idea-lab')
    const cabinet = page.getByRole('region', { name: 'Your cabinet' })
    await expect(cabinet.getByRole('button', { name: 'Reread Dread' })).toBeVisible()
    await expect.poll(() => asked.length).toBe(1)
    await expect(cabinet).not.toContainText(NOTE)
    expect(await page.evaluate(() => localStorage.getItem('ideaLab_asked'))).toBeNull()

    await page.reload()
    await expect.poll(() => asked.length).toBe(2)
  })

  test('a shelf with early finds but no firsts is marked quietly, with no note', async ({ page }) => {
    await mockCombine(page)
    await mockClaims(page, { places: { Dread: 4 } })
    await seed(page, held)
    await page.goto('/games/idea-lab')
    const cabinet = page.getByRole('region', { name: 'Your cabinet' })
    const dread = cabinet.getByRole('button', { name: 'Reread Dread' })
    await dread.click()
    await expect(page.locator(`#${await dread.getAttribute('aria-controls')}`)).toContainText('Only 3 other players had reached this before you.')
    await expect(cabinet).not.toContainText(NOTE)
  })

  test('a new player, and a player who starts again, have nothing to catch up on', async ({ page }) => {
    await mockCombine(page)
    const asked = await mockClaims(page, { places: {} })
    await page.goto('/games/idea-lab')
    await page.getByRole('button', { name: 'Begin Exploring' }).click()
    await combine(page, 'Love', 'Fear')
    await page.reload()
    await expect(owned(page)).toHaveCount(BASE_CONCEPTS + 1)
    expect(asked).toEqual([])
  })
})

test.describe('the third Work', () => {
  const HEAVY = ['Grief', 'Perfectionism', 'Anxiety', 'Passion', 'Devotion', 'Jealousy', 'Insecurity']
  const MORE = ['Trust', 'Wisdom', 'Legacy', 'Patience', 'Empathy']

  test('begins after the second, asks for a tool on one idea, and ends with a letter of its own', async ({ page }) => {
    await mockCombine(page)
    const used = await mockTools(page)
    await seed(page, {
      ideaLab_discoveries: [
        ...asDiscoveries([...FIRST_WORK, ...SECOND_WORK, ...HEAVY, ...MORE]),
        { id: 'equanimity', name: 'Equanimity', emoji: '⚖️', description: 'An answer from before the third Work was written.' },
      ],
      // A player who turned Anxiety over before the third Work existed still reaches its gold
      ideaLab_combinations: { 'anxiety+tool:invert': 'equanimity' },
      ideaLab_progress: { work: 1, triesSinceClue: 0, hints: [0, 0, 0, 0, 0, 0, 0] },
      ideaLab_tools: ['distill', 'age', 'invert'],
    })
    await page.goto('/games/idea-lab')
    await expect(shelf(page)).toContainText('The Second Work is complete')

    await shelf(page).getByRole('button', { name: 'Begin the Third Work' }).click()
    await expect(announcement(page)).toHaveText('The Third Work begins. Seven new riddles are on the shelf, and each one needs a tool.')
    await expect(shelf(page).getByRole('heading', { level: 2 })).toHaveText('The Third Work: seven golds no mix can make')
    await expect(shelf(page)).toContainText('The broken heart, after the clock has gone round and round.')

    await tool(page, 'Age').click()
    await concept(page, 'Grief').click()
    await expect(announcement(page)).toContainText('Gold: Remembrance. It answers: The broken heart, after the clock has gone round and round.')

    const recipes: [string, string][] = [
      ['Distill', 'Perfectionism'], ['Invert', 'Anxiety'], ['Age', 'Passion'], ['Distill', 'Devotion'], ['Invert', 'Jealousy'],
    ]
    for (const [toolName, idea] of recipes) {
      await tool(page, toolName).click()
      await concept(page, idea).click()
      await expect(announcement(page)).toContainText('Gold: ')
    }
    await expect(concept(page, 'Presence')).toBeVisible()

    await concept(page, 'Insecurity').click()
    await tool(page, 'Invert').click()
    await expect(announcement(page)).toContainText('Gold: Ease.')
    await expect(announcement(page)).toContainText('The Third Work is complete. A letter has been written for you.')
    // The golds of the third Work are written by hand: no tool was sent anywhere to be worked out
    expect(used).toEqual([])

    const letter = page.getByRole('region', { name: 'The Third Work', exact: true })
    await expect(letter).toContainText('This time you brought tools')
    await expect(letter).toContainText('you found Remembrance, which is grief that has learned to sit beside you.')
    await expect(letter).toContainText('Each of these you made yourself, with a tool and one idea.')
    await expect(letter.getByRole('button', { name: /^Begin/ })).toHaveCount(0)
    await letter.getByRole('button', { name: 'Keep wandering' }).click()
    await expect(shelf(page)).toContainText('The Third Work is complete')
    await expect(shelf(page).getByRole('button', { name: 'Read the letter from the Third Work' })).toBeVisible()
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })

  test('the bench keeps the current riddle in view, and a new clue shows there', async ({ page }) => {
    await mockCombine(page)
    await seed(page, {
      ideaLab_discoveries: asDiscoveries(['Jealousy', 'Grief', 'Devotion', 'Vulnerability', 'Trust', 'Empathy', 'Mortality',
        'Anxiety', 'Vertigo', 'Denial', 'Legacy', 'Wisdom', 'Patience', 'Entropy', 'History', 'Renewal', 'Spring']),
      ideaLab_progress: { work: 0, triesSinceClue: 4, hints: [0, 0, 0, 0, 0, 0, 0] },
    })
    await page.goto('/games/idea-lab')
    const bench = page.getByTestId('phone-bench')
    await expect(bench).toContainText('What a broken heart grows when it keeps a window facing the sunrise.')

    const spring = concept(page, 'Spring')
    const top = await spring.evaluate(el => el.getBoundingClientRect().top + window.scrollY)
    await page.evaluate(y => window.scrollTo({ top: y - 600, behavior: 'instant' }), top)
    await concept(page, 'Renewal').tap()
    await spring.tap()
    await expect(announcement(page)).toContainText('A riddle has grown plainer')
    await expect(bench).toBeInViewport()
    await expect(bench).toContainText('Plainer: Let love meet its ending, then let the dawn sit beside it.')
  })

  test('a gold found on a phone leaves the bench in place, and a tap on the note shows it on the shelf', async ({ page }) => {
    await mockCombine(page)
    await startLab(page)
    await concept(page, 'Hope').tap()
    await concept(page, 'Fear').tap()
    await expect(announcement(page)).toContainText('Gold: Courage.')
    const bench = page.getByTestId('phone-bench')
    const turning = shelf(page).getByRole('listitem').filter({ hasText: 'Just found. Riddle:' })
    // Nothing moves on its own: the bench and the concepts stay where the player was
    await expect(bench).toBeInViewport()
    await expect(turning).not.toBeInViewport()
    await bench.getByRole('button', { name: 'See it on the shelf' }).tap()
    await expect(turning).toBeInViewport({ ratio: 1 })
    await expect(turning).toBeFocused()
  })

  test('a first find and a tool both fit the phone bench: nothing in the result cell is cut off', async ({ page }) => {
    await mockSharedLab(page, ['jealousy+time'])
    await mockFound(page, { Loyalty: 1 })
    await seed(page, { ideaLab_discoveries: asDiscoveries([...NINE_IDEAS, 'Jealousy']) })
    await page.goto('/games/idea-lab')
    await expect(tool(page, 'Distill')).toBeVisible()

    await concept(page, 'Jealousy').tap()
    await concept(page, 'Time').tap()
    const bench = page.getByTestId('phone-bench')
    await expect(bench).toContainText('First find')
    const cells = bench.locator('[class*="equation"] > div')
    await expect(cells).toHaveCount(3)
    for (const cell of await cells.all()) {
      expect(await cell.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  })

  test('the lab fits without sideways scrolling and concepts are easy to tap', async ({ page }) => {
    await mockCombine(page)
    await startLab(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
    const box = await concept(page, 'Love').boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
  })

  test('the result shows where the player is tapping, and the tapped chip does not move', async ({ page }) => {
    await mockCombine(page)
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy', 'Grief', 'Devotion', 'Vulnerability', 'Trust', 'Empathy',
      'Mortality', 'Anxiety', 'Vertigo', 'Denial', 'Legacy', 'Wisdom', 'Patience', 'Entropy', 'History', 'Renewal', 'Spring']) })
    await page.goto('/games/idea-lab')
    const spring = concept(page, 'Spring')
    const top = await spring.evaluate(el => el.getBoundingClientRect().top + window.scrollY)
    await page.evaluate(y => window.scrollTo({ top: y - 600, behavior: 'instant' }), top)
    const before = await spring.boundingBox()

    await concept(page, 'Renewal').tap()
    await spring.tap()
    await expect(announcement(page)).toContainText('New discovery: Idea 1.')

    const bench = page.getByTestId('phone-bench')
    await expect(bench).toBeInViewport()
    await expect(bench).toContainText('Idea 1')
    await expect(bench).toContainText('Something in between.')
    expect(await spring.boundingBox()).toEqual(before)
    const benchBox = await bench.boundingBox()
    expect((benchBox?.y ?? 0) + (benchBox?.height ?? 0)).toBeLessThanOrEqual(before?.y ?? 0)
  })

  test('the cabinet waits behind a quiet toggle below the concepts, so the play area comes first', async ({ page }) => {
    await mockCombine(page)
    await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy', 'Grief']), ideaLab_combinations: { 'fear+love': 'jealousy' } })
    await page.goto('/games/idea-lab')
    const toggle = page.getByRole('button', { name: 'Your cabinet' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: 'Reread Grief' })).toHaveCount(0)
    const [loveBox, toggleBox] = [await concept(page, 'Love').boundingBox(), await toggle.boundingBox()]
    expect(toggleBox!.y).toBeGreaterThan(loveBox!.y)

    await toggle.tap()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await page.getByRole('button', { name: 'Reread Jealousy' }).tap()
    await expect(page.getByText('Jealousy, found earlier.')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

for (const { name, width, height } of REAL_SCREENS.filter((screen) => screen.width < 1024)) {
  test.describe(`on a real ${name}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })

    test('the way in is on the first screen, and the bench stays whole while any concept is tapped', async ({ page }) => {
      await mockCombine(page)
      await page.goto('/games/idea-lab')
      await expect(page.getByRole('button', { name: 'Begin Exploring' })).toBeInViewport({ ratio: 0.99 })

      await seed(page, { ideaLab_discoveries: asDiscoveries(['Jealousy', 'Grief', 'Devotion', 'Vulnerability', 'Trust', 'Empathy',
        'Mortality', 'Anxiety', 'Vertigo', 'Denial', 'Legacy', 'Wisdom', 'Patience', 'Entropy', 'History', 'Renewal', 'Spring']) })
      await page.reload()
      const bench = page.getByTestId('phone-bench')
      await expect(concept(page, 'Spring')).toBeVisible()
      for (const chip of (await owned(page).all()).slice(0, 33)) {
        await chip.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
        const idea = (await chip.locator('span:not([aria-hidden])').first().textContent())!
        await chip.tap()
        await expect(bench).toContainText(idea)
        const [benchBox, chipBox] = [(await bench.boundingBox())!, (await chip.boundingBox())!]
        expect(benchBox.y, idea).toBeGreaterThanOrEqual(-1)
        expect(benchBox.y + benchBox.height, idea).toBeLessThanOrEqual(height + 1)
        const apart = benchBox.y + benchBox.height <= chipBox.y + 1 || benchBox.x + benchBox.width <= chipBox.x + 1
        expect(apart, `${idea} is clear of the bench`).toBe(true)
        // Tapped again, it is put back
        await chip.tap()
      }
    })
  })
}
