import type { Metadata } from 'next'
import { THOUGHTS } from '@/lib/thoughts/thoughts-data'
import { ThoughtsList } from './ThoughtsList'
import { SubmitThought } from './SubmitThought'
import { Prose } from '@/components/seedpress/Prose'
import { Stamp } from '@/components/seedpress/Stamp'
import { pageMetadata } from '@/lib/seo/metadata'

export const metadata: Metadata = pageMetadata({
  title: 'Thoughts',
  description:
    'Short reflections on patience, wonder, impermanence, creativity, rest, connection, and perspective. Thoughtful prose to slow you down.',
  path: '/thoughts',
})

// Sort thoughts newest-first
const sortedThoughts = [...THOUGHTS].sort(
  (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
)

export default function ThoughtsPage() {
  return (
    <Prose title="Thoughts" lead={<p>Short reflections on thinking, feeling, and being.</p>}>
      <ThoughtsList thoughts={sortedThoughts} />
      <SubmitThought />
      <p className="sp-prose__actions">
        <Stamp href="/" icon="back">
          Back home
        </Stamp>
      </p>
    </Prose>
  )
}
