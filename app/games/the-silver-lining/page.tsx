import type { Metadata } from 'next'
import HopeDaily from '@/components/games/HopeDaily'
import { GameStage } from '@/components/seedpress/GameStage'
import { puzzleFor } from '@/lib/games/hope-daily/daily'
import { getWordOfDay } from '@/lib/games/hope-daily/words'
import { gameMetadata } from '@/lib/seo/metadata'

// The story changes at midnight UTC and is drawn into the page, so the page is drawn per request: a cached one would open on yesterday's
export const dynamic = 'force-dynamic'

export const metadata: Metadata = gameMetadata(
  'hope-daily',
  'A true piece of good news each day, with one word missing. Every guess unfolds a little more of the story.',
)

export default function TheOptimistPage() {
  return (
    <GameStage gameId="hope-daily" title="The Optimist" lead="A true piece of good news each day, with one word missing." sound>
      {/* Only the puzzle crosses to the browser: the story with the word's places empty, never the word or its good news */}
      <HopeDaily opening={puzzleFor(getWordOfDay())} />
    </GameStage>
  )
}
