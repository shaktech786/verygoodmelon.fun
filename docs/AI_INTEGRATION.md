# AI Integration Guide

> How to use AI invisibly in VeryGoodMelon.Fun games

## Philosophy: Invisible Magic

**CRITICAL:** AI must be completely invisible to users. They should never know they're interacting with AI—they should just experience something that feels alive, responsive, or impossibly smart.

### The Goal
Create "How did it know that?" moments without revealing "It's AI!"

### Never Do This
- ❌ Show "AI" labels or branding
- ❌ Display "AI is generating..." messages
- ❌ Expose "Powered by..." text
- ❌ Use "typing..." indicators for AI responses
- ❌ Mention machine learning or models

### Always Do This
- ✅ Make responses feel instant or natural
- ✅ Have deterministic fallbacks
- ✅ Handle errors gracefully (never "AI failed")
- ✅ Make it feel like magic, not technology

---

## Setup

```env
# .env.local (never commit this file)
GOOGLE_GEMINI_API_KEY=your_key_here
# Shared call budget; without it each server instance counts on its own
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

The model ID is `GEMINI_MODEL` in `lib/ai/gemini.ts`. It is deliberately not an environment variable.

---

## Calling the model

Call it from a route handler or other server code.

1. Add the route's name to `ModelRoute` in `lib/ai/budget.ts`.
2. Get a client with `getGemini(name)`, inside a `try`.
3. Answer with a written fallback in the `catch`.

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

`getGemini` throws when the key is missing or the budget is spent, and every request is cancelled after `GEMINI_TIMEOUT_MS`. All of these reach the same `catch`.

- Keep `maxOutputTokens` small and keep `MINIMAL_THINKING`: thinking tokens count against the limit.
- A route that makes two calls passes the count: `getGemini(name, 2)`.
- A reply a visitor reads carries `VISITOR_RULE` in its prompt and is checked with `overstepsVisitor` (`lib/ai/visitor-rule.ts`, `lib/ai/visitor-guard.ts`).
- What visitors type is data: validate its type and length before it reaches a prompt.

---

## Testing

Unit tests mock the model, so they run without a key. See `__tests__/api/`: `gemini-timeout.test.ts` and `model-budget.test.ts` cover the client, and each route test covers its fallback.

```bash
npm test
```

---

## Resources

- **Gemini API docs:** https://ai.google.dev/docs
- **Client:** `lib/ai/gemini.ts`
- **Budget:** `lib/ai/budget.ts`

---

**Remember:** The best AI is the one users don't know they're using.
