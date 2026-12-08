import type { Metadata } from 'next'
import CalmGarden from '@/components/games/CalmGarden'
import { GameStage } from '@/components/seedpress/GameStage'
import { gameMetadata } from '@/lib/seo/metadata'

export const metadata: Metadata = gameMetadata(
  'calm-garden',
  'Plant a small meadow garden that answers what you plant and grows while you are away, then sit with it as the light changes.',
)

export default function QuietGrovePage() {
  return (
    <GameStage
      gameId="calm-garden"
      title="The Gardener"
      lead="Plant what feels right, then sit with it a while."
      keys="Tab to the garden, arrows move, Enter plants, Ctrl+Z undoes."
      wide
      sound
    >
      <CalmGarden />
    </GameStage>
  )
}
