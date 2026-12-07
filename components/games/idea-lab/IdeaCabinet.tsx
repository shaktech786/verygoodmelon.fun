import { useRef, useState } from 'react'
import type { Concept } from '@/lib/games/idea-lab/concepts'
import { isGoldInAnyWork } from '@/lib/games/idea-lab/golds'
import { cabinetOrder, recipeFor } from '@/lib/games/idea-lab/cabinet'
import { FIND_WORDS, findSentence, findTier } from '@/lib/games/idea-lab/finds'
import { TOOLS, toolConcept, toolOf } from '@/lib/games/idea-lab/tools'
import { SORTING_FROM_IDEAS, familySets, stillToFind, unsorted } from '@/lib/games/idea-lab/sets'
import { WEIGHTS, describeTraits, traitsOf, type Weight } from '@/lib/games/idea-lab/traits'
import { Icon } from '@/components/seedpress/icons/Icon'
import { Note } from '@/components/seedpress/Note'
import { GiftLink } from './GiftLink'
import { cn } from '@/lib/utils/cn'
import styles from '../IdeaLab.module.css'

interface IdeaCabinetProps {
  discoveries: Concept[]
  combinations: Record<string, string>
  /** Every concept on the bench, base ones included, to name what each idea was made from. */
  concepts: Concept[]
  /** In the wide layout the cabinet is always open; on a phone it waits behind a quiet toggle. */
  wide: boolean
  /** Something the lab has just learned about this shelf, said once at its top. */
  note?: string
}

const LIST_ID = 'idea-cabinet-list'

const TOOL_CONCEPTS = TOOLS.map(toolConcept)

/** A weight is drawn as well as named: an open ring, a half-filled one, a filled one. */
const WEIGHT_CLASS: Record<Weight, string> = {
  light: styles.weightLight,
  bittersweet: styles.weightBittersweet,
  heavy: styles.weightHeavy,
}

function WeightMark({ weight }: { weight: Weight }) {
  return <span className={cn(styles.weight, WEIGHT_CLASS[weight])} aria-hidden="true" />
}

