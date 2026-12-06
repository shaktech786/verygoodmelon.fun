import { NextRequest, NextResponse } from 'next/server'
import { MAX_NAME_WORDS, isConceptName, isHandWritten, makeIdea, pointsAtHarm, type MadeIdea } from '@/lib/games/idea-lab/make-idea'
import { findSharedMix, ideaKey, saveSharedMix, toolKey } from '@/lib/games/idea-lab/shared-lab'
import { GOLD_NAMES, buildToolPrompt } from '@/lib/games/idea-lab/tool-prompt'
import { TOOLS, isToolId, type ToolId } from '@/lib/games/idea-lab/tools'

const GOLD_KEYS = new Set(GOLD_NAMES.map(ideaKey))
// A gold answered here would solve a riddle by a side door, so the tool is asked once more for somewhere else to land.
const TRIES = 2

async function runTool(tool: ToolId, idea: string): Promise<MadeIdea> {
  const turnedDown: string[] = []
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const made = await makeIdea(buildToolPrompt(tool, idea, turnedDown), [idea])
    if (!GOLD_KEYS.has(ideaKey(made.name))) return made
    turnedDown.push(made.name)
  }
  throw new Error('The tool only landed on golds')
}

/**
 * A tool used on one idea: distilled, aged or inverted into one other idea. Like a mix, what a tool
 * makes of an idea is the same for every player once anyone has made it.
 */
export async function POST(request: NextRequest) {
  try {
    const { tool, concept } = await request.json()

    if (!isToolId(tool) || !isConceptName(concept)) {
      return NextResponse.json({ error: 'A tool and one concept are required' }, { status: 400 })
    }

    const shareable = concept.trim().split(/\s+/).length <= MAX_NAME_WORDS + 1 && !pointsAtHarm(concept)
    const key = toolKey(tool, concept)
    if (shareable) {
      const shared = await findSharedMix(key)
      if (shared) return NextResponse.json(shared)
    }

    const made = await runTool(tool, concept)

    if (shareable) {
      const toolName = TOOLS.find(({ id }) => id === tool)?.name ?? tool
      const shared = await saveSharedMix(key, [toolName, concept], made, isHandWritten(made.name))
      if (shared) return NextResponse.json(shared)
    }

    return NextResponse.json(made)
  } catch (error) {
    console.error('Idea Lab transform error:', error)

    // Nothing is made up in its place: the game is told to ask again later.
    return NextResponse.json({ error: 'Tool unavailable' }, { status: 503 })
  }
}
