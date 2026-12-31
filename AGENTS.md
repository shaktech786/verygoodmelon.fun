# verygoodmelon.fun

A collection of calm, accessible web games meant to lower anxiety.
Next.js App Router, TypeScript (strict), Tailwind CSS v4, Supabase, Gemini. npm, Node 22 (CI).

## Commands

- `npm run dev`: local dev server.
- `npm run verify:push`: typecheck then lint. The pre-push hook runs it.
- `npm run verify`: verify:push, design rules, unit tests, build, class check. Run before calling work done.
- `npm run typecheck`, `npm run lint`, `npm run build`.
- `npx vitest run`: unit tests once. `npm test` is Vitest in watch mode.
- `npm run check:design`: design token rules.
- `npm run check:classes`: every utility class has a rule in the build. Needs `npm run build` first.
- `npm run qa`: typecheck, lint, design rules, build, class check, then Playwright. Not part of `verify`.

CI (`.github/workflows/qa.yml`) runs the `verify` checks plus accessibility and Playwright tests.

## Layout

- `app/`: routes, games under `app/games/`.
- `components/`: UI. `components/seedpress/` holds the design system parts.
- `lib/`: game list (`lib/games/config.ts`, the source of truth), AI (`lib/ai/`), design tokens
  (`lib/design/tokens.ts`), Supabase (`lib/supabase/`).
- `__tests__/`: Vitest tests, with Playwright specs under `__tests__/e2e` and `__tests__/visual`.
- `supabase/migrations/`: database changes.
- `docs/`: fuller context. The design spec is `docs/design-system/PLAN.md`.

## Hazards

- No raw hex in TS or TSX. Use the token roles. `check:design` fails on any match.
- The `flesh` colour is only for the one main action of a view. Never for a state, text or error.
- Tailwind's default names are reset, so a stock class such as `rounded-lg` does nothing. `check:classes` catches it.
- Never hardcode a Gemini model ID in a route. It lives in `lib/ai/gemini.ts`.
- Every AI call names its route in `lib/ai/budget.ts` and has a written fallback.
- Never show "AI" wording in the UI.
- Analytics must stay consistent with the `/privacy` page and honor DNT and GPC.
- Every game must work by keyboard and screen reader and respect reduced motion.
- Push to `main` deploys to production.
- `.github/workflows/db-keepalive.yml` keeps the database awake. Do not remove it while Supabase is in use.
- This repository is public.
