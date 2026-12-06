import type { Family, Weight } from './traits'

/**
 * Family and weight for every idea the game answers for by hand: the starting ideas, each recipe's
 * result and the golds. Ideas a mix or a tool makes up are sorted by the shared lab instead.
 * Written by hand so a hand-written idea reads the same on a first visit, with no connection needed.
 */
export const HAND_WRITTEN_TRAITS: Record<string, `${Family} ${Weight}`> = {
  // The starting ideas
  Love: 'bond light', Fear: 'feeling heavy', Time: 'force bittersweet', Death: 'force heavy',
  Knowledge: 'insight light', Power: 'force bittersweet', Freedom: 'force light', Truth: 'insight bittersweet',
  Beauty: 'insight light', Justice: 'character bittersweet', Hope: 'feeling light', Chaos: 'force heavy',
  Order: 'force light', Nature: 'force light', Self: 'insight bittersweet', Other: 'bond bittersweet',

  // Feelings
  Jealousy: 'feeling heavy', Grief: 'feeling heavy', Anxiety: 'feeling heavy', Vertigo: 'feeling heavy',
  Insecurity: 'feeling heavy', Overwhelm: 'feeling heavy', Mourning: 'feeling heavy', Confusion: 'feeling heavy',
  Yearning: 'feeling bittersweet', Passion: 'feeling bittersweet', Nostalgia: 'feeling bittersweet',
  Wonder: 'feeling light', Gratitude: 'feeling light', Serenity: 'feeling light', Joy: 'feeling light',
  Fascination: 'feeling light', Adoration: 'feeling light', Awe: 'feeling light', Leisure: 'feeling light',
  Release: 'feeling light', Inspiration: 'feeling light', Admiration: 'feeling light',

  // Bonds
  Devotion: 'bond light', Trust: 'bond light', Empathy: 'bond light', Democracy: 'bond light',
  Harmony: 'bond light', Compassion: 'bond light', Intimacy: 'bond light', Belonging: 'bond light',
  Protection: 'bond light', Tenderness: 'bond light', Friendship: 'bond light', Equality: 'bond light',
  Ritual: 'bond light', Rights: 'bond light', Solidarity: 'bond light', Encouragement: 'bond light',
  Kinship: 'bond light',
  Vulnerability: 'bond bittersweet', Relationship: 'bond bittersweet', Forgiveness: 'bond bittersweet',
  Commitment: 'bond bittersweet', Amends: 'bond bittersweet', Promise: 'bond bittersweet',
  Crowd: 'bond bittersweet', Society: 'bond bittersweet',

  // Character
  'Self-Compassion': 'character light', Patience: 'character light', Autonomy: 'character light',
  Authenticity: 'character light', Integrity: 'character light', Creativity: 'character light',
  Courage: 'character light', Virtue: 'character light', Mastery: 'character light',
  Resilience: 'character light', Humility: 'character light', Mercy: 'character light',
  Curiosity: 'character light', Grace: 'character light', Determination: 'character light',
  Expression: 'character light', Spontaneity: 'character light', Dignity: 'character light',
  Confidence: 'character light', 'Fair Play': 'character light', 'Self-Belief': 'character light',
  Discipline: 'character bittersweet', Honesty: 'character bittersweet', Acceptance: 'character bittersweet',
  Caution: 'character bittersweet', Alertness: 'character bittersweet', Shyness: 'character bittersweet',
  Surrender: 'character bittersweet', Conviction: 'character bittersweet', Leadership: 'character bittersweet',
  Candour: 'character bittersweet', Responsibility: 'character bittersweet', Habit: 'character bittersweet',
  Denial: 'character heavy', Perfectionism: 'character heavy',

  // Forces
  Renewal: 'force light', Liberation: 'force light', Balance: 'force light', Evolution: 'force light',
  Healing: 'force light', Momentum: 'force light', Growth: 'force light', Ecology: 'force light',
  Reform: 'force light', Spring: 'force light',
  Legacy: 'force bittersweet', Authority: 'force bittersweet', Law: 'force bittersweet',
  Revolution: 'force bittersweet', Karma: 'force bittersweet', Cycle: 'force bittersweet',
  Instinct: 'force bittersweet', Seasons: 'force bittersweet', Transformation: 'force bittersweet',
  Influence: 'force bittersweet', Wilderness: 'force bittersweet', Consequence: 'force bittersweet',
  Entropy: 'force heavy', Control: 'force heavy', Storm: 'force heavy',

  // Insights
  Wisdom: 'insight light', Expertise: 'insight light', Enlightenment: 'insight light',
  Understanding: 'insight light', Art: 'insight light', Faith: 'insight light', Meaning: 'insight light',
  Perspective: 'insight light', Clarity: 'insight light', Elegance: 'insight light',
  Discernment: 'insight light', Vision: 'insight light', Science: 'insight light', Logic: 'insight light',
  Possibility: 'insight light', Proof: 'insight light', Plan: 'insight light', Pattern: 'insight light',
  History: 'insight bittersweet', Impermanence: 'insight bittersweet', 'Ego Death': 'insight bittersweet',
  Introspection: 'insight bittersweet', Paradox: 'insight bittersweet', Conscience: 'insight bittersweet',
  Hindsight: 'insight bittersweet', Reality: 'insight bittersweet',
  Mortality: 'insight heavy',

  // The third Work's golds, each made by a tool
  Remembrance: 'feeling bittersweet', Care: 'character light', Presence: 'feeling light',
  Companionship: 'bond light', 'Showing Up': 'character light', 'Sympathetic Joy': 'feeling light',
  Ease: 'feeling light',
}
