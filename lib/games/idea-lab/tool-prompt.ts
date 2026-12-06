import { WORKS } from './golds'
import type { ToolId } from './tools'

/** The golds are answers to riddles, each made by its own recipe; a tool must never hand one out by a side door. */
export const GOLD_NAMES: readonly string[] = WORKS.flat().map(gold => gold.name)

const ASKS: Record<ToolId, (idea: string) => string> = {
  distill: idea => `"${idea}" is being distilled: boiled down until only the one plainer thing at its heart is left.

Name that thing. It must be simpler and more basic than "${idea}", something "${idea}" could not exist without. It may be gentler than the idea or harder: go where it honestly is. Never a synonym, never a bigger idea that contains it.`,

  // Asked only that time "does not always improve things", twenty ideas out of twenty soured, five of them into Isolation:
  // the honest answer is that time ripens about as often as it wears down, and each idea has an ending of its own.
  age: idea => `"${idea}" is being aged: given many years.

Name what it honestly turns into after a long time has passed. Time is not kind or cruel. It ripens some ideas (a crush into companionship), settles some (heartbreak into tenderness), hardens some (a grudge into bitterness) and wears some out. Choose the ending that fits this particular idea, and let a light idea ripen at least as often as it sours.

The answer must belong to this idea alone: never a general ending such as Isolation, Regret, Exhaustion, Absence, Emptiness or Stagnation, which could follow from almost anything. Never a synonym.`,

  invert: idea => `"${idea}" is being turned over, to show what stands opposite it.

Name its true opposite: what is there when "${idea}" is absent or reversed. A light idea has a dark opposite and a dark idea a light one; give the honest one, whichever way it falls. Prefer the specific opposite of this idea to a general word like "good" or "bad".`,
}

const EXAMPLES: Record<ToolId, readonly string[]> = {
  distill: [
    'Jealousy = Fear: "Under the watching and the counting, a fear of being left."',
    'Nostalgia = Longing: "Take away the old photographs and the wanting is still there."',
    'Ritual = Repetition: "Before it meant anything, it was only the same thing done again."',
  ],
  age: [
    'Infatuation = Familiarity: "The dazzle wears off and what is left is someone you know by heart."',
    'Grudge = Bitterness: "Carried long enough, it stops being about them and starts being you."',
    'Heartbreak = Tenderness: "It stops being a wound and becomes the reason you are careful with people."',
    'Curiosity = Expertise: "Ask the same kind of question for years and one day people start asking you."',
  ],
  invert: [
    'Trust = Suspicion: "The same attention, with the warmth taken out."',
    'Loneliness = Company: "The room is no bigger. You are simply not a stranger in it."',
    'Order = Chaos: "Everything the plan left out, arriving at once."',
  ],
}

/**
 * What is asked when a tool is used on one idea. The rules are the mixing ones, turned to a single
 * idea: a real word, an honest landing whether light or hard, calm wording, one line that shows the link.
 * `avoid` holds names already turned down for this request, so a second try goes somewhere else.
 */
export function buildToolPrompt(tool: ToolId, idea: string, avoid: readonly string[] = []): string {
  const name = idea.trim()
  const taken = [...GOLD_NAMES, ...avoid]
  return `In a calm, reflective game about feelings and big ideas, ${ASKS[tool](name)}

Rules:
1. The name must be a real, recognisable English word or a well-known short phrase (1-3 words) that a thoughtful reader would know. Never invent or blend words. Prefer the specific word to the general one.
2. It must be different from "${name}" and not a near-synonym of it.
3. Never add a silver lining the idea did not earn, and never force gloom onto a light idea.
4. The description is one plain sentence of at most 16 words that shows how "${name}" leads there, in the voice of a kind friend who sees clearly. Describe the idea itself: no advice, no moral, no verdict on the person. Not a dictionary definition, and never a list.
5. Keep the wording calm and gentle even when the idea is hard. Never name or describe self-harm, suicide, abuse or violence.
6. One emoji that pictures this particular idea.
7. The answer must not be any of these names: ${taken.join(', ')}.

Examples of the range:
${EXAMPLES[tool].join('\n')}

Respond with only this JSON:
{"name": "Name", "emoji": "🔮", "description": "One sentence."}`
}
