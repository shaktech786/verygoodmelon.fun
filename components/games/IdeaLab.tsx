'use client'

import { REPLY_TIMEOUT_MS } from '@/lib/games/reply-timeout'
import { useState, useEffect, useRef } from 'react'
import { NoteDialog } from '@/components/seedpress/NoteDialog'
import { Stamp } from '@/components/seedpress/Stamp'
import { Go } from '@/components/seedpress/Go'
import { QuietButton } from '@/components/seedpress/QuietButton'
import { IconStamp } from '@/components/seedpress/IconStamp'
import { cn } from '@/lib/utils/cn'
import styles from './IdeaLab.module.css'
import { BASE_CONCEPTS, findKnownCombination, findKnownTransform, type Concept } from '@/lib/games/idea-lab/concepts'
import { BEGIN_ANNOUNCEMENTS, WORKS, WORK_TITLES, goldsFor, isGolden, type GoldenIdea } from '@/lib/games/idea-lab/golds'
import {
  DEFAULT_PROGRESS, afterCombination, beginNextWork, parseCombinations, parseDiscoveries, parseFirstMixes, parseProgress,
  type LabProgress,
} from '@/lib/games/idea-lab/progress'
import { FIND_WORDS, FIRST_MIX_SENTENCE, findSentence, findTier } from '@/lib/games/idea-lab/finds'
import { CAUGHT_UP_NOTE, CLAIMS_PER_ASK, parsePlaces, unclaimed, type Claim, type Making } from '@/lib/games/idea-lab/catch-up'
import { arrivedTools, nextToolHint, toolConcept, toolOf, type Tool } from '@/lib/games/idea-lab/tools'
import { earnedStarters, isSorting, newlyWhole, unsorted, wholeAnnouncement } from '@/lib/games/idea-lab/sets'
import { asTraits, type Traits } from '@/lib/games/idea-lab/traits'
import { useReducedMotion } from '@/lib/hooks/useReducedMotion'
import { useSense } from '@/lib/design/sense'
import { FRESH_GOLD_ID, GoldShelf } from '@/components/games/idea-lab/GoldShelf'
import { LetterScene } from '@/components/games/idea-lab/LetterScene'
import { IdeaCabinet } from '@/components/games/idea-lab/IdeaCabinet'
import { DailyRiddle } from '@/components/games/idea-lab/DailyRiddle'
import {
  DAILY_FROM_IDEAS, afterMix, companySentence, dailyLevel, dayKey, freshDaily, namedClue, parseDaily, riddleFor, type DailyState,
} from '@/lib/games/idea-lab/daily'
import { GIFT_PARAM, giftFrom, giftSlug, giftedConcept, parseGift, type GiftedIdea } from '@/lib/games/idea-lab/gift'
import { GiftCard } from '@/components/games/idea-lab/GiftCard'
import { WorldMap } from '@/components/games/idea-lab/WorldMap'
import { Icon } from '@/components/seedpress/icons/Icon'

interface CombinationResult {
  name: string
  emoji: string
  description: string
  status: 'new' | 'known' | 'unresolved'
  /** The riddle a new gold answered. */
  riddle?: string
  /** This player's place among everyone who has reached the idea, once the shared lab has said. */
  found?: number
  /** Nobody had mixed this pair, or used this tool on this idea, before this player. */
  firstMix?: boolean
  /** The tool that made it, when it was not a mix of two ideas. */
  tool?: Tool
  /** What this mix did to today's riddle, said after the result. */
  daily?: string
}

type FocusTarget = 'concepts' | 'letter' | 'shelf'

const STORAGE_KEY = 'ideaLab_discoveries'
const COMBINATIONS_KEY = 'ideaLab_combinations'
const PROGRESS_KEY = 'ideaLab_progress'
const FIRST_MIXES_KEY = 'ideaLab_firstMixes'
const SEEN_TOOLS_KEY = 'ideaLab_tools'
const DAILY_KEY = 'ideaLab_daily'
// Ideas the lab has been asked to catch up on, so each is asked about once
const ASKED_KEY = 'ideaLab_asked'
// The day this browser's answer was last counted among the day's solvers. Kept through a reset, so starting again never counts twice.
const DAILY_TOLD_KEY = 'ideaLab_dailyTold'
const NEW_HIGHLIGHT_MS = 2000
const RESET_BUTTON_ID = 'idea-lab-reset'
// From this width the bench and riddles sit in their own column beside the concepts.
const WIDE_QUERY = '(min-width: 1024px)'
const CLUE_LABELS = ['Riddle:', 'Plainer:', 'Ingredients:']

// A found gold: its dashed riddle outline turns to brass, and what it answers arrives one beat later.
const GOLD_MOMENT_CSS = `
li.alchemist-gold-settled {
  border-style: solid;
  border-color: var(--brass);
  background-color: color-mix(in srgb, var(--brass) 14%, var(--sheet));
  box-shadow: 0 3px 0 var(--brass);
}
@keyframes alchemist-gold-turn {
  from {
    border-color: var(--rule-strong);
    background-color: transparent;
    box-shadow: 0 0 0 0 transparent;
  }
}
@keyframes alchemist-gold-answer {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: none; }
}
.alchemist-gold-turn { animation: alchemist-gold-turn calc(700ms * var(--motion)) ease-out both; }
.alchemist-gold-answer { animation: alchemist-gold-answer calc(500ms * var(--motion)) ease-out calc(900ms * var(--motion)) both; }
`

const getComboKey = (c1: Concept, c2: Concept) => [c1.id, c2.id].sort().join('+')

interface CombineReply {
  name?: unknown
  emoji?: unknown
  description?: unknown
  firstMix?: unknown
}

async function askForTransform(tool: Tool, concept: string): Promise<CombineReply> {
  const response = await fetch('/api/idea-lab/transform', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool: tool.id, concept }),
    signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error('Failed to use the tool')
  return response.json()
}

