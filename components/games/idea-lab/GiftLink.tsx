import { useState } from 'react'
import { QuietButton } from '@/components/seedpress/QuietButton'
import { giftLink } from '@/lib/games/idea-lab/gift'
import styles from '../IdeaLab.module.css'

/** Hands one idea to someone else: a link that names the idea and nothing about either player. */
export function GiftLink({ name }: { name: string }) {
  const [told, setTold] = useState<'copied' | 'manual' | null>(null)
  const [link, setLink] = useState('')

  const give = async () => {
    const url = giftLink(name, window.location.origin, window.location.pathname)
    setLink(url)
    // A phone has a share sheet, which is where a link to a friend usually goes
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'The Alchemist', text: `An idea for you: ${name}`, url })
        return
      } catch (error) {
        // Closing the share sheet is a choice, not a failure
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setTold('copied')
    } catch {
      setTold('manual')
    }
  }

  return (
    <div className={styles.giftLink}>
      <QuietButton onClick={give}>Gift this idea</QuietButton>
      <p role="status" className={styles.made}>
        {told === 'copied' && `Link copied. Whoever opens it can keep ${name}.`}
        {told === 'manual' && `Copy this link. Whoever opens it can keep ${name}.`}
      </p>
      {told === 'manual' && (
        <input
          type="text"
          readOnly
          value={link}
          aria-label={`Gift link for ${name}`}
          onFocus={event => event.currentTarget.select()}
          className={styles.giftField}
        />
      )}
    </div>
  )
}
