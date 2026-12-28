'use client'

import { useEffect, useImperativeHandle, useRef, type ReactNode, type Ref } from 'react'
import { useRoomToType } from '@/lib/hooks/useRoomToType'
import { cn } from '@/lib/utils/cn'

interface StickyTrayProps {
  children: ReactNode
  className?: string
  /** False while there is nothing yet worth keeping on screen; the tray then sits in place like any row. */
  pinned?: boolean
  ref?: Ref<HTMLDivElement>
}

/**
 * A game's in-play controls: the view's one Go and at most one Stamp. It sits in place when there
 * is room and otherwise rests on the bottom edge of the screen, so the next step is always one tap
 * away on a phone without the game scrolling inside a box of its own. With a phone’s keyboard open it
 * makes room for the words being typed.
 */
export function StickyTray({ children, className, pinned = true, ref }: StickyTrayProps) {
  const tray = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => tray.current as HTMLDivElement)
  useRoomToType(tray, pinned)
  // Its height is the room the page keeps clear below anything scrolled into view (app/globals.css)
  useEffect(() => {
    const row = tray.current
    if (!pinned || !row) return
    const root = document.documentElement
    const observer = new ResizeObserver(() => root.style.setProperty('--tray-room', `${row.offsetHeight + 12}px`))
    observer.observe(row, { box: 'border-box' })
    return () => {
      observer.disconnect()
      root.style.removeProperty('--tray-room')
    }
  }, [pinned])
  return (
    <div ref={tray} data-sticky-action-bar className={cn('sp-tray', pinned && 'is-pinned', className)}>
      {children}
    </div>
  )
}
