/** Replies are one to three spoken sentences; anything longer is not ours. */
export const MAX_TTS_TEXT_LENGTH = 500
export const MAX_THINKER_ID_LENGTH = 64

export const TTS_PER_CLIENT = { max: 10, windowMs: 60_000 }

/** Characters of speech one server instance will buy in a UTC day. */
export const TTS_DAILY_CHARACTER_BUDGET = 40_000

/**
 * A ceiling on characters spent per UTC day, kept in this server instance's
 * memory. Instances do not share it, so the true ceiling is this budget times
 * the number of live instances: it bounds a runaway, it is not an exact meter.
 */
export function createDailyBudget(limit: number) {
  let day = ''
  let spent = 0

  /** Takes `amount` from today's budget, or returns false and takes nothing when it would not fit. */
  return function spend(amount: number, now = Date.now()): boolean {
    const today = new Date(now).toISOString().slice(0, 10)
    if (today !== day) {
      day = today
      spent = 0
    }
    if (spent + amount > limit) return false
    spent += amount
    return true
  }
}
