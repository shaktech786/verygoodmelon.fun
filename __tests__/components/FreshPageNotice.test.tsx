import { render, screen, fireEvent, act } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest'
import { CHECK_EVERY_MS, FRESH_PAGE_WORDS, FreshPageNotice } from '@/components/FreshPageNotice'
import { readsAsCounter } from '../e2e/helpers/counters'

const mockFetch = vi.fn()

const liveIs = (build: string) => mockFetch.mockResolvedValue({ ok: true, json: async () => ({ build }) })
const setVisible = (visible: boolean) =>
  Object.defineProperty(document, 'visibilityState', { value: visible ? 'visible' : 'hidden', configurable: true })

/** The player comes back to the tab after a while away. */
async function comeBack(after = CHECK_EVERY_MS + 1000) {
  await act(async () => {
    vi.advanceTimersByTime(0)
    vi.setSystemTime(Date.now() + after)
    fireEvent(document, new Event('visibilitychange'))
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('the note on a page that has been open through an update', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    global.fetch = mockFetch
    mockFetch.mockReset()
    setVisible(true)
    document.body.innerHTML = '<main id="main-content"></main>'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders nothing and never asks where there is no build to compare', async () => {
    const { container } = render(<FreshPageNotice build="" />)
    await comeBack()
    expect(container).toBeEmptyDOMElement()
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('stays quiet on a fresh page, and does not ask on every glance', async () => {
    liveIs('build-1')
    render(<FreshPageNotice build="build-1" />)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    await comeBack(60 * 1000)
    expect(mockFetch).not.toHaveBeenCalled()
    await comeBack()
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(mockFetch).toHaveBeenCalledWith('/api/version', { cache: 'no-store' })
    await comeBack(60 * 1000)
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('does not ask while the tab is hidden', async () => {
    liveIs('build-2')
    render(<FreshPageNotice build="build-1" />)
    setVisible(false)
    await comeBack()
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('says once that a newer version is live, offers a reload, and stops asking', async () => {
    liveIs('build-2')
    render(<FreshPageNotice build="build-1" />)
    await comeBack()
    expect(screen.getByRole('status')).toHaveTextContent(FRESH_PAGE_WORDS)
    const note = screen.getByRole('complementary', { name: 'Site update' })
    expect(note).toHaveTextContent(FRESH_PAGE_WORDS)
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(readsAsCounter(FRESH_PAGE_WORDS)).toBe(false)
    await comeBack()
    await comeBack()
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('can be put away, hands focus to the page, and does not come back', async () => {
    liveIs('build-2')
    render(<FreshPageNotice build="build-1" />)
    await comeBack()
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(document.getElementById('main-content')).toHaveFocus()
    await comeBack()
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('stays quiet when the check fails or the answer names no build', async () => {
    mockFetch.mockRejectedValueOnce(new Error('offline'))
    render(<FreshPageNotice build="build-1" />)
    await comeBack()
    mockFetch.mockResolvedValueOnce({ ok: false, json: async () => ({}) })
    await comeBack()
    liveIs('')
    await comeBack()
    expect(mockFetch).toHaveBeenCalledTimes(3)
    expect(screen.queryByRole('complementary')).toBeNull()
  })

  it('a tab that never leaves view is checked by the clock', async () => {
    liveIs('build-2')
    render(<FreshPageNotice build="build-1" />)
    await act(async () => {
      vi.advanceTimersByTime(CHECK_EVERY_MS + 1000)
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByRole('complementary', { name: 'Site update' })).toBeInTheDocument()
  })
})
