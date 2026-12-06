import type { Concept } from './concepts'

export type ToolId = 'distill' | 'age' | 'invert'

/** When a tool arrives: after so many ideas have been made, or once the first Work is finished. */
type Arrival = { after: 'ideas'; count: number } | { after: 'work' }

export interface Tool {
  id: ToolId
  name: string
  emoji: string
  /** "Loyalty, distilled": how the cabinet says an idea was made with this tool. */
  past: string
  /** "Distilling...": what the bench says while the tool works. */
  doing: string
  /** One plain line on what it does, shown when the tool arrives. */
  does: string
  arrives: Arrival
}

/**
 * The lab opens with one move: mix two ideas. These arrive one at a time as the player goes on, so a
 * first visit is as simple as it ever was. Each works on a single idea and makes a single idea.
 */
export const TOOLS: readonly Tool[] = [
  { id: 'distill', name: 'Distill', emoji: '⚗️', past: 'distilled', doing: 'Distilling', does: 'Boils one idea down to what is at its heart.', arrives: { after: 'ideas', count: 10 } },
  { id: 'age', name: 'Age', emoji: '🕰️', past: 'aged', doing: 'Ageing', does: 'Gives one idea years, and shows what it turns into.', arrives: { after: 'ideas', count: 25 } },
  { id: 'invert', name: 'Invert', emoji: '🌗', past: 'inverted', doing: 'Inverting', does: 'Turns one idea over, to show what stands opposite it.', arrives: { after: 'work' } },
]

const TOOL_PREFIX = 'tool:'

export const isToolId = (value: unknown): value is ToolId => TOOLS.some(tool => tool.id === value)

/** A tool sits on the bench the way an idea does, so it takes an idea's shape; its id can never be an idea's. */
export const toolConcept = (tool: Tool): Concept => ({ id: `${TOOL_PREFIX}${tool.id}`, name: tool.name, emoji: tool.emoji })

export function toolOf(concept: Pick<Concept, 'id'> | undefined): Tool | undefined {
  if (!concept?.id.startsWith(TOOL_PREFIX)) return undefined
  return TOOLS.find(tool => tool.id === concept.id.slice(TOOL_PREFIX.length))
}

const hasArrived = (tool: Tool, ideasMade: number, firstWorkDone: boolean) =>
  tool.arrives.after === 'work' ? firstWorkDone : ideasMade >= tool.arrives.count

/** The tools this player has earned, in the order the lab lists them. */
export function arrivedTools(ideasMade: number, firstWorkDone: boolean): Tool[] {
  return TOOLS.filter(tool => hasArrived(tool, ideasMade, firstWorkDone))
}

// A brand-new player is not told about tools at all; the first hint waits until they have made a few ideas.
const HINT_FROM_IDEAS = 3
const CLOSE_BY_IDEAS = 3

/**
 * One quiet line about the nearest tool still to come, or '' when there is nothing to say yet.
 * It never counts down: the site keeps numbers of what is left out of everything a player reads.
 */
export function nextToolHint(ideasMade: number, firstWorkDone: boolean): string {
  if (ideasMade < HINT_FROM_IDEAS) return ''
  const waiting = TOOLS.filter(tool => !hasArrived(tool, ideasMade, firstWorkDone))
  const byIdeas = waiting.find(tool => tool.arrives.after === 'ideas')
  if (byIdeas && byIdeas.arrives.after === 'ideas') {
    return byIdeas.arrives.count - ideasMade <= CLOSE_BY_IDEAS
      ? 'A new tool is close. Keep mixing.'
      : 'Keep making ideas and a new tool will arrive.'
  }
  return waiting.length > 0 ? 'Find all seven golds and a new tool will arrive.' : ''
}
