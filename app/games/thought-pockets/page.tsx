import type { Metadata } from 'next'
import { GameStage } from '@/components/seedpress/GameStage'
import { gameMetadata } from '@/lib/seo/metadata'
import { ThoughtPockets } from './components/ThoughtPockets'

export const metadata: Metadata = gameMetadata(
  'thought-pockets',
  'Build arguments, defeat cognitive biases in this philosophical deckbuilder roguelike.',
)

export default function ThoughtPocketsPage() {
  return (
    <GameStage gameId="thought-pockets" title="The Philosopher" lead="Out-think cognitive biases, one argument at a time." wide sound>
      <ThoughtPockets />
    </GameStage>
  )
}
