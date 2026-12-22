/**
 * Google Gemini AI Integration
 *
 * IMPORTANT: AI must be completely invisible to users.
 * Never expose "AI" or "Powered by..." labels in the UI.
 */

import { GoogleGenAI, ThinkingLevel } from '@google/genai'
import { ModelBudgetSpent, reserve, type ModelRoute } from './budget'

/**
 * Single source of truth for the Gemini model. Google retires model IDs on a
 * schedule (https://ai.google.dev/gemini-api/docs/deprecations); when that
 * happens, change it here and deploy.
 *
 * Deliberately not overridable by env var: a forgotten GOOGLE_GEMINI_MODEL
 * pinned to a retired model once took every AI feature down and would have
 * silently shadowed the fix.
 */
export const GEMINI_MODEL = 'gemini-3.6-flash'

/**
 * Gemini 3 models think before answering, and thinking tokens are billed
 * against maxOutputTokens. Our limits are tiny (100-300 tokens), so without
 * this the visible reply gets truncated or comes back empty.
 */
export const MINIMAL_THINKING = {
  thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
} as const

/**
 * How long one Gemini request may take. The SDK aborts the underlying fetch
 * when it runs out, so a stalled model rejects into the caller's written
 * fallback instead of holding the visitor (and the function) open.
 */
export const GEMINI_TIMEOUT_MS = 9_000

/**
 * The only way to a model client. It throws when the key is missing or the
 * budget is spent, so the route's own catch block serves its deterministic
 * fallback. `calls` is how many requests the caller will make with it. Every
 * request made through it is cancelled after GEMINI_TIMEOUT_MS.
 */
export async function getGemini(route: ModelRoute, calls = 1): Promise<GoogleGenAI> {
  const apiKey = process.env.GOOGLE_GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GOOGLE_GEMINI_API_KEY environment variable is not configured')
  }
  if (!(await reserve(route, calls))) throw new ModelBudgetSpent(route)
  return new GoogleGenAI({ apiKey, httpOptions: { timeout: GEMINI_TIMEOUT_MS } })
}
