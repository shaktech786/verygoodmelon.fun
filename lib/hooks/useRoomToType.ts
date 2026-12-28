import { useEffect, type RefObject } from 'react'

const GAP = 8
/** A visible page this short is taken to have the phone's keyboard over the rest of it. */
const KEYBOARD_ROOM = 500

function isTextField(element: Element | null): element is HTMLInputElement | HTMLTextAreaElement {
  return element instanceof HTMLTextAreaElement || (element instanceof HTMLInputElement && ['text', 'search', 'email'].includes(element.type))
}

/**
 * Keeps what is being written, and the button row that sends it, in what an on-screen keyboard leaves of the page.
 * When field and row fit there together the page moves until both show. When they are too far apart, the field is
 * placed clear of the row resting on the bottom edge. The visual viewport is measured, because on some phones the
 * keyboard covers the page without the page itself getting any shorter.
 */
export function useRoomToType(row: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!active || !viewport || !window.matchMedia('(pointer: coarse)').matches) return

    const makeRoom = () => {
      const field = document.activeElement
      const end = row.current
      if (!end || !isTextField(field) || !end.closest('.sp-stage')?.contains(field)) return

      const pinned = getComputedStyle(end).position === 'sticky'
      const inPlace = end.style.position
      // A row resting on the bottom edge is measured where it belongs on the page
      if (pinned) end.style.position = 'static'
      const rowBottom = end.getBoundingClientRect().bottom
      const box = field.getBoundingClientRect()
      end.style.position = inPlace

      const top = viewport.offsetTop + GAP
      const bottom = viewport.offsetTop + viewport.height
      const together = rowBottom >= box.bottom && rowBottom - box.top <= bottom - top
      // Safari drops the part of a pixel it is asked to scroll, so distances are rounded up
      const last = together ? rowBottom : box.bottom + GAP + (pinned ? end.offsetHeight : 0)
      if (last > bottom) window.scrollBy({ top: Math.ceil(last - bottom), behavior: 'instant' })
      else if (box.top < top) window.scrollBy({ top: box.top - top, behavior: 'instant' })
    }

    let frame = 0
    const whileTyping = () => {
      if (viewport.height > KEYBOARD_ROOM) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(makeRoom)
    }
    viewport.addEventListener('resize', whileTyping)
    document.addEventListener('focusin', whileTyping)
    document.addEventListener('input', whileTyping)
    return () => {
      cancelAnimationFrame(frame)
      viewport.removeEventListener('resize', whileTyping)
      document.removeEventListener('focusin', whileTyping)
      document.removeEventListener('input', whileTyping)
    }
  }, [row, active])
}
