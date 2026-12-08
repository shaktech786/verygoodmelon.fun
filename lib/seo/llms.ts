import { SHOWCASE_GROUPS } from '@/lib/games/config'
import { SITE_NAME, absoluteUrl } from './site'

const PAGES = [
  { path: '/about', title: 'About', line: 'Why the site exists and who makes it' },
  { path: '/thoughts', title: 'Thoughts', line: 'Short reflections on thinking, feeling, and being' },
  { path: '/support', title: 'Need to talk?', line: 'Free, confidential support lines, open at any hour' },
  { path: '/privacy', title: 'Privacy Policy', line: 'Anonymous counts, no ads, no tracking, nothing sold' },
  { path: '/terms', title: 'Terms of Use', line: 'Short, human-readable terms' },
]

const link = (title: string, path: string, line: string) => `- [${title}](${absoluteUrl(path)}): ${line}`

/** The site described for language models, in the llms.txt layout: a title, a summary, then linked sections. Games come from the config so the list cannot go stale. */
export function llmsText(): string {
  const shelves = SHOWCASE_GROUPS.map((group) =>
    [`## ${group.title}`, '', group.description + '.', '', ...group.games.map((game) => link(game.title, `/games/${game.slug}`, game.hook))].join('\n'),
  )
  return [
    `# ${SITE_NAME}`,
    '',
    '> Small, quiet games for a busy mind. Free to play in a browser, with no ads, no accounts and nothing against the clock.',
    '',
    'Every game is made with a single hope: that you leave a little less anxious than when you arrived. Some help you slow down, and some let you sit with a big question in a calm, low-pressure way. They are not therapy, medical advice or crisis support.',
    '',
    ...shelves.flatMap((shelf) => [shelf, '']),
    '## The site',
    '',
    ...PAGES.map((page) => link(page.title, page.path, page.line)),
    '',
  ].join('\n')
}
