import { useState } from 'react'
import type { Concept } from '@/lib/games/idea-lab/concepts'
import { FAMILIES, FAMILY_LABELS, WEIGHTS, type Weight } from '@/lib/games/idea-lab/traits'
import { EMPTY_WORLD, STANDING_WORDS, mapCells, parseWorld, type World } from '@/lib/games/idea-lab/world'
import { REPLY_TIMEOUT_MS } from '@/lib/games/reply-timeout'
import { Icon } from '@/components/seedpress/icons/Icon'
import { cn } from '@/lib/utils/cn'
import styles from '../IdeaLab.module.css'

const BODY_ID = 'idea-world-body'

const WEIGHT_CLASS: Record<Weight, string> = {
  light: styles.weightLight,
  bittersweet: styles.weightBittersweet,
  heavy: styles.weightHeavy,
}

async function askForWorld(): Promise<World> {
  const response = await fetch('/api/idea-lab/world', { signal: AbortSignal.timeout(REPLY_TIMEOUT_MS) })
  if (!response.ok) throw new Error('The shared lab did not answer')
  return parseWorld(await response.json())
}

/**
 * A map of everything players have made up, by family and weight: where the player has been, and where
 * others have gone that they have not. It shows ideas, never people, and it waits behind a quiet toggle
 * so it is only ever fetched by someone who wants to look.
 */
export function WorldMap({ discoveries }: { discoveries: Concept[] }) {
  const [open, setOpen] = useState(false)
  // null until the lab has answered; an unanswered lab still draws the player's own ideas
  const [world, setWorld] = useState<World | null>(null)

  const toggle = () => {
    setOpen(!open)
    if (open || world) return
    askForWorld().then(setWorld).catch(() => setWorld(EMPTY_WORLD))
  }

  const cells = mapCells(world ?? EMPTY_WORLD, discoveries)

  return (
    <section aria-labelledby="idea-world-title" className={cn(styles.panel, styles.cabinet)}>
      <h2 id="idea-world-title" className={styles.heading}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={BODY_ID}
          onClick={toggle}
          className={cn(styles.cabinetToggle, open && styles.open)}
        >
          <span>The shared lab</span>
          <Icon name="chevron-down" size={24} />
        </button>
      </h2>

      {open && (
        <div id={BODY_ID}>
          <p className={styles.soft}>
            Every idea on this map was made up by a player, not written ahead. A filled mark is yours. An open mark is
            one other players have made and you have not met yet.
          </p>
          <p role="status" className="sr-only">{world ? 'The map is drawn.' : 'Drawing the map.'}</p>
          <table className={styles.map}>
            <caption className="sr-only">Ideas players have made up, by family and by how they sit</caption>
            <thead>
              <tr>
                <td />
                {WEIGHTS.map(weight => (
                  <th key={weight} scope="col">
                    <span className={styles.legendItem}>
                      <span className={cn(styles.weight, WEIGHT_CLASS[weight])} aria-hidden="true" /> {weight}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FAMILIES.map(family => (
                <tr key={family}>
                  <th scope="row">{FAMILY_LABELS[family]}</th>
                  {cells.filter(cell => cell.family === family).map(cell => (
                    <td key={cell.weight}>
                      <span className={styles.marks} aria-hidden="true">
                        {Array.from({ length: cell.yours }, (_, index) => <span key={`y${index}`} className={cn(styles.mark, styles.markYours)} />)}
                        {Array.from({ length: cell.others }, (_, index) => <span key={`o${index}`} className={styles.mark} />)}
                        {cell.standing === 'nobody' && <span className={styles.markNone} />}
                      </span>
                      <span className="sr-only">{STANDING_WORDS[cell.standing]}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {world && world.latest.length > 0 && (
            <>
              <h3 id="idea-world-latest" className={styles.familyName}>Lately made</h3>
              <p className={styles.familyNote}>The newest ideas in the lab. Somebody found a way to each of them.</p>
              <ul aria-labelledby="idea-world-latest" className={styles.latest}>
                {world.latest.map(idea => (
                  <li key={idea.name} className={styles.latestIdea}>
                    <span aria-hidden="true">{idea.emoji} </span>{idea.name}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  )
}
