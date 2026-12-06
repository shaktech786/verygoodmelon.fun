export interface DailyRiddle {
  /** The idea the riddle hides. */
  answer: string
  /** The two starting ideas that make it, so anyone can answer it, on a first visit as on a hundredth. */
  pair: readonly [string, string]
  /** Names no starting idea and not the answer: solving it is a small act of translation. */
  riddle: string
  /** The same thought said more plainly, for when a few tries have not found it. */
  plainer: string
}

/**
 * One riddle a day, the same for everyone, in turn. Each hides a pair of starting ideas, light ones and
 * hard ones alike, and none is a gold: the Works keep their own riddles.
 */
export const DAILY_RIDDLES: readonly DailyRiddle[] = [
  { answer: 'Jealousy', pair: ['Love', 'Fear'], riddle: 'The heart, when it starts watching who else is in the room.', plainer: 'What caring does when it is scared of losing.' },
  { answer: 'Patience', pair: ['Time', 'Hope'], riddle: 'The seed that does not dig itself up to check.', plainer: 'Wishing, willing to wait.' },
  { answer: 'Grief', pair: ['Love', 'Death'], riddle: 'What is left holding the door open after the last guest has gone.', plainer: 'Caring that has outlived the one it cared for.' },
  { answer: 'Wonder', pair: ['Nature', 'Beauty'], riddle: 'Stopping on the path because of a spider’s web.', plainer: 'Loveliness nobody made.' },
  { answer: 'Denial', pair: ['Fear', 'Truth'], riddle: 'The letter you leave unopened because you know what it says.', plainer: 'Being scared of what is so, and looking away.' },
  { answer: 'Trust', pair: ['Love', 'Freedom'], riddle: 'An open hand under something precious.', plainer: 'Caring that does not hold on tight.' },
  { answer: 'Entropy', pair: ['Time', 'Chaos'], riddle: 'The tidy room, left alone for a hundred years.', plainer: 'What the years do to anything nobody tends.' },
  { answer: 'Wisdom', pair: ['Time', 'Knowledge'], riddle: 'What a library becomes once it has lived a little.', plainer: 'Learning, after the years have tested it.' },
  { answer: 'Anxiety', pair: ['Fear', 'Time'], riddle: 'A storm that has not arrived, rehearsed every night.', plainer: 'Dread, stretched out over the days ahead.' },
  { answer: 'Devotion', pair: ['Love', 'Time'], riddle: 'The same promise, kept on an ordinary Tuesday, for years.', plainer: 'Caring, given long enough to prove itself.' },
  { answer: 'Renewal', pair: ['Death', 'Hope'], riddle: 'The field, the morning after the fire.', plainer: 'An ending with a wish still in it.' },
  { answer: 'Insecurity', pair: ['Fear', 'Self'], riddle: 'The mirror that never gives a straight answer.', plainer: 'Dread, turned on the one person you cannot get away from.' },
  { answer: 'Art', pair: ['Truth', 'Beauty'], riddle: 'Something invented that tells you something real, hung on a wall.', plainer: 'Loveliness that shows what is so.' },
  { answer: 'Legacy', pair: ['Time', 'Death'], riddle: 'What keeps your handwriting after your hand is gone.', plainer: 'What the years leave behind when a life ends.' },
  { answer: 'Discipline', pair: ['Freedom', 'Order'], riddle: 'The trellis that lets the vine climb.', plainer: 'Rules you choose, so that you can go further.' },
  { answer: 'Vulnerability', pair: ['Love', 'Truth'], riddle: 'Taking off the armour in front of the one person who could hurt you.', plainer: 'What caring asks for when it wants nothing hidden.' },
  { answer: 'Overwhelm', pair: ['Fear', 'Chaos'], riddle: 'Every door in the house opening at once.', plainer: 'Dread, when everything happens together.' },
  { answer: 'Understanding', pair: ['Knowledge', 'Other'], riddle: 'A bridge built from one mind to the next.', plainer: 'Learning what it is like to be someone else.' },
  { answer: 'Impermanence', pair: ['Death', 'Beauty'], riddle: 'The sandcastle, and the tide that makes it worth building.', plainer: 'Loveliness that comes with an ending attached.' },
  { answer: 'Faith', pair: ['Hope', 'Chaos'], riddle: 'Stepping onto the bridge before you can see the far side.', plainer: 'Wishing, with no promise of how it turns out.' },
  { answer: 'Introspection', pair: ['Knowledge', 'Self'], riddle: 'A lamp carried down into your own cellar.', plainer: 'Learning, pointed inward.' },
  { answer: 'Yearning', pair: ['Love', 'Hope'], riddle: 'Setting a place at the table for someone who has not come yet.', plainer: 'Caring about what has not arrived.' },
  { answer: 'Balance', pair: ['Chaos', 'Order'], riddle: 'The tightrope between the storm and the ruler.', plainer: 'The wild and the tidy, holding one another up.' },
  { answer: 'Cycle', pair: ['Nature', 'Death'], riddle: 'The fallen leaf, on its way to being a leaf again.', plainer: 'What the living world does with every ending.' },
  { answer: 'Honesty', pair: ['Truth', 'Self'], riddle: 'The mirror, with the flattering light switched off.', plainer: 'What is so, said about yourself.' },
  { answer: 'Awe', pair: ['Fear', 'Beauty'], riddle: 'Feeling very small under a very large sky, and glad of it.', plainer: 'Loveliness big enough to scare you a little.' },
  { answer: 'Creativity', pair: ['Beauty', 'Chaos'], riddle: 'A spilled paintbox that somebody decided to keep.', plainer: 'Loveliness found in a mess.' },
  { answer: 'Relationship', pair: ['Self', 'Other'], riddle: 'Two circles, and the part where they overlap.', plainer: 'Where you end and someone else begins.' },
]

