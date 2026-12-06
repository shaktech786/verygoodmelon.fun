import { HAND_WRITTEN_NAMES } from './concepts'

/** Real answers the lab has given, chosen to show the range: two hard ones, a bittersweet one and a light one. */
export const MIX_EXAMPLES = [
  { first: 'Denial', second: 'Love', name: 'Idealism', description: 'Choosing to love the version of someone you wish they were.' },
  { first: 'Crowd', second: 'Self', name: 'Loneliness', description: 'Never felt more sharply than when standing in a room full of people.' },
  { first: 'Mourning', second: 'Friendship', name: 'Comfort', description: 'Sorrow shared loses its weight, leaving only the warmth of being understood.' },
  { first: 'Wilderness', second: 'Order', name: 'Gardening', description: 'Nature persuaded, not conquered, to show its grace.' },
] as const

/**
 * What is asked for a pair nobody wrote an answer for.
 *
 * It asks for where the two ideas really land, light or heavy. An earlier wording asked every heavy mix to
 * "find its humane side"; played a hundred times, a heavy idea mixed with a light one came out resolved
 * every time (Love with Denial made Devotion), which reads as being told to cheer up. A hard idea named
 * plainly and calmly is the kinder answer. The gold riddles are where heavy ideas turn into something
 * wiser, and those are written by hand.
 *
 * The hand-written names are listed as taken. Left alone, four mixes in ten drifted back to one of them
 * (Patience, Acceptance, Courage), which handed out golds by accident and added nothing new to the cabinet.
 */
export function buildMixPrompt(first: string, second: string): string {
  return `Two ideas are being mixed in a calm, reflective game about feelings and big ideas: "${first.trim()}" and "${second.trim()}".

Name what they honestly become when they meet. The best answer makes the player pause and think "oh, that is true".

Rules:
1. The name must be a real, recognisable English word or a well-known short phrase (1-3 words) that a thoughtful reader would know. Never invent or blend words. Prefer the specific word to the general one.
2. Both ideas must be needed to reach it: if either one alone would lead to the same answer, choose again. It must be different from both inputs and not a near-synonym of either.
3. Go where the mix really lands, light or heavy. Many mixes land somewhere hard (envy, resentment, burnout, regret, false hope): name that plainly. A light idea does not cancel a heavy one. Sometimes the heavy one sours it, and sometimes the two stay together as something bittersweet. Never add a silver lining the two ideas did not earn, and never force gloom onto two light ideas.
4. The description is one plain sentence of at most 16 words that reveals the hidden link between these two ideas, in the voice of a kind friend who sees clearly. Describe the idea itself: no advice, no moral, no verdict on the person. Not a dictionary definition, and never a list.
5. Keep the wording calm and gentle even when the idea is hard. Never name or describe self-harm, suicide, abuse or violence.
6. One emoji that pictures this particular idea.
7. These names are already taken by other recipes in the game, so the answer must not be any of them: ${HAND_WRITTEN_NAMES.join(', ')}.

Examples of the range:
${MIX_EXAMPLES.map(example => `${example.first} + ${example.second} = ${example.name}: "${example.description}"`).join('\n')}

Respond with only this JSON:
{"name": "Name", "emoji": "🔮", "description": "One sentence."}`
}
