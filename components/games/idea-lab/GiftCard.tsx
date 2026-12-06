import { Stamp } from '@/components/seedpress/Stamp'
import { QuietButton } from '@/components/seedpress/QuietButton'
import type { GiftedIdea } from '@/lib/games/idea-lab/gift'
import { cn } from '@/lib/utils/cn'
import styles from '../IdeaLab.module.css'

interface GiftCardProps {
  /** The idea a link offered, or 'missing' when the link names no idea that can be given. */
  gift: GiftedIdea | 'missing'
  /** The player already holds this idea, so there is nothing to keep. */
  owned: boolean
  onKeep: () => void
  onClose: () => void
}

/** An idea another player sent by link: read it, then keep it or leave it. Nothing here says who sent it. */
export function GiftCard({ gift, owned, onKeep, onClose }: GiftCardProps) {
  const missing = gift === 'missing'
  const arrival = missing
    ? 'This gift could not be found.'
    : owned
      ? `Someone sent you ${gift.name}. You already have it.`
      : `Someone sent you an idea: ${gift.name}.`

  return (
    <section className={cn(styles.panel, styles.gift)} aria-labelledby="idea-gift-title">
      <p role="status" className="sr-only">{arrival}</p>
      <h2 id="idea-gift-title" className={styles.heading}>{missing ? 'A gift that went astray' : 'A gift for you'}</h2>
      {missing ? (
        <p className={styles.soft}>This link does not name an idea that can be given. It may have been cut short on the way.</p>
      ) : (
        <>
          <p className={styles.soft}>
            {owned ? 'Someone sent you this idea. It is already in your concepts.' : 'Someone sent you this idea. Keep it and it joins your concepts, ready to mix.'}
          </p>
          <div className={styles.giftIdea}>
            <p className={styles.goldName}>
              <span aria-hidden="true">{gift.emoji} </span>{gift.name}
            </p>
            {gift.description && <p className={styles.goldWords}>&ldquo;{gift.description}&rdquo;</p>}
          </div>
        </>
      )}
      <div className={styles.shelfActions}>
        {!missing && !owned && <Stamp onClick={onKeep}>Keep it</Stamp>}
        <QuietButton onClick={onClose}>{missing || owned ? 'Close' : 'Not now'}</QuietButton>
      </div>
    </section>
  )
}
