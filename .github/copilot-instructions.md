# GitHub Copilot Instructions for VeryGoodMelon.Fun

> Context for GitHub Copilot when working on this project

## Project Context

**VeryGoodMelon.Fun** creates unique, accessible, AI-powered games that reduce anxiety. Inspired by neal.fun but not copying it.

**Core Goal:** Users feel LESS ANXIOUS after visiting than before.

---

## Critical Rules (Never Break)

### 1. Emotional Impact
- ✅ Reduce anxiety, don't increase it
- ✅ Users should smile, relax, or feel "worth it"
- ❌ No stress, no competition, no time pressure

### 2. Invisible AI
- ❌ NEVER show "AI", "Powered by...", "Generating..." in UI
- ✅ Create "How did it know?" moments
- ✅ Make it feel like magic, not technology

### 3. Accessibility (Non-Negotiable)
- ✅ Keyboard navigation works perfectly
- ✅ Screen reader compatible
- ✅ ARIA labels on interactive elements
- ✅ Focus indicators visible
- ✅ Sensory controls (reduce motion, mute, contrast)
- ❌ No timing requirements that exclude users

### 4. No Clones
- ❌ Don't create direct clones (e.g., "Flappy Bird with watermelons")
- ✅ Must have unique twist or innovation
- ✅ Inspiration OK, copying NOT OK

### 5. Quality Bar
Ask before building:
1. Will users feel less anxious after?
2. Is it unique (not a clone)?
3. Is it fully accessible?
4. Is it polished?
5. Is it lighter than the real world?

If any answer is "no" or "maybe" → Don't build it.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router + Turbopack)
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS v4
- **AI:** Google Gemini via `@google/genai`, model ID only in `lib/ai/gemini.ts` (invisible to users)
- **Testing:** Vitest (`__tests__/`, third parties mocked) and Playwright (`__tests__/e2e/`)

---

## Code Patterns

### AI Integration (Invisible)

```ts
import { GEMINI_MODEL, MINIMAL_THINKING, getGemini } from '@/lib/ai/gemini'

try {
  const gemini = await getGemini('route-name')
  const result = await gemini.models.generateContent({
    model: GEMINI_MODEL,
    contents: prompt,
    config: { maxOutputTokens: 100, ...MINIMAL_THINKING },
  })
  return NextResponse.json({ line: result.text?.trim() || FALLBACK })
} catch (error) {
  console.error('Line generation failed:', error)
  return NextResponse.json({ line: FALLBACK }) // written by hand
}
```

Server only. Add `'route-name'` to `ModelRoute` in `lib/ai/budget.ts`. `getGemini` throws when the key is missing or the budget is spent, so the `catch` must answer with a written fallback. Never say "AI" in the UI. See `docs/AI_INTEGRATION.md`.

### Accessibility Pattern
```typescript
// ✅ GOOD
import { useAccessibility } from '@/lib/hooks/useAccessibility'

function MyGame() {
  const { settings } = useAccessibility()

  return (
    <div role="application" aria-label="Game name">
      <button
        onClick={handleClick}
        aria-label="Clear action"
        className="focus:ring-2 focus:ring-accent"
      >
        Action
      </button>
    </div>
  )
}

// ❌ BAD
<div onClick={handleClick}>
  Click me
</div>
```

### Component Structure
```typescript
// ✅ GOOD: Typed, accessible, responsive
interface GameProps {
  title: string
  onComplete?: () => void
}

export function Game({ title, onComplete }: GameProps) {
  return (
    <div className="container mx-auto px-6 py-12">
      <h1 className="text-4xl font-semibold">{title}</h1>
      {/* Content */}
    </div>
  )
}
```

---

## File Structure

```
verygoodmelon.fun/
├── app/                    # Next.js pages
├── components/
│   ├── accessibility/      # Accessibility controls
│   ├── games/             # Game components
│   └── ui/                # Reusable UI
├── lib/
│   ├── ai/                # Model client and budget
│   └── hooks/             # React hooks
├── types/                 # TypeScript types
├── __tests__/             # Unit and e2e tests
└── docs/                  # Full documentation
```

---

## Common Tasks

### Use Accessibility Settings
```typescript
import { useAccessibility } from '@/lib/hooks/useAccessibility'

function MyComponent() {
  const { settings } = useAccessibility()

  const shouldAnimate = !settings.reduceMotion
  const volume = settings.muted ? 0 : settings.volume / 100

  return <div>{/* Use settings */}</div>
}
```

### Style with Tailwind
```typescript
<div className="
  px-4 py-2
  bg-white
  rounded
  transition-transform
  hover:scale-105
  focus:ring-2 focus:ring-accent
  sm:px-6 md:px-8
">
  Content
</div>
```

---

## Naming Conventions

- **Components:** PascalCase (`MyComponent.tsx`)
- **Hooks:** camelCase, start with `use` (`useAccessibility.ts`)
- **Utilities:** camelCase (`cn.ts`)
- **Types:** PascalCase (`AccessibilitySettings`)
- **CSS Classes:** kebab-case (`animate-fade`)

---

## Imports

```typescript
// ✅ GOOD: Use path aliases
import { getGemini } from '@/lib/ai/gemini'
import { useAccessibility } from '@/lib/hooks/useAccessibility'
import { cn } from '@/lib/utils/cn'

// ❌ BAD: Relative paths
import { getGemini } from '../../../lib/ai/gemini'
```

---

## Testing

```bash
npm test                # Vitest; the model and database are mocked
npm run test:e2e        # Playwright, against a production build
```

---

## What NOT to Do

- ❌ Show "AI" anywhere in UI
- ❌ Call a model without a written fallback
- ❌ Skip accessibility features
- ❌ Ignore keyboard navigation
- ❌ Create clones of existing games
- ❌ Add timing requirements
- ❌ Use dark patterns
- ❌ Inline styles (use Tailwind)
- ❌ `any` type (use proper types)
- ❌ Class components (use function components)

---

## Resources

- **Full Docs:** `/docs` directory
- **AI Context:** `/docs/AI_CONTEXT.md`
- **Design Philosophy:** `/docs/DESIGN_PHILOSOPHY.md`
- **Game Ideas:** `/docs/GAME_IDEAS.md`

---

**Remember:** Quality over quantity. Users should feel LESS ANXIOUS after visiting.
