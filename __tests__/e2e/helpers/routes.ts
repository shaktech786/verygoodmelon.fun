import { ALL_GAMES } from '@/lib/games/config'

/** The content pages, then every game. Driven from the game config, so a new game is covered without editing a spec. */
export const CONTENT_ROUTES = ['/', '/games', '/about', '/support', '/privacy', '/terms', '/thoughts', '/offline'] as const
export const GAME_ROUTES = ALL_GAMES.map((game) => `/games/${game.slug}`)
export const ALL_ROUTES: string[] = [...CONTENT_ROUTES, ...GAME_ROUTES]
/** Heights are what a page gets while the browser's own bars are on screen, not the whole device. */
export const REAL_SCREENS = [
  { name: 'small phone', width: 360, height: 560 },
  { name: 'iPhone', width: 390, height: 664 },
  { name: 'phone on its side', width: 844, height: 340 },
  { name: 'iPad', width: 768, height: 954 },
  { name: 'iPad on its side', width: 1180, height: 750 },
] as const
export const SETTINGS_KEY = 'verygoodmelon:accessibility:settings'

export const LOOKS = {
  light: { theme: 'light' },
  dark: { theme: 'dark' },
  'light-quiet': { theme: 'light', sense: 'quiet' },
  high: { theme: 'light', contrast: 'high' },
} as const
