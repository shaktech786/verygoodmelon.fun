import type { Concept } from './concepts'

export interface GoldenIdea {
  name: string
  /** The two ideas that make it, in the curated table; for a gold a tool makes, the tool's name and the one idea. */
  ingredients: readonly [string, string]
  /** The tool that makes it, for a gold no mix can make. */
  tool?: 'distill' | 'age' | 'invert'
  /** A riddle, a plainer clue, then the ingredients themselves. */
  riddles: readonly [string, string, string]
  /** Finishes the sentence "…you found <name>" in the closing letter. */
  letter: string
}

/**
 * Each Work is seven golds. The first riddle points at the emoji or the feeling of the
 * ingredients, never their names, so solving it is a small act of translation.
 */
export const WORKS: readonly (readonly GoldenIdea[])[] = [
  [
    {
      name: 'Healing',
      ingredients: ['Grief', 'Hope'],
      riddles: [
        'What a broken heart grows when it keeps a window facing the sunrise.',
        'Let love meet its ending, then let the dawn sit beside it.',
        'Grief (Love and Death) with Hope.',
      ],
      letter: 'and learned that grief is love that still has somewhere to grow.',
    },
    {
      name: 'Acceptance',
      ingredients: ['Anxiety', 'Patience'],
      riddles: [
        'Tomorrow’s worry, taught to wait like a seed.',
        'Stretch a fear across the hours, teach the hours to hope, then join the two.',
        'Anxiety (Fear and Time) with Patience (Time and Hope).',
      ],
      letter: 'and set tomorrow’s worry down for a while.',
    },
    {
      name: 'Courage',
      ingredients: ['Fear', 'Hope'],
      riddles: [
        'A trembling that keeps walking toward the morning.',
        'Let what scares you hold hands with what you wish for.',
        'Fear with Hope.',
      ],
      letter: 'which was only ever fear with somewhere to go.',
    },
    {
      name: 'Compassion',
      ingredients: ['Empathy', 'Understanding'],
      riddles: [
        'The stranger appears twice: once to be felt, once to be known.',
        'Bring love to another, bring knowledge to another, then join what you made.',
        'Empathy (Love and Other) with Understanding (Knowledge and Other).',
      ],
      letter: 'which is feeling with someone and then doing something kind about it.',
    },
    {
      name: 'Meaning',
      ingredients: ['Mortality', 'Legacy'],
      riddles: [
        'The candle is lit twice: once by a shiver, once by the long years.',
        'Knowing you will end, and what you will leave behind, held together.',
        'Mortality (Fear and Death) with Legacy (Time and Death).',
      ],
      letter: 'the thing a short life makes precisely because it is short.',
    },
    {
      name: 'Intimacy',
      ingredients: ['Vulnerability', 'Trust'],
      riddles: [
        'Spend your heart twice: once on saying what is real, once on opening your hands.',
        'Love that is honest about itself, and love that holds loosely, brought close.',
        'Vulnerability (Love and Truth) with Trust (Love and Freedom).',
      ],
      letter: 'two people meeting without armour.',
    },
    {
      name: 'Virtue',
      ingredients: ['Wisdom', 'Courage'],
      riddles: [
        'The owl and the lion, finally agreeing.',
        'What the years teach the mind, joined with what walks on through fear.',
        'Wisdom (Time and Knowledge) with Courage (Fear and Hope).',
      ],
      letter: 'which is wisdom brave enough to act.',
    },
  ],
  [
    {
      name: 'Gratitude',
      ingredients: ['Impermanence', 'Love'],
      riddles: [
        'The blossom held more tenderly because it is already falling.',
        'Find what is lovely because it ends, then give it your heart.',
        'Impermanence (Death and Beauty) with Love.',
      ],
      letter: 'which is loving what you have while you still have it.',
    },
    {
      name: 'Resilience',
      ingredients: ['Courage', 'Time'],
      riddles: [
        'The lion, asked to come back tomorrow, and the day after.',
        'Bravery that keeps showing up as the hours pass.',
        'Courage (Fear and Hope) with Time.',
      ],
      letter: 'courage that keeps coming back, one ordinary day at a time.',
    },
    {
      name: 'Forgiveness',
      ingredients: ['Empathy', 'Justice'],
      riddles: [
        'The scales, set down by someone who has felt the far side.',
        'Feel what another feels, then bring it to what is fair.',
        'Empathy (Love and Other) with Justice.',
      ],
      letter: 'the moment fairness remembers that the other person is human too.',
    },
    {
      name: 'Serenity',
      ingredients: ['Balance', 'Patience'],
      riddles: [
        'A seed on a tightrope, in no hurry at all.',
        'Steady between the wild and the tidy, and willing to wait.',
        'Balance (Chaos and Order) with Patience (Time and Hope).',
      ],
      letter: 'steady between the wild and the tidy, and in no hurry.',
    },
    {
      name: 'Belonging',
      ingredients: ['Relationship', 'Trust'],
      riddles: [
        'A chain whose links have stopped testing one another.',
        'Where you end and others begin, held loosely and without fear.',
        'Relationship (Self and Other) with Trust (Love and Freedom).',
      ],
      letter: 'the place where you stop checking whether you are welcome.',
    },
    {
      name: 'Humility',
      ingredients: ['Wisdom', 'Self'],
      riddles: [
        'The owl, looking in a mirror.',
        'Turn what the years have taught you back on yourself.',
        'Wisdom (Time and Knowledge) with Self.',
      ],
      letter: 'which is knowing enough to know how much you do not.',
    },
    {
      name: 'Joy',
      ingredients: ['Wonder', 'Freedom'],
      riddles: [
        'The flower that opened your eyes, given wings.',
        'Amazement at the world, with nowhere else it has to be.',
        'Wonder (Nature and Beauty) with Freedom.',
      ],
      letter: 'wonder with nowhere else it has to be.',
    },
  ],
  // The third Work: golds no mix can make. Each is a heavy or a burning idea changed by one tool.
  [
    {
      name: 'Remembrance',
      ingredients: ['Age', 'Grief'],
      tool: 'age',
      riddles: [
        'The broken heart, after the clock has gone round and round.',
        'Let what you cherish meet its ending, then give what that makes many years.',
        'Age, used on Grief (Love and Death).',
      ],
      letter: 'which is grief that has learned to sit beside you.',
    },
    {
      name: 'Care',
      ingredients: ['Distill', 'Perfectionism'],
      tool: 'distill',
      riddles: [
        'The impossible standard, boiled until only the reason for it is left.',
        'Make what dread does to tidiness, then boil it down to its heart.',
        'Distill, used on Perfectionism (Fear and Order).',
      ],
      letter: 'which was under the perfectionism all along.',
    },
    {
      name: 'Presence',
      ingredients: ['Invert', 'Anxiety'],
      tool: 'invert',
      riddles: [
        'Tomorrow’s worry, turned round to face today.',
        'Stretch a dread across the hours, then turn it over.',
        'Invert, used on Anxiety (Fear and Time).',
      ],
      letter: 'which is what is here when the worry about tomorrow lets go.',
    },
    {
      name: 'Companionship',
      ingredients: ['Age', 'Passion'],
      tool: 'age',
      riddles: [
        'A wild fire, given years to burn down to embers.',
        'Let the heart go untidy, then let a long while pass.',
        'Age, used on Passion (Love and Chaos).',
      ],
      letter: 'the warmth that is left when the blaze settles.',
    },
    {
      name: 'Showing Up',
      ingredients: ['Distill', 'Devotion'],
      tool: 'distill',
      riddles: [
        'The ring, melted down to the one plain thing it promised.',
        'Give the heart years, then boil what that makes down to its core.',
        'Distill, used on Devotion (Love and Time).',
      ],
      letter: 'which is all devotion ever was.',
    },
    {
      name: 'Sympathetic Joy',
      ingredients: ['Invert', 'Jealousy'],
      tool: 'invert',
      riddles: [
        'The sideways glance at another’s luck, turned inside out.',
        'Make what the heart does when it is afraid, then turn it over.',
        'Invert, used on Jealousy (Love and Fear).',
      ],
      letter: 'which is being glad for someone, with nothing held back.',
    },
    {
      name: 'Ease',
      ingredients: ['Invert', 'Insecurity'],
      tool: 'invert',
      riddles: [
        'Doubt about the ground under your feet, flipped like a coin.',
        'Let dread look in the mirror, then turn what it sees over.',
        'Invert, used on Insecurity (Fear and Self).',
      ],
      letter: 'the quiet of not having to check the ground.',
    },
  ],
]