/** A new player meets the daily riddle once they have made a few ideas, so a first visit stays as simple as it was. */
export const DAILY_FROM_IDEAS = 3
/** Mixes without the answer before the riddle is said more plainly, and before it names its two ideas. */
export const DAILY_PLAINER_AFTER = 4
export const DAILY_NAMED_AFTER = 8

const DAY_MS = 86_400_000

/** "2026-12-06": one riddle per UTC day, so it is the same riddle for every visitor wherever they are. */
export const dayKey = (date: Date) => date.toISOString().slice(0, 10)

export function riddleFor(day: string): DailyRiddle {
  const days = Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY_MS)
  const index = Number.isFinite(days) ? ((days % DAILY_RIDDLES.length) + DAILY_RIDDLES.length) % DAILY_RIDDLES.length : 0
  return DAILY_RIDDLES[index]
}

export interface DailyState {
  day: string
  /** Mixes made today without the answer. Never shown: it only decides when the riddle grows plainer. */
  tries: number
  solved: boolean
}

export const freshDaily = (day: string): DailyState => ({ day, tries: 0, solved: false })

/** Today's state from the browser, or a fresh one when the save is from another day, absent or damaged. */
export function parseDaily(raw: string | null, today: string): DailyState {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null
    if (typeof value !== 'object' || value === null) return freshDaily(today)
    const { day, tries, solved } = value as Record<string, unknown>
    if (day !== today || typeof tries !== 'number' || !Number.isInteger(tries) || tries < 0 || typeof solved !== 'boolean') return freshDaily(today)
    return { day: today, tries, solved }
  } catch {
    return freshDaily(today)
  }
}

/** 0 the riddle alone, 1 with its plainer line, 2 naming its two ideas so nobody stays stuck all day. */
export function dailyLevel({ tries }: DailyState): 0 | 1 | 2 {
  return tries >= DAILY_NAMED_AFTER ? 2 : tries >= DAILY_PLAINER_AFTER ? 1 : 0
}

/** Whether these two ideas, in either order, are the pair the riddle hides. */
export function answersDaily(riddle: DailyRiddle, first: string, second: string): boolean {
  const mixed = [first, second].map(name => name.trim().toLowerCase()).sort().join('+')
  return mixed === riddle.pair.map(name => name.toLowerCase()).sort().join('+')
}

/** What a mix does to today's riddle: answers it, or counts as one more try. A solved riddle stays solved. */
export function afterMix(state: DailyState, riddle: DailyRiddle, first: string, second: string): DailyState {
  if (state.solved) return state
  return answersDaily(riddle, first, second) ? { ...state, solved: true } : { ...state, tries: state.tries + 1 }
}

export const namedClue = (riddle: DailyRiddle) => `${riddle.pair[0]} and ${riddle.pair[1]}.`

const players = (count: number) => (count === 1 ? '1 player has' : `${count.toLocaleString('en-US')} players have`)
const others = (count: number) => (count === 1 ? '1 other player' : `${count.toLocaleString('en-US')} other players`)

/**
 * One plain sentence about the company a player keeps on today's riddle: how many have answered it, never
 * who. Empty when there is nothing to say: nobody has answered yet, or the shared lab has not said.
 * `counted` is whether this player's own answer is in the number.
 */
export function companySentence(solvers: number | null, counted: boolean): string {
  if (solvers === null || solvers < 1) return ''
  if (!counted) return `${players(solvers)} answered it today.`
  return solvers === 1 ? 'You are the first to answer it today.' : `You and ${others(solvers - 1)} have answered it today.`
}

/** The days a solve may be counted for: today, and yesterday for an answer given as the day turned. */
export function countableDays(now: Date): string[] {
  return [dayKey(now), dayKey(new Date(now.getTime() - DAY_MS))]
}