/** A shelf of every idea the player has made, each one opened in place to be read again. */
export function IdeaCabinet({ discoveries, combinations, concepts, wide, note }: IdeaCabinetProps) {
  const [open, setOpen] = useState(false)
  const [readingId, setReadingId] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())

  const newestFirst = cabinetOrder(discoveries)
  if (!wide && newestFirst.length === 0) return null

  // A small cabinet is one plain shelf. Once it holds enough, its ideas are sorted into families.
  const sorting = newestFirst.length >= SORTING_FROM_IDEAS
  const sets = sorting ? familySets(newestFirst) : []
  const loose = sorting ? unsorted(newestFirst) : []
  // The order the arrow keys walk: family by family, the unsorted last
  const shelved = sorting ? [...sets.flatMap(set => set.ideas), ...loose] : newestFirst

  const shown = wide || open
  const tabStop = shelved.some(c => c.id === activeId) ? activeId : shelved[0]?.id

  const moveFocus = (event: React.KeyboardEvent<HTMLUListElement>) => {
    // From the drawer that holds focus, which is not always the one last opened
    const focused = shelved.findIndex(c => buttons.current.get(c.id) === document.activeElement)
    const index = focused !== -1 ? focused : shelved.findIndex(c => c.id === tabStop)
    const last = shelved.length - 1
    const moves: Record<string, number> = {
      ArrowDown: Math.min(index + 1, last),
      ArrowRight: Math.min(index + 1, last),
      ArrowUp: Math.max(index - 1, 0),
      ArrowLeft: Math.max(index - 1, 0),
      Home: 0,
      End: last,
    }
    const next = moves[event.key]
    if (next === undefined) return
    event.preventDefault()
    setActiveId(shelved[next].id)
    buttons.current.get(shelved[next].id)?.focus()
  }

  const toggleReading = (id: string) => {
    setActiveId(id)
    setReadingId(current => (current === id ? null : id))
  }

  const renderDrawer = (concept: Concept) => {
    const reading = concept.id === readingId
    const gold = isGoldInAnyWork(concept.name)
    const tier = findTier(concept.found)
    const findWord = tier && tier !== 'shared' ? FIND_WORDS[tier].toLowerCase() : null
    const traits = sorting ? traitsOf(concept) : undefined
    const recipe = reading ? recipeFor(concept.id, combinations, [...concepts, ...TOOL_CONCEPTS]) : null
    // An idea a tool made says which idea it was made from, and how
    const tool = recipe ? toolOf(recipe[0]) ?? toolOf(recipe[1]) : undefined
    const source = recipe && tool ? (toolOf(recipe[0]) ? recipe[1] : recipe[0]) : null
    const panelId = `idea-cabinet-${concept.id}`
    return (
      <li key={concept.id} className={cn(styles.drawer, gold && styles.drawerGold, tier === 'first' && styles.drawerFirst, reading && styles.drawerReading)}>
        <button
          ref={element => {
            if (!element) return
            buttons.current.set(concept.id, element)
            return () => { buttons.current.delete(concept.id) }
          }}
          type="button"
          tabIndex={concept.id === tabStop ? 0 : -1}
          aria-expanded={reading}
          aria-controls={panelId}
          onClick={() => toggleReading(concept.id)}
          className={styles.drawerButton}
        >
          <span aria-hidden="true">{concept.emoji}</span>
          <span className={styles.drawerName}><span className="sr-only">Reread</span> {concept.name}</span>
          {traits && <><WeightMark weight={traits.weight} /><span className="sr-only">{traits.weight}</span></>}
          {gold && <span className={styles.drawerGoldWord}>gold</span>}
          {findWord && <span className={cn(styles.drawerFindWord, tier === 'early' && styles.drawerEarlyWord)}>{findWord}</span>}
        </button>
        <div id={panelId} hidden={!reading} className={cn(styles.reading, styles.arrive)}>
          {reading && (
            <>
              <p>{concept.description ? <>&ldquo;{concept.description}&rdquo;</> : 'Made, and kept without a note.'}</p>
              {traits && <p className={styles.made}>{describeTraits(traits)}</p>}
              {tier && <p className={styles.made}>{findSentence(concept.found)}</p>}
              {recipe && tool && source && (
                <p className={styles.made}>
                  <span aria-hidden="true">{source.emoji} </span>{source.name}, {tool.past}
                </p>
              )}
              {recipe && !tool && (
                <p className={styles.made}>
                  Made from <span aria-hidden="true">{recipe[0].emoji} </span>{recipe[0].name} and <span aria-hidden="true">{recipe[1].emoji} </span>{recipe[1].name}
                </p>
              )}
              {concept.gifted && !recipe && <p className={styles.made}>A gift from another player.</p>}
              {/* A gold is found by answering its riddle, so it is the one kind of idea that cannot be handed over */}
              {!gold && <GiftLink name={concept.name} />}
            </>
          )}
        </div>
      </li>
    )
  }

  return (
    <section aria-labelledby="idea-cabinet-title" className={cn(styles.panel, styles.cabinet)}>
      {wide ? (
        <h2 id="idea-cabinet-title" className={styles.heading}>Your cabinet</h2>
      ) : (
        <h2 id="idea-cabinet-title" className={styles.heading}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={LIST_ID}
            onClick={() => setOpen(!open)}
            className={cn(styles.cabinetToggle, open && styles.open)}
          >
            <span>Your cabinet</span>
            <Icon name="chevron-down" size={24} />
          </button>
        </h2>
      )}

      {shown && (
        <div id={LIST_ID}>
          {note && <Note className={styles.cabinetNote}>{note}</Note>}
          <p className={styles.soft}>
            {shelved.length === 0
              ? 'Empty for now. Every idea you make is shelved here, to read again whenever you like.'
              : sorting
                ? 'Every idea you have made, sorted by family. A family is whole once it holds a light idea, a bittersweet one and a heavy one.'
                : 'Every idea you have made, kept here. Open one to read it again.'}
          </p>
          {sorting && (
            <p className={styles.legend} aria-hidden="true">
              {WEIGHTS.map(weight => (
                <span key={weight} className={styles.legendItem}><WeightMark weight={weight} /> {weight}</span>
              ))}
            </p>
          )}
          {!sorting && shelved.length > 0 && (
            <ul onKeyDown={moveFocus} className={styles.drawers}>
              {shelved.map(renderDrawer)}
            </ul>
          )}
          {sets.map(set => (
            <div key={set.family} role="group" aria-labelledby={`idea-family-${set.family}`} className={styles.family}>
              <h3 id={`idea-family-${set.family}`} className={styles.familyName}>{set.label}</h3>
              <p className={styles.familyNote}>
                {set.whole
                  ? <><b>Whole.</b> {set.reward.name} has joined your concepts.</>
                  : stillToFind(set.missing)}
              </p>
              <ul onKeyDown={moveFocus} className={styles.drawers}>
                {set.ideas.map(renderDrawer)}
              </ul>
            </div>
          ))}
          {loose.length > 0 && (
            <div role="group" aria-labelledby="idea-family-unsorted" className={styles.family}>
              <h3 id="idea-family-unsorted" className={styles.familyName}>Not yet sorted</h3>
              <ul onKeyDown={moveFocus} className={styles.drawers}>
                {loose.map(renderDrawer)}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