export const WORK_TITLES = ['The Great Work', 'The Second Work', 'The Third Work'] as const

/** What the shelf is called while a Work is still being done. */
export const SHELF_TITLES = ['The seven golds', 'The Second Work: seven new golds', 'The Third Work: seven golds no mix can make'] as const

/** What the shelf says under its title before any clue has surfaced. */
export const SHELF_NOTES = [
  'Each riddle hides the two ideas a gold is made from. If you get stuck, plainer clues will surface here, one riddle at a time.',
  'Each riddle hides the two ideas a gold is made from. If you get stuck, plainer clues will surface here, one riddle at a time.',
  'Each riddle hides one idea and the tool that changes it: boiled down, given years, or turned over. If you get stuck, plainer clues will surface here, one riddle at a time.',
] as const

/** The button that begins each Work after the first, and what is said when it does. */
export const BEGIN_LABELS = ['', 'Begin the Second Work', 'Begin the Third Work'] as const
export const BEGIN_ANNOUNCEMENTS = [
  '',
  'The Second Work begins. Seven new riddles are on the shelf.',
  'The Third Work begins. Seven new riddles are on the shelf, and each one needs a tool.',
] as const

export const LETTER_BUTTON_LABELS = [
  'Read the letter from the Great Work',
  'Read the letter from the Second Work',
  'Read the letter from the Third Work',
] as const

