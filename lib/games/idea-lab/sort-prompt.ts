import { FAMILIES, FAMILY_MEANINGS, WEIGHTS } from './traits'

/**
 * What is asked when ideas need sorting into a family and a weight. Weight is asked for honestly, the
 * same way a mix is: a hard idea is heavy and a gentle one light, and bittersweet is kept for an idea
 * that truly holds both, so it does not become the safe answer for everything.
 */
export function buildSortPrompt(names: readonly string[]): string {
  return `Sort these ideas from a calm, reflective game about feelings and big ideas.

For each idea give:
- "family": ${FAMILIES.map(family => `${family} (${FAMILY_MEANINGS[family]})`).join(', ')}. Choose the one that fits best.
- "weight": ${WEIGHTS.join(', ')}. How the idea honestly sits with a person. Do not soften a hard idea or darken a gentle one. Use bittersweet only for an idea that truly holds both at once, never as a safe middle.

Ideas: ${names.join(', ')}

Respond with only this JSON, one entry for every idea, each name exactly as given:
{"Dread": {"family": "feeling", "weight": "heavy"}, "Companionship": {"family": "bond", "weight": "light"}}`
}