/** Asks what kind of idea each of these is and how it sits; an idea the lab cannot sort yet is left out. */
async function askForTraits(names: readonly string[]): Promise<Map<string, Traits>> {
  const response = await fetch('/api/idea-lab/traits', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ names }),
    signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error('Failed to sort ideas')
  const { traits }: { traits?: unknown } = await response.json()
  const sorted = new Map<string, Traits>()
  if (typeof traits !== 'object' || traits === null) return sorted
  for (const [name, value] of Object.entries(traits)) {
    const found = asTraits(value)
    if (found) sorted.set(name, found)
  }
  return sorted
}

// One request sorts a cabinet a screenful at a time
const TRAITS_PER_ASK = 40

/** Asks where this player stands among the finders of ideas they already hold; null when the lab cannot say. */
async function askForPlaces(claims: readonly Claim[]): Promise<Map<string, number> | null> {
  const response = await fetch('/api/idea-lab/claims', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ claims }),
    signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
  })
  return response.ok ? parsePlaces(await response.json()) : null
}

/** Tells the shared lab this player has reached an idea, and hears back their place among its finders, if it can say. */
async function askForPlace(making: Making, name: string): Promise<number | null> {
  const response = await fetch('/api/idea-lab/found', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...making, name }),
    signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
  })
  if (!response.ok) return null
  const { place }: { place?: unknown } = await response.json()
  return typeof place === 'number' && Number.isInteger(place) && place > 0 ? place : null
}

/** What sets a result apart, most notable first: a first find, a first mix, an early find, or company. */
function standingOf(result: CombinationResult): { lead: string; sentence: string } | null {
  const tier = findTier(result.found)
  if (tier === 'first') return { lead: FIND_WORDS.first, sentence: findSentence(result.found) }
  if (result.firstMix && result.tool) return { lead: 'First try', sentence: `Nobody had ${result.tool.past} this idea before you.` }
  if (result.firstMix) return { lead: 'First mix', sentence: FIRST_MIX_SENTENCE }
  if (tier === 'early') return { lead: FIND_WORDS.early, sentence: findSentence(result.found) }
  if (tier === 'shared') return { lead: '', sentence: findSentence(result.found) }
  return null
}

const asSolvers = (value: unknown, day: string): number | null => {
  const { day: answeredFor, solvers } = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
  return answeredFor === day && typeof solvers === 'number' && Number.isInteger(solvers) && solvers >= 0 ? solvers : null
}

/** How many players have answered the day's riddle; null when the shared lab cannot say, or answers for another day. */
async function askForSolvers(day: string): Promise<number | null> {
  const response = await fetch('/api/idea-lab/daily', { signal: AbortSignal.timeout(REPLY_TIMEOUT_MS) })
  return response.ok ? asSolvers(await response.json(), day) : null
}

/** Tells the shared lab this player has answered the day's riddle, and hears back how many have now. */
async function tellDailySolved(day: string, pair: readonly [string, string]): Promise<number | null> {
  const response = await fetch('/api/idea-lab/daily', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ day, concept1: pair[0], concept2: pair[1] }),
    signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
  })
  return response.ok ? asSolvers(await response.json(), day) : null
}

/** The idea a gift link names, or null when it names none that can be given. */
async function askForGift(name: string): Promise<GiftedIdea | null> {
  const response = await fetch(`/api/idea-lab/gift?${GIFT_PARAM}=${encodeURIComponent(giftSlug(name))}`, {
    signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
  })
  return response.ok ? parseGift(await response.json()) : null
}

async function askForCombination(first: string, second: string): Promise<CombineReply> {
  const response = await fetch('/api/idea-lab/combine', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ concept1: first, concept2: second }),
    signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error('Failed to combine concepts')
  return response.json()
}