/** Whether a name is a gold of any Work. */
export function isGoldInAnyWork(name: string): boolean {
  return WORKS.some((_, work) => isGolden(name, work))
}

const ORDINALS = ['First', 'Then', 'After that', 'Next', 'Later', 'Then', 'And last']

const OPENINGS = [
  'You came in with sixteen plain ideas, and some of them were heavy: fear, death, the passing of time. Here is what you made of them.',
  'You came back to the lab and went further, using what you already knew. Here is what the second Work became.',
  'This time you brought tools, and used them on the hard ideas: boiled them down, gave them years, turned them over. Here is what was inside.',
]

const FAREWELLS = [
  'Nothing you carried in was wasted. The heavy things were always part of the gold.',
  'The lab stays open. Come and wander whenever you like.',
  'None of these could be mixed. Each was already inside something heavy, waiting to be found.',
]

export function goldsFor(work: number): readonly GoldenIdea[] {
  return WORKS[work] ?? WORKS[0]
}

export function isGolden(name: string, work: number): boolean {
  const wanted = name.trim().toLowerCase()
  return goldsFor(work).some(gold => gold.name.toLowerCase() === wanted)
}

export interface Letter {
  title: string
  opening: string
  lines: { gold: string; text: string; /** What the gold is, as the letter puts it: "which is wisdom brave enough to act." */ meaning: string }[]
  closing: string[]
}

/** The closing scene: the seven golds told back in the order the player found them. */
export function composeLetter(work: number, discoveries: Concept[]): Letter {
  const indexOf = (name: string) => discoveries.findIndex(c => c.name.toLowerCase() === name.toLowerCase())
  const ordered = goldsFor(work)
    .filter(gold => indexOf(gold.name) >= 0)
    .sort((a, b) => indexOf(a.name) - indexOf(b.name))

  const lines = ordered.map((gold, i) => {
    const ordinal = i === ordered.length - 1 ? ORDINALS[ORDINALS.length - 1] : ORDINALS[i]
    const joiner = gold.letter.startsWith('and ') ? ' ' : ', '
    return { gold: gold.name, text: `${ordinal}, you found ${gold.name}${joiner}${gold.letter}`, meaning: gold.letter }
  })

  // True of every path through the lab, and never a count of how many tries it took
  const first = discoveries[0]
  const closing = [
    `Each of these you made yourself, ${goldsFor(work).some(gold => gold.tool) ? 'with a tool and one idea' : 'by bringing two ideas together'}.${first ? ` The very first thing you made here was ${first.name}.` : ''}`,
    FAREWELLS[work] ?? FAREWELLS[0],
  ]

  return { title: WORK_TITLES[work] ?? WORK_TITLES[0], opening: OPENINGS[work] ?? OPENINGS[0], lines, closing }
}
