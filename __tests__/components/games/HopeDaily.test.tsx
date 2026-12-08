import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { vi } from 'vitest'

const mockFetch = vi.fn()
global.fetch = mockFetch

const mockLocalStorage = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value }),
    removeItem: vi.fn((key: string) => { delete store[key] }),
    clear: vi.fn(() => { store = {} }),
  }
})()
Object.defineProperty(window, 'localStorage', { value: mockLocalStorage })

import HopeDaily from '@/components/games/HopeDaily'

const PUZZLE = {
  category: 'Energy',
  wordLength: 5,
  clue: 'Power from our nearest star',
  story: [
    [{ text: 'The first practical silicon ' }, { text: '', word: true }, { text: ' cell was ' }],
    [{ text: 'demonstrated at Bell Labs in 1954; ' }],
    [{ text: 'panels now power homes, satellites and whole towns.' }],
  ],
}

const respond = (json: unknown) => ({ ok: true, status: 200, json: async () => json })
const today = () => new Date().toISOString().slice(0, 10)

describe('HopeDaily', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    mockLocalStorage.clear()
    mockFetch.mockResolvedValueOnce(respond(PUZZLE))
  })

  it('opens on the first part of the story with the word left out, and the rest still folded', async () => {
    render(<HopeDaily />)
    expect(await screen.findByText('The first practical silicon')).toBeInTheDocument()
    expect(screen.getByText('(missing word)')).toBeInTheDocument()
    expect(screen.queryByText(/Bell Labs/)).not.toBeInTheDocument()
    expect(screen.getByText('More of the story is still folded.')).toBeInTheDocument()
    expect(screen.queryByText(/nearest star/)).not.toBeInTheDocument()
  })

  it('unfolds the story, then the clue, without any guess', async () => {
    render(<HopeDaily />)
    fireEvent.click(await screen.findByRole('button', { name: 'Read on' }))
    expect(screen.getByText(/Bell Labs/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('The story unfolds a little more.')

    fireEvent.click(screen.getByRole('button', { name: 'Read on' }))
    expect(screen.getByText(/nearest star/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('The clue is now showing.')
  })

  it('sends a typed guess and says how it went in plain words', async () => {
    mockFetch.mockResolvedValueOnce(respond({ isCorrect: false, inPlace: [[0, 'S']] }))
    mockFetch.mockResolvedValueOnce(respond({ commentary: 'Sunny thought.' }))

    render(<HopeDaily />)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Your guess' }), { target: { value: 'sh1ne' } })
    expect(screen.getByRole('textbox', { name: 'Your guess' })).toHaveValue('SHNE')
    fireEvent.change(screen.getByRole('textbox', { name: 'Your guess' }), { target: { value: 'shine' } })
    fireEvent.submit(screen.getByRole('textbox', { name: 'Your guess' }).closest('form')!)

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('SHINE is not today’s word. Letter 1 is S. The story unfolds a little more.')
    )
    expect(mockFetch).toHaveBeenCalledWith('/api/hope-daily', expect.objectContaining({ method: 'POST' }))
    expect(await screen.findByText('Sunny thought.')).toBeInTheDocument()
  })

  it('explains a short guess without sending it', async () => {
    render(<HopeDaily />)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Your guess' }), { target: { value: 'sun' } })
    fireEvent.submit(screen.getByRole('textbox', { name: 'Your guess' }).closest('form')!)

    expect(screen.getByRole('status')).toHaveTextContent('Today’s word has 5 letters.')
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('never takes keys typed while focus is elsewhere on the page', async () => {
    render(<HopeDaily />)
    const input = await screen.findByRole('textbox', { name: 'Your guess' })
    fireEvent.keyDown(document.body, { key: 's' })
    fireEvent.keyDown(document.body, { key: 'Enter' })
    expect(input).toHaveValue('')
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('keeps a player’s place from the earlier letter-grid version of the game', async () => {
    mockLocalStorage.setItem('hope-daily-state', JSON.stringify({
      date: today(),
      guesses: [['S', 'H', 'I', 'N', 'E'].map((letter, i) => ({ letter, state: i === 0 ? 'correct' : 'absent' }))],
      gameState: 'playing',
      revealedData: null,
      hintsUsed: 0,
    }))

    render(<HopeDaily />)
    expect(await screen.findByText('SHINE')).toBeInTheDocument()
    expect(screen.getByText('Known so far: letter 1 is S.')).toBeInTheDocument()
    expect(screen.getByText(/Bell Labs/)).toBeInTheDocument()
  })
})

/** The page draws the day's story on the server and hands it over, so it can be read before the puzzle request answers. */
describe('HopeDaily, opened on the story the server drew', () => {
  const OTHER = {
    category: 'Nature',
    wordLength: 6,
    clue: 'A playful swimmer',
    story: [[{ text: 'Sea otters returned to ' }, { text: '', word: true }], [{ text: ' the bay after a century away.' }]],
  }
  const guessBox = () => screen.getByLabelText('Your guess')

  beforeEach(() => {
    mockFetch.mockReset()
    mockLocalStorage.clear()
  })

  it('shows the story at once, while the puzzle request is still out, and holds the controls back unseen', () => {
    mockFetch.mockReturnValueOnce(new Promise(() => {}))

    render(<HopeDaily opening={PUZZLE} />)
    expect(screen.getByTestId('story')).toHaveTextContent('The first practical silicon')
    expect(screen.getByText('Name the missing word, or just read on. Every step unfolds a little more.')).toBeInTheDocument()
    expect(screen.queryByText(/Unfolding today/)).not.toBeInTheDocument()
    expect(guessBox()).not.toBeVisible()
    // A hidden button has no accessible name to find it by, which is the point: it is found by its words instead
    expect(screen.queryByRole('button', { name: 'Read on' })).not.toBeInTheDocument()
    expect(screen.getByText('Read on')).not.toBeVisible()
  })

  it('keeps the very same story on the page when the request brings the same puzzle, and the controls arrive', async () => {
    mockFetch.mockResolvedValueOnce(respond(PUZZLE))

    render(<HopeDaily opening={PUZZLE} />)
    const drawn = screen.getByTestId('story')
    await waitFor(() => expect(guessBox()).toBeVisible())
    expect(screen.getByTestId('story')).toBe(drawn)
    expect(screen.getByRole('button', { name: 'Read on' })).toBeVisible()
  })

  it('plays the puzzle the request brings, not the one it was drawn with', async () => {
    mockFetch.mockResolvedValueOnce(respond(OTHER))

    render(<HopeDaily opening={PUZZLE} />)
    await waitFor(() => expect(guessBox()).toBeVisible())
    expect(screen.getByTestId('story')).toHaveTextContent('Sea otters returned to')
    expect(screen.queryByText('The first practical silicon')).not.toBeInTheDocument()
    expect(screen.getByText('6 letters. No limit on guesses.')).toBeInTheDocument()
  })

  it('brings a saved place back only once the request has answered', async () => {
    mockLocalStorage.setItem('hope-daily-state', JSON.stringify({
      version: 2, date: today(), guesses: ['SHINE'], known: [[0, 'S']], unfolded: 2, status: 'playing', reveal: null,
    }))
    mockFetch.mockResolvedValueOnce(respond(PUZZLE))

    render(<HopeDaily opening={PUZZLE} />)
    expect(screen.queryByText(/Bell Labs/)).not.toBeInTheDocument()
    expect(await screen.findByText('SHINE')).toBeInTheDocument()
    expect(screen.getByText(/Bell Labs/)).toBeInTheDocument()
  })

  it('still offers the calm retry when the request fails, and the retry brings the game', async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
    mockFetch.mockResolvedValueOnce(respond(PUZZLE))

    render(<HopeDaily opening={PUZZLE} />)
    expect(await screen.findByText("Today's good news is taking a moment to arrive.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(guessBox()).toBeVisible())
  })
})