function save(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

function announcementFor(result: CombinationResult): string {
  if (result.status === 'unresolved') return result.description
  const lead = result.riddle
    ? `Gold: ${result.name}. It answers: ${result.riddle}`
    : result.status === 'new'
      ? `New discovery: ${result.name}.`
      : `${result.name}, already in your concepts.`
  const standing = standingOf(result)
  const told = standing ? `${standing.lead ? `${standing.lead}. ` : ''}${standing.sentence}` : ''
  return [lead, result.description, told].filter(Boolean).join(' ')
}

function clueAnnouncement(gold: GoldenIdea, level: number): string {
  return level >= 2 ? `A riddle now names its ingredients: ${gold.riddles[2]}` : `A riddle has grown plainer: ${gold.riddles[1]}`
}

/** The concept straight above or below, by where the wrapped chips actually sit on screen. */
function verticalNeighbour(buttons: (HTMLElement | undefined)[], from: number, direction: 1 | -1): number | null {
  const origin = buttons[from]?.getBoundingClientRect()
  if (!origin) return null
  const centre = origin.left + origin.width / 2
  let best: { index: number; gap: number; offset: number } | null = null
  for (const [index, button] of buttons.entries()) {
    const rect = button?.getBoundingClientRect()
    if (!rect) continue
    const gap = direction === 1 ? rect.top - origin.bottom : origin.top - rect.bottom
    if (gap < -origin.height / 2) continue
    const offset = Math.abs(rect.left + rect.width / 2 - centre)
    if (!best || gap < best.gap - 1 || (Math.abs(gap - best.gap) <= 1 && offset < best.offset)) best = { index, gap, offset }
  }
  return best?.index ?? null
}

export default function IdeaLab() {
  const [discoveries, setDiscoveries] = useState<Concept[]>([])
  const [combinations, setCombinations] = useState<Record<string, string>>({})
  const [firstMixes, setFirstMixes] = useState<string[]>([])
  const [seenTools, setSeenTools] = useState<string[]>([])
  const [working, setWorking] = useState('Combining')
  // Today's riddle is read once the page is in the browser; until then there is no day to speak of
  const [daily, setDaily] = useState<DailyState | null>(null)
  // How many players have answered today's riddle, and whether this browser's own answer is among them
  const [solvers, setSolvers] = useState<number | null>(null)
  const [dailyTold, setDailyTold] = useState(false)
  // An idea another player sent by link, waiting to be kept or left
  const [gift, setGift] = useState<GiftedIdea | 'missing' | null>(null)
  // Said once at the top of the cabinet when the lab catches up and some held ideas turn out to be firsts
  const [cabinetNote, setCabinetNote] = useState('')
  const [progress, setProgress] = useState<LabProgress>(DEFAULT_PROGRESS)
  const [selectedConcepts, setSelectedConcepts] = useState<Concept[]>([])
  const [isCombining, setIsCombining] = useState(false)
  const [lastResult, setLastResult] = useState<CombinationResult | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [newConceptId, setNewConceptId] = useState<string | null>(null)
  const [letterWork, setLetterWork] = useState<number | null>(null)
  const [showIntro, setShowIntro] = useState(true)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [stickyTop, setStickyTop] = useState(64)
  const [wide, setWide] = useState(false)
  const [freshClue, setFreshClue] = useState<number | null>(null)
  const [activeConceptId, setActiveConceptId] = useState(BASE_CONCEPTS[0].id)
  const reducedMotion = useReducedMotion()
  // Read through a ref, so turning the sensory dial never re-fires a scroll or a focus move
  const { motionScale } = useSense()
  const scrollBehaviourRef = useRef<ScrollBehavior>('smooth')
  useEffect(() => {
    scrollBehaviourRef.current = motionScale ? 'smooth' : 'auto'
  }, [motionScale])
  const cancelResetRef = useRef<HTMLButtonElement>(null)
  const resetOpenerRef = useRef<HTMLElement | null>(null)
  const conceptRefs = useRef(new Map<string, HTMLButtonElement>())
  const letterHeadingRef = useRef<HTMLHeadingElement>(null)
  const shelfHeadingRef = useRef<HTMLHeadingElement>(null)
  const pendingFocus = useRef<FocusTarget | null>(null)

  // A family made whole gives one more starting idea, which sits with the sixteen
  const starters = earnedStarters(discoveries)
  const concepts = [...BASE_CONCEPTS, ...starters, ...discoveries]
  const golds = goldsFor(progress.work)
  const goldFoundIn = (list: Concept[]) =>
    golds.map(gold => list.find(c => c.name.toLowerCase() === gold.name.toLowerCase()))
  const goldFound = goldFoundIn(discoveries)
  const workComplete = (work: number) =>
    goldsFor(work).every(gold => discoveries.some(c => c.name.toLowerCase() === gold.name.toLowerCase()))
  const completedWorks = WORKS.map((_, work) => work).filter(work => work <= progress.work && workComplete(work))
  const canBeginNextWork = progress.work < WORKS.length - 1 && workComplete(progress.work)
  const firstWorkDoneIn = (list: Concept[]) =>
    goldsFor(0).every(gold => list.some(c => c.name.toLowerCase() === gold.name.toLowerCase()))
  const tools = arrivedTools(discoveries.length, firstWorkDoneIn(discoveries))
  const toolHint = nextToolHint(discoveries.length, firstWorkDoneIn(discoveries))
  // The daily riddle waits until a new player has made a few ideas; once answered it stays in view for the day
  const dailyOpen = daily !== null && (discoveries.length >= DAILY_FROM_IDEAS || daily.solved)
  // A tool the player has not picked up yet is pointed out, with a line on what it does
  const freshTool = tools.find(tool => !seenTools.includes(tool.id))
  // Tab lands on one concept only; the arrow keys move between them.
  const activeId = concepts.some(c => c.id === activeConceptId) ? activeConceptId : concepts[0].id

  /**
   * A page left open through an update mixes on its old code, which never told the lab what the player
   * reached. Back on current code, the lab is asked once about every idea held with no place among its
   * finders, a screenful at a time, and the places it gives are kept with the ideas.
   */
  const caughtUp = useRef(false)
  const catchUp = async (held: Concept[], remembered: Record<string, string>) => {
    if (caughtUp.current) return
    caughtUp.current = true
    const waiting = unclaimed(held, remembered, [...BASE_CONCEPTS, ...held, ...earnedStarters(held)], parseFirstMixes(localStorage.getItem(ASKED_KEY)))
    let firsts = false
    for (let start = 0; start < waiting.length; start += CLAIMS_PER_ASK) {
      const asking = waiting.slice(start, start + CLAIMS_PER_ASK)
      const places = await askForPlaces(asking.map(idea => idea.claim)).catch(() => null)
      // The lab cannot say just now: the rest are asked about the next time the game is opened
      if (places === null) break
      save(ASKED_KEY, [...parseFirstMixes(localStorage.getItem(ASKED_KEY)), ...asking.map(idea => idea.id)])
      if (places.size === 0) continue
      const withPlaces = (list: Concept[]) => list.map(c => (!c.found && places.has(c.name) ? { ...c, found: places.get(c.name) } : c))
      // Read back from the browser, so a reset or a discovery made while waiting is never undone
      save(STORAGE_KEY, withPlaces(parseDiscoveries(localStorage.getItem(STORAGE_KEY))))
      setDiscoveries(withPlaces)
      firsts ||= [...places.values()].some(place => findTier(place) === 'first')
    }
    if (!firsts) return
    setCabinetNote(CAUGHT_UP_NOTE)
    setAnnouncement(CAUGHT_UP_NOTE)
  }

  useEffect(() => {
    const savedDiscoveries = parseDiscoveries(localStorage.getItem(STORAGE_KEY))
    const savedCombinations = parseCombinations(localStorage.getItem(COMBINATIONS_KEY))
    const savedProgress = parseProgress(localStorage.getItem(PROGRESS_KEY))
    const savedFirstMixes = parseFirstMixes(localStorage.getItem(FIRST_MIXES_KEY))
    const savedSeenTools = parseFirstMixes(localStorage.getItem(SEEN_TOOLS_KEY))
    const savedDaily = parseDaily(localStorage.getItem(DAILY_KEY), dayKey(new Date()))
    const savedDailyTold = localStorage.getItem(DAILY_TOLD_KEY) === JSON.stringify(savedDaily.day)
    // The site header is sticky, so the phone bench has to stop just below it.
    const headerHeight = document.querySelector('header')?.getBoundingClientRect().height

    queueMicrotask(() => {
      setDiscoveries(savedDiscoveries)
      setCombinations(savedCombinations)
      setFirstMixes(savedFirstMixes)
      setSeenTools(savedSeenTools)
      setDaily(savedDaily)
      setDailyTold(savedDailyTold)
      setProgress(savedProgress)
      if (headerHeight) setStickyTop(Math.round(headerHeight))
      if (savedDiscoveries.length > 0 || Object.keys(savedCombinations).length > 0) {
        setShowIntro(false)
      }
      void catchUp(savedDiscoveries, savedCombinations)
    })
  }, [])

  useEffect(() => {
    const query = window.matchMedia(WIDE_QUERY)
    const update = () => setWide(query.matches)
    queueMicrotask(update)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  // A gift link names one idea; the lab says whether there is such an idea to give
  const askedForGift = useRef(false)
  useEffect(() => {
    const offered = giftFrom(window.location.search)
    if (!offered || askedForGift.current) return
    askedForGift.current = true
    askForGift(offered).then(found => setGift(found ?? 'missing')).catch(() => setGift('missing'))
  }, [])

  /** An answer to today's riddle joins the day's count once, however often the page is opened afterwards. */
  const countDailyAnswer = (day: string) => {
    tellDailySolved(day, riddleFor(day).pair).then((count) => {
      if (count === null) return
      setSolvers(count)
      setDailyTold(true)
      save(DAILY_TOLD_KEY, day)
    }).catch(() => {})
  }

  // Once the riddle is in view, the lab says how many players have answered it today
  const dailyDay = dailyOpen && daily ? daily.day : null
  const dailyUncounted = Boolean(daily?.solved) && !dailyTold
  const askedForSolvers = useRef<string | null>(null)
  useEffect(() => {
    if (!dailyDay || askedForSolvers.current === dailyDay) return
    askedForSolvers.current = dailyDay
    // An answer the lab never heard about, on a flaky connection say, is counted now
    if (dailyUncounted) countDailyAnswer(dailyDay)
    else askForSolvers(dailyDay).then(count => setSolvers(current => current ?? count)).catch(() => {})
  }, [dailyDay, dailyUncounted])

  // Once the cabinet sorts by family, any idea a mix or a tool made up is sorted by the shared lab, once for every player
  const askedForTraits = useRef(new Set<string>())
  const toSort = isSorting(discoveries) ? unsorted(discoveries).map(idea => idea.name).join('|') : ''
  useEffect(() => {
    const names = toSort.split('|').filter(name => name && !askedForTraits.current.has(name)).slice(0, TRAITS_PER_ASK)
    if (names.length === 0) return
    for (const name of names) askedForTraits.current.add(name)
    askForTraits(names).then((sorted) => {
      if (sorted.size === 0) return
      // The lab sorts a handful of new ideas at a time: the rest may be asked about again
      for (const name of names) if (!sorted.has(name)) askedForTraits.current.delete(name)
      const withTraits = (list: Concept[]) => list.map(idea => (sorted.has(idea.name) ? { ...idea, ...sorted.get(idea.name) } : idea))
      // Read back from the browser, so a reset or a discovery made while waiting is never undone
      const saved = parseDiscoveries(localStorage.getItem(STORAGE_KEY))
      if (saved.length === 0) return
      const updated = withTraits(saved)
      save(STORAGE_KEY, updated)
      setDiscoveries(withTraits)
      const madeWhole = newlyWhole(saved, updated)
      if (madeWhole.length > 0) setAnnouncement(madeWhole.map(wholeAnnouncement).join(' '))
    }).catch(() => {})
  }, [toSort])

  useEffect(() => {
    if (!newConceptId) return
    const timer = setTimeout(() => setNewConceptId(null), NEW_HIGHLIGHT_MS)
    return () => clearTimeout(timer)
  }, [newConceptId])

  useEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    const element = target === 'concepts'
      ? conceptRefs.current.get(activeId)
      : { letter: letterHeadingRef, shelf: shelfHeadingRef }[target].current
    if (!element) return
    pendingFocus.current = null
    element.focus({ preventScroll: true })
    element.scrollIntoView({ block: target === 'concepts' ? 'nearest' : 'start', behavior: scrollBehaviourRef.current })
  })

  const updateProgress = (next: LabProgress) => {
    setProgress(next)
    save(PROGRESS_KEY, next)
  }

  const rememberCombination = (c1: Concept, c2: Concept, resultId: string) => {
    const updated = { ...combinations, [getComboKey(c1, c2)]: resultId }
    setCombinations(updated)
    save(COMBINATIONS_KEY, updated)
  }

  const rememberFirstMix = (c1: Concept, c2: Concept) => {
    const key = getComboKey(c1, c2)
    if (firstMixes.includes(key)) return
    const updated = [...firstMixes, key]
    setFirstMixes(updated)
    save(FIRST_MIXES_KEY, updated)
  }

  /**
   * A new idea is kept at once; where the player stands among its finders arrives a moment later and is
   * added to the idea where it is saved. Nothing is lost if the shared lab cannot say.
   */
  const learnPlace = async (making: Making, made: Concept) => {
    const place = await askForPlace(making, made.name).catch(() => null)
    if (place === null) return
    const withPlace = (list: Concept[]) => list.map(c => (c.id === made.id ? { ...c, found: place } : c))
    // Read back from the browser, so a reset or a later discovery made while waiting is never undone
    const saved = parseDiscoveries(localStorage.getItem(STORAGE_KEY))
    if (!saved.some(c => c.id === made.id)) return
    save(STORAGE_KEY, withPlace(saved))
    setDiscoveries(withPlace)
    setLastResult(current => (current && current.status === 'new' && current.name === made.name ? { ...current, found: place } : current))
    const tier = findTier(place)
    setAnnouncement(`${tier && tier !== 'shared' ? `${FIND_WORDS[tier]}. ` : ''}${findSentence(place)}`)
  }

  /** Every settled combination counts as a try toward the next clue; a new gold resets the count. */
  const settle = (result: CombinationResult, allDiscoveries: Concept[]) => {
    const solved = goldFoundIn(allDiscoveries).map(Boolean)
    const { progress: next, clued } = afterCombination(progress, Boolean(result.riddle), solved)
    const hint = clued === null ? '' : clueAnnouncement(golds[clued], next.hints[clued])
    const foundNow = solved.filter(Boolean).length
    const completes = Boolean(result.riddle) && foundNow === golds.length
    const arrived = arrivedTools(allDiscoveries.length, firstWorkDoneIn(allDiscoveries)).find(tool => !tools.includes(tool))
    updateProgress(next)
    setFreshClue(clued)
    setLastResult(result)
    setAnnouncement([
      announcementFor(result),
      result.daily ?? '',
      hint,
      completes ? `${WORK_TITLES[progress.work]} is complete. A letter has been written for you.` : '',
      arrived ? `A new tool has arrived: ${arrived.name}. ${arrived.does}` : '',
      isSorting(allDiscoveries) && !isSorting(discoveries) ? 'Your cabinet now sorts your ideas into families.' : '',
      // A hand-written idea is sorted the moment it is made, so it can make a family whole on the spot
      ...newlyWhole(discoveries, allDiscoveries).map(wholeAnnouncement),
    ].filter(Boolean).join(' '))
    if (completes) {
      setLetterWork(progress.work)
      pendingFocus.current = 'letter'
    }
  }

  const handleSelectConcept = (concept: Concept) => {
    setActiveConceptId(concept.id)
    if (isCombining) return

    // A finished pair stays on show with its result; the next pick starts a new pair.
    if (selectedConcepts.length !== 1) {
      setSelectedConcepts([concept])
      setLastResult(null)
      setAnnouncement('')
      return
    }

    // A concept cannot be combined with itself; picking it again puts it back.
    if (selectedConcepts[0].id === concept.id) {
      setSelectedConcepts([])
      return
    }

    // A tool works on an idea, never on another tool: picking a second tool swaps it in.
    if (toolOf(selectedConcepts[0]) && toolOf(concept)) {
      setSelectedConcepts([concept])
      return
    }

    setSelectedConcepts([selectedConcepts[0], concept])
    combineConcepts(selectedConcepts[0], concept)
  }

  /** What mixing these two does to today's riddle, kept at once; the words are for the live region. */
  const mixForDaily = (concept1: Concept, concept2: Concept): string => {
    if (!daily || daily.solved || !dailyOpen) return ''
    const riddle = riddleFor(daily.day)
    const next = afterMix(daily, riddle, concept1.name, concept2.name)
    setDaily(next)
    save(DAILY_KEY, next)
    if (next.solved) {
      if (!dailyTold) countDailyAnswer(next.day)
      return `Today’s riddle is answered: ${riddle.answer}.`
    }
    if (dailyLevel(next) === dailyLevel(daily)) return ''
    return dailyLevel(next) === 2
      ? `Today’s riddle now names its ingredients: ${namedClue(riddle)}`
      : `Today’s riddle has grown plainer: ${riddle.plainer}`
  }

  const combineConcepts = async (concept1: Concept, concept2: Concept) => {
    // One of the two may be a tool, in which case it works on the other
    const tool = toolOf(concept1) ?? toolOf(concept2)
    const subject = toolOf(concept1) ? concept2 : concept1
    const dailyNote = tool ? '' : mixForDaily(concept1, concept2)
    // A tool's hand-written work comes before anything remembered: the third Work's golds are always made the same way
    const writtenByTool = tool ? findKnownTransform(tool.id, subject.name) : undefined
    const cachedId = combinations[getComboKey(concept1, concept2)]
    const cached = cachedId && !writtenByTool ? concepts.find(c => c.id === cachedId) : undefined
    if (cached) {
      settle({
        name: cached.name,
        emoji: cached.emoji,
        description: cached.description ?? 'You have made this one before.',
        status: 'known',
        found: cached.found,
        firstMix: firstMixes.includes(getComboKey(concept1, concept2)),
        tool,
        daily: dailyNote,
      }, discoveries)
      return
    }

    setIsCombining(true)
    setWorking(tool ? tool.doing : 'Combining')
    setAnnouncement(tool ? tool.doing : 'Combining')

    try {
      // The hand-written pairs are answered here, so they still work on a flaky connection
      const written = tool ? writtenByTool : findKnownCombination(concept1.name, concept2.name)
      const data: CombineReply = written
        ?? (tool ? await askForTransform(tool, subject.name) : await askForCombination(concept1.name, concept2.name))
      if (typeof data?.name !== 'string' || !data.name.trim()) {
        throw new Error('Combination has no name')
      }

      const name: string = data.name.trim()
      const emoji: string = typeof data.emoji === 'string' && data.emoji ? data.emoji : '🔮'
      const description: string = typeof data.description === 'string' ? data.description : ''
      const firstMix = !written && data.firstMix === true
      if (firstMix) rememberFirstMix(concept1, concept2)

      const existingConcept = concepts.find(c => c.name.toLowerCase() === name.toLowerCase())

      if (existingConcept) {
        rememberCombination(concept1, concept2, existingConcept.id)
        settle({
          name: existingConcept.name,
          emoji: existingConcept.emoji,
          description: existingConcept.description ?? description,
          status: 'known',
          found: existingConcept.found,
          firstMix,
          tool,
          daily: dailyNote,
        }, discoveries)
        return
      }

      const newConcept: Concept = {
        id: name.toLowerCase().replace(/\s+/g, '-'),
        name,
        emoji,
        description
      }
      const updatedDiscoveries = [...discoveries, newConcept]
      setDiscoveries(updatedDiscoveries)
      save(STORAGE_KEY, updatedDiscoveries)
      rememberCombination(concept1, concept2, newConcept.id)
      setNewConceptId(newConcept.id)
      const gold = golds.find(g => g.name.toLowerCase() === name.toLowerCase())
      settle({ name, emoji, description, status: 'new', riddle: gold?.riddles[0], firstMix, tool, daily: dailyNote }, updatedDiscoveries)
      // Only an idea the shared lab made has finders to count; the hand-written ones are everyone's
      if (!written) {
        const making = tool ? { tool: tool.id, concept: subject.name } : { concept1: concept1.name, concept2: concept2.name }
        void learnPlace(making, newConcept)
      }
    } catch (error) {
      // The bench already answers in its own words; a failed pair is not an error worth shouting about
      console.warn('Combination unresolved:', error)
      const unresolved: CombinationResult = {
        name: 'Mystery',
        emoji: '❓',
        description: tool
          ? 'This one is keeping its secret for now. Try another idea, or come back to it later.'
          : 'These two are keeping their secret for now. Try another pair, or come back to this one later.',
        status: 'unresolved'
      }
      setLastResult(unresolved)
      setAnnouncement(unresolved.description)
    } finally {
      setIsCombining(false)
    }
  }

  const beginNextWorkNow = () => {
    updateProgress(beginNextWork(progress))
    setLetterWork(null)
    setLastResult(null)
    setSelectedConcepts([])
    setFreshClue(null)
    setAnnouncement(BEGIN_ANNOUNCEMENTS[Math.min(progress.work + 1, WORKS.length - 1)])
    pendingFocus.current = 'shelf'
  }

  const openLetter = (work: number) => {
    setLetterWork(work)
    pendingFocus.current = 'letter'
  }

  const closeLetter = () => {
    setLetterWork(null)
    pendingFocus.current = 'concepts'
  }

  /** On a phone the page stays put when a gold is found; this brings it into view only when asked. */
  const seeFreshGold = () => {
    const card = document.getElementById(FRESH_GOLD_ID)
    card?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'center', behavior: scrollBehaviourRef.current })
  }

  const skipToRiddles = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    const heading = shelfHeadingRef.current
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: 'start', behavior: scrollBehaviourRef.current })
  }

  const moveConceptFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = concepts.findIndex(c => c.id === activeId)
    const last = concepts.length - 1
    const buttons = concepts.map(c => conceptRefs.current.get(c.id))
    const moves: Record<string, () => number | null> = {
      ArrowRight: () => Math.min(index + 1, last),
      ArrowLeft: () => Math.max(index - 1, 0),
      Home: () => 0,
      End: () => last,
      ArrowDown: () => verticalNeighbour(buttons, index, 1),
      ArrowUp: () => verticalNeighbour(buttons, index, -1),
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    const next = move()
    if (next === null) return
    setActiveConceptId(concepts[next].id)
    buttons[next]?.focus()
  }

  const closeResetConfirm = () => {
    setShowResetConfirm(false)
  }

  const confirmReset = () => {
    localStorage.removeItem(STORAGE_KEY)
    localStorage.removeItem(COMBINATIONS_KEY)
    localStorage.removeItem(PROGRESS_KEY)
    localStorage.removeItem(FIRST_MIXES_KEY)
    localStorage.removeItem(SEEN_TOOLS_KEY)
    localStorage.removeItem(DAILY_KEY)
    localStorage.removeItem(ASKED_KEY)
    setCabinetNote('')
    setDiscoveries([])
    setCombinations({})
    setFirstMixes([])
    setSeenTools([])
    setDaily(current => (current ? freshDaily(current.day) : current))
    askedForTraits.current.clear()
    setProgress(DEFAULT_PROGRESS)
    setFreshClue(null)
    setSelectedConcepts([])
    setLastResult(null)
    setLetterWork(null)
    setAnnouncement('')
    closeResetConfirm()
  }

  const handleClearSelection = () => {
    setSelectedConcepts([])
    setLastResult(null)
    setAnnouncement('')
  }

  const beginExploring = () => {
    setShowIntro(false)
    pendingFocus.current = 'concepts'
  }

  /** A gift is answered once: kept or left, the link stops offering it, so a reload does not ask again. */
  const closeGift = () => {
    setGift(null)
    const url = new URL(window.location.href)
    url.searchParams.delete(GIFT_PARAM)
    window.history.replaceState(window.history.state, '', url)
    pendingFocus.current = 'concepts'
  }

  const giftOwned = gift !== null && gift !== 'missing' && concepts.some(c => c.name.toLowerCase() === gift.name.toLowerCase())

  const keepGift = () => {
    if (!gift || gift === 'missing' || giftOwned) return
    const given = giftedConcept(gift)
    const updated = [...discoveries, given]
    setDiscoveries(updated)
    save(STORAGE_KEY, updated)
    setNewConceptId(given.id)
    setActiveConceptId(given.id)
    setShowIntro(false)
    setAnnouncement([
      `${given.name} is now in your concepts.`,
      ...newlyWhole(discoveries, updated).map(wholeAnnouncement),
    ].join(' '))
    closeGift()
  }

  const giftCard = gift && <GiftCard gift={gift} owned={giftOwned} onKeep={keepGift} onClose={closeGift} />

  if (showIntro) {
    return (
      <div className={styles.intro}>
        <div className={styles.introBody}>
          {giftCard}
          <Icon name="flask" size={48} className={styles.flask} />
          <p className={styles.introLead}>
            Seven of them are gold, each hidden behind a riddle, and the heaviest feelings are often the way there.
          </p>
          <p className={styles.introSoft}>
            No timer, no wrong answers. Clues grow plainer if you are stuck, and everything you make is kept.
          </p>
          <Go onClick={beginExploring}>Begin Exploring</Go>
        </div>
      </div>
    )
  }

  const resultIsGold = Boolean(lastResult?.riddle)
  const freshGoldIndex = resultIsGold ? golds.findIndex(g => g.name.toLowerCase() === lastResult?.name.toLowerCase()) : -1
  const answerBeat = reducedMotion ? '' : 'alchemist-gold-answer'
  const hasBench = selectedConcepts.length > 0 || lastResult !== null || isCombining
  const unsolved = golds.map((_, index) => index).filter(index => !goldFound[index])
  // The riddle that last grew plainer, or else the oldest one still hidden.
  const currentRiddle = [...unsolved].reverse().find(index => (progress.hints[index] ?? 0) > 0) ?? unsolved[0]
  const currentLevel = currentRiddle === undefined ? 0 : progress.hints[currentRiddle] ?? 0

  // A find is news once: reading an old idea again says so in the cabinet, not on the bench
  const resultTier = lastResult?.status === 'new' ? findTier(lastResult.found) : null
  const standing = lastResult && !isCombining && !resultIsGold ? standingOf(lastResult) : null
  const standingNote = standing && (
    <span className={styles.standing}>
      {standing.lead && <b>{standing.lead}. </b>}
      {standing.sentence}
    </span>
  )

  const cellTone = isCombining
    ? styles.cellCombining
    : resultIsGold
      ? `${styles.cellGold} ${reducedMotion ? '' : 'alchemist-gold-turn'}`
      : resultTier === 'first'
        ? styles.cellFirst
        : lastResult?.status === 'new'
          ? styles.cellNew
          : ''

  const resultTag = !lastResult || isCombining
    ? null
    : resultIsGold
      ? 'Gold'
      : lastResult.status === 'new' && resultTier && resultTier !== 'shared'
        ? FIND_WORDS[resultTier]
        : lastResult.status === 'new'
          ? 'New'
        : lastResult.status === 'known'
          ? 'Already yours'
          : null

  const emojiClass = (compact: boolean) => (compact ? styles.cellEmojiCompact : styles.cellEmoji)
  // A long single word is set a little smaller, so it stays whole in a narrow cell
  const nameClass = (compact: boolean, name: string) =>
    cn(styles.cellName, compact && styles.cellNameCompact, !compact && name.split(/\s+/).some(word => word.length > 9) && styles.cellNameLong)

  const renderSlot = (concept: Concept | undefined, compact: boolean) => (
    <div className={cn(styles.cell, concept && styles.cellFilled)}>
      {concept ? (
        <>
          <span className={emojiClass(compact)} aria-hidden="true">{concept.emoji}</span>
          <span className={nameClass(compact, concept.name)}>{concept.name}</span>
        </>
      ) : (
        <span className={styles.cellSoft}>Select</span>
      )}
    </div>
  )

  const renderResult = (compact: boolean) => (
    <div className={cn(styles.cell, cellTone)}>
      {isCombining ? (
        <>
          <Icon name="flask" size={compact ? 12 : 24} />
          <span className={styles.cellSoft}>{working}...</span>
        </>
      ) : lastResult ? (
        <>
          <span className={emojiClass(compact)} aria-hidden="true">{lastResult.emoji}</span>
          <span className={nameClass(compact, lastResult.name)}>{lastResult.name}</span>
          {resultTag && <span className={cn(styles.cellTag, lastResult.status === 'known' && styles.cellTagSoft)}>{resultTag}</span>}
        </>
      ) : (
        <span className={styles.cellSoft}>Result</span>
      )}
    </div>
  )

  const renderEquation = (compact: boolean) => (
    <div className={cn(styles.equation, compact ? styles.equationCompact : styles.equationWide)} aria-hidden="true">
      {renderSlot(selectedConcepts[0], compact)}
      <span className={styles.sign}>+</span>
      {renderSlot(selectedConcepts[1], compact)}
      <span className={styles.sign}>=</span>
      {renderResult(compact)}
    </div>
  )

  const clearButton = hasBench && !isCombining && (
    <QuietButton onClick={handleClearSelection}>
      <Icon name="trash" size={12} /> Clear
    </QuietButton>
  )

  const benchHint = 'Choose two concepts to combine them.'
  // A tool waiting on the bench says what it does and what it needs next
  const benchTool = selectedConcepts.length === 1 && !lastResult && !isCombining ? toolOf(selectedConcepts[0]) : undefined
  const toolHelp = benchTool && `${benchTool.does} Now pick one idea.`

  const pickTool = (tool: Tool) => {
    if (!seenTools.includes(tool.id)) {
      const updated = [...seenTools, tool.id]
      setSeenTools(updated)
      save(SEEN_TOOLS_KEY, updated)
    }
    handleSelectConcept(toolConcept(tool))
  }

  return (
    <div>
      <style>{GOLD_MOMENT_CSS}</style>
      <div className={styles.lab}>
        <div className={styles.toolbar}>
          <IconStamp
            id={RESET_BUTTON_ID}
            icon="reset"
            label="Reset all discoveries"
            disabled={isCombining}
            onClick={(event) => {
              resetOpenerRef.current = event.currentTarget
              setShowResetConfirm(true)
            }}
          />
        </div>

        {giftCard}

        {letterWork !== null && (
          <LetterScene
            ref={letterHeadingRef}
            work={letterWork}
            discoveries={discoveries}
            canBeginNextWork={letterWork === progress.work && canBeginNextWork}
            onBeginNextWork={beginNextWorkNow}
            onClose={closeLetter}
          />
        )}

        <div role="status" aria-live="polite" className="sr-only">{announcement}</div>

        <div
          className={styles.layout}
          style={{ '--bench-top': `${stickyTop + 16}px`, '--bench-room': `calc(100vh - ${stickyTop + 32}px)` } as React.CSSProperties}
        >
          <div>
            <div className={styles.panel}>
              {/* Below the wide layout the bench and the current riddle sit at the top of the concepts and stay in view while scrolling. */}
              <div className={styles.phoneBench} style={{ top: stickyTop }} data-testid="phone-bench">
                {renderEquation(true)}
                {/* A fixed height, so a result never pushes the chip the player just tapped out from under their finger. */}
                <div className={styles.benchRow}>
                  <p className={styles.benchText} aria-hidden="true">
                    {isCombining
                      ? ''
                      : resultIsGold && lastResult?.riddle
                        ? <span className={answerBeat}>Gold. It answers: <b>{lastResult.riddle}</b></span>
                        : lastResult?.description
                          ? <>{standing?.lead && <b>{standing.lead}. </b>}&ldquo;{lastResult.description}&rdquo;{standing && !standing.lead && <> {standing.sentence}</>}</>
                          : toolHelp || (!hasBench && benchHint)}
                  </p>
                  {resultIsGold && !isCombining && (
                    <QuietButton onClick={seeFreshGold} aria-label="See it on the shelf" className={styles.seeIt}>
                      See it
                    </QuietButton>
                  )}
                  {clearButton}
                </div>
                {currentRiddle !== undefined && (
                  <p className={styles.benchRiddle} aria-hidden="true">
                    <b>{CLUE_LABELS[currentLevel]}</b> {golds[currentRiddle].riddles[currentLevel]}
                  </p>
                )}
              </div>

              <div className={styles.panelBody}>
                <div className={styles.headingRow}>
                  <h2 id="idea-lab-concepts" className={styles.heading}>Your Concepts</h2>
                  <a href="#great-work-title" onClick={skipToRiddles} className={cn('sp-link', styles.skip)}>
                    Skip to the riddles
                  </a>
                </div>
                <p id="idea-lab-concepts-help" className="sr-only">
                  Arrow keys move between concepts. Enter or Space picks one; pick two to combine them.
                </p>

                {tools.length > 0 && (
                  <div className={styles.tools}>
                    <div role="group" aria-labelledby="idea-lab-tools" className={styles.toolRow}>
                      <h3 id="idea-lab-tools" className={styles.toolsHeading}>Tools</h3>
                      {tools.map(tool => {
                        const isSelected = selectedConcepts.some(c => c.id === toolConcept(tool).id)
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => pickTool(tool)}
                            aria-disabled={isCombining}
                            aria-pressed={isSelected}
                            aria-label={`${tool.name} tool`}
                            className={cn(styles.chip, styles.chipTool, isSelected && styles.chipChosen, isCombining && styles.chipBusy)}
                          >
                            {isSelected && <Icon name="done" size={12} className={styles.tick} />}
                            <span aria-hidden="true">{tool.emoji}</span>
                            <span>{tool.name}</span>
                            {tool === freshTool && <span className={styles.chipFindWord} aria-hidden="true">new</span>}
                          </button>
                        )
                      })}
                    </div>
                    {freshTool && (
                      <p className={styles.toolNote}>
                        <b>New tool: {freshTool.name}.</b> {freshTool.does} Pick it, then pick one idea.
                      </p>
                    )}
                  </div>
                )}

                <div
                  role="toolbar"
                  aria-labelledby="idea-lab-concepts"
                  aria-describedby="idea-lab-concepts-help"
                  onKeyDown={moveConceptFocus}
                  className={styles.concepts}
                >
                  {concepts.map(concept => {
                    const isSelected = selectedConcepts.some(c => c.id === concept.id)
                    const gold = !concept.isBase && isGolden(concept.name, progress.work)
                    const tier = findTier(concept.found)
                    const findWord = tier === 'first' ? 'first' : tier === 'early' ? 'early' : null

                    return (
                      <button
                        key={concept.id}
                        ref={element => {
                          if (!element) return
                          conceptRefs.current.set(concept.id, element)
                          return () => { conceptRefs.current.delete(concept.id) }
                        }}
                        type="button"
                        tabIndex={concept.id === activeId ? 0 : -1}
                        onClick={() => handleSelectConcept(concept)}
                        aria-disabled={isCombining}
                        className={cn(
                          styles.chip,
                          !concept.isBase && styles.chipFound,
                          gold && styles.chipGold,
                          tier === 'first' && styles.chipFirst,
                          isSelected && styles.chipChosen,
                          concept.id === newConceptId && styles.chipNew,
                          isCombining && styles.chipBusy,
                        )}
                        aria-label={concept.name}
                        aria-pressed={isSelected}
                      >
                        {isSelected && <Icon name="done" size={12} className={styles.tick} />}
                        <span aria-hidden="true">{concept.emoji}</span>
                        <span>{concept.name}</span>
                        {gold && <span className={styles.chipGoldWord} aria-hidden="true">gold</span>}
                        {findWord && <span className={cn(styles.chipFindWord, tier === 'early' && styles.chipEarlyWord)} aria-hidden="true">{findWord}</span>}
                      </button>
                    )
                  })}
                </div>
                {toolHint && <p className={styles.toolHint}>{toolHint}</p>}
              </div>
            </div>

            <IdeaCabinet
              discoveries={discoveries}
              combinations={combinations}
              concepts={concepts}
              wide={wide}
              note={cabinetNote}
            />

            {/* The map of what everyone has made arrives with the families it is drawn by */}
            {isSorting(discoveries) && <WorldMap discoveries={discoveries} />}
          </div>

          {/* In the wide layout this column keeps the bench and the riddles beside whatever concept the player is looking at. */}
          <div className={styles.side}>
            <div className={cn(styles.panel, styles.wideBench)}>
              {renderEquation(false)}
              <div className={styles.wideText} aria-hidden="true">
                {lastResult?.description && !isCombining && <p>&ldquo;{lastResult.description}&rdquo;</p>}
                {standingNote && <p>{standingNote}</p>}
                {resultIsGold && lastResult?.riddle && (
                  <p className={answerBeat}>
                    <b>Gold.</b> It answers: <b>{lastResult.riddle}</b>
                  </p>
                )}
                {toolHelp && <p className={styles.cellSoft}>{toolHelp}</p>}
                {!hasBench && <p className={styles.cellSoft}>{benchHint}</p>}
              </div>
              <div className={styles.mixRow}>{clearButton}</div>
            </div>

            <div
              className={styles.shelfScroll}
              role={wide ? 'region' : undefined}
              aria-label={wide ? 'Riddles' : undefined}
              tabIndex={wide ? 0 : undefined}
              data-shelf-scroll
            >
              {daily && dailyOpen && (
                <DailyRiddle riddle={riddleFor(daily.day)} state={daily} company={companySentence(solvers, daily.solved && dailyTold)} />
              )}
              <GoldShelf
                ref={shelfHeadingRef}
                work={progress.work}
                hints={progress.hints}
                freshClue={freshClue}
                freshGold={freshGoldIndex >= 0 ? freshGoldIndex : null}
                reducedMotion={reducedMotion}
                found={goldFound}
                completedWorks={completedWorks}
                canBeginNextWork={canBeginNextWork}
                onReadLetter={openLetter}
                onBeginNextWork={beginNextWorkNow}
              />
            </div>
          </div>
        </div>
      </div>

      {showResetConfirm && (
        <NoteDialog
          title="Reset all discoveries?"
          description="This will erase all your discovered concepts, golds and letters included. Your starting concepts will remain."
          size="small"
          onClose={closeResetConfirm}
          initialFocusRef={cancelResetRef}
          returnFocusRef={resetOpenerRef}
          actions={
            <>
              <Stamp ref={cancelResetRef} onClick={closeResetConfirm}>
                Cancel
              </Stamp>
              <Stamp onClick={confirmReset} className="sp-stamp--careful">
                Reset
              </Stamp>
            </>
          }
        />
      )}
    </div>
  )
}
