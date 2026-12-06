import { findKnownCombination } from '@/lib/games/idea-lab/concepts'
import { dailyLevel, namedClue, type DailyRiddle as Riddle, type DailyState } from '@/lib/games/idea-lab/daily'
import { cn } from '@/lib/utils/cn'
import styles from '../IdeaLab.module.css'

interface DailyRiddleProps {
  riddle: Riddle
  state: DailyState
  /** The company this player keeps on today's riddle, once the shared lab has said; empty when it has not. */
  company?: string
}

/** Today's riddle, the same for everyone: two starting ideas to find, and plainer words if they stay hidden. */
export function DailyRiddle({ riddle, state, company }: DailyRiddleProps) {
  const level = dailyLevel(state)
  const answer = findKnownCombination(riddle.pair[0], riddle.pair[1])

  return (
    <section className={cn(styles.panel, styles.shelf, styles.daily)} aria-labelledby="daily-riddle-title">
      <h2 id="daily-riddle-title" className={cn(styles.heading, styles.shelfHeading)}>Today’s riddle</h2>
      <p className={styles.soft}>
        {state.solved
          ? 'Answered. Everyone has this riddle today, and a new one comes tomorrow.'
          : 'One riddle a day, the same for everyone. It hides two of the starting ideas.'}
      </p>
      {state.solved && answer ? (
        <div className={styles.dailySolved}>
          <p className={styles.riddle}>{riddle.riddle}</p>
          <p className={styles.goldName}>
            <span aria-hidden="true">{answer.emoji} </span>{answer.name}
          </p>
          <p className={styles.goldWords}>{answer.description}</p>
        </div>
      ) : (
        <div className={styles.riddleCard}>
          <p className={styles.riddle}>
            <span className="sr-only">Not yet answered. Riddle: </span>
            {riddle.riddle}
          </p>
          {level >= 1 && (
            <p className={styles.clue}>
              <b>Plainer: </b>{riddle.plainer}
            </p>
          )}
          {level >= 2 && (
            <p className={styles.clue}>
              <b>Ingredients: </b>{namedClue(riddle)}
            </p>
          )}
        </div>
      )}
      {company && <p className={styles.company}>{company}</p>}
    </section>
  )
}
