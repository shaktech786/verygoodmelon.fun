'use client'

import { useEffect, useRef, useState } from 'react'
import { Note } from '@/components/seedpress/Note'
import { QuietButton } from '@/components/seedpress/QuietButton'
import { Stamp } from '@/components/seedpress/Stamp'

/** How long a page waits between asking whether a newer build is live. */
export const CHECK_EVERY_MS = 15 * 60 * 1000

export const FRESH_PAGE_WORDS = 'This page has been updated since you opened it. Reload when you are ready. What this browser has saved stays.'

async function askForLiveBuild(): Promise<string> {
  const response = await fetch('/api/version', { cache: 'no-store' })
  if (!response.ok) return ''
  const { build }: { build?: unknown } = await response.json()
  return typeof build === 'string' ? build : ''
}

/**
 * A page left open for hours or days keeps running the code it was opened with, so it misses every
 * update made since. When such a page comes back into view it asks which build is live, and if that is
 * no longer its own it says so once, calmly, and offers a reload. It never reloads by itself: a game in
 * progress is the player's to finish first.
 *
 * `build` is the build this page was rendered with; empty switches the check off.
 */
export function FreshPageNotice({ build }: { build: string }) {
  const [stale, setStale] = useState(false)
  // Once the page is known to be stale, or the player has put the note away, it stops asking
  const settled = useRef(false)

  useEffect(() => {
    if (!build) return
    let lastAsked = Date.now()
    const check = () => {
      if (settled.current || document.visibilityState !== 'visible' || Date.now() - lastAsked < CHECK_EVERY_MS) return
      lastAsked = Date.now()
      askForLiveBuild().then((live) => {
        if (!live || live === build || settled.current) return
        settled.current = true
        setStale(true)
      }).catch(() => {})
    }
    // Coming back to the tab is when an old page is most likely to be old; the timer covers a tab that never left view
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('online', check)
    const timer = setInterval(check, CHECK_EVERY_MS)
    return () => {
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('online', check)
      clearInterval(timer)
    }
  }, [build])

  const putAway = () => {
    settled.current = true
    setStale(false)
    // The button that held focus is gone; reading carries on from the top of the page's content
    const main = document.getElementById('main-content')
    main?.setAttribute('tabindex', '-1')
    main?.focus({ preventScroll: true })
  }

  if (!build) return null

  return (
    <>
      <p role="status" className="sr-only">{stale ? FRESH_PAGE_WORDS : ''}</p>
      {stale && (
        <aside aria-label="Site update" className="sp-shop pt-4">
          <Note>
            <p className="m-0">{FRESH_PAGE_WORDS}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Stamp onClick={() => window.location.reload()}>Reload</Stamp>
              <QuietButton onClick={putAway}>Not now</QuietButton>
            </div>
          </Note>
        </aside>
      )}
    </>
  )
}
