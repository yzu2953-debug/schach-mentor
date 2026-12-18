// One Glicko-1 period per new rated attempt. Puzzle strength and RD come from
// the local Lichess snapshot. These settings are local, not Chess.com constants.
// Reference: https://www.glicko.net/glicko/glicko.pdf
const Q = Math.LN10 / 400
const DAY_MS = 86400000
const RD_FLOOR = 40
const RD_CEILING = 200
const DAILY_VARIANCE = 8 ** 2
const BAND = 60
const bounded = value => Math.max(100, Math.min(5000, value))

export function initialRating() {
  return {r: 1350, rd: 125, last: 0, offset: 0, n: 0, wins: 0, anchor: null}
}

export function updateRating(rating, puzzle, won, now = Date.now()) {
  const {r, rd, last, n, wins} = rating
  if (typeof won !== 'boolean' || !Number.isFinite(now) || now < 0 ||
      !Number.isFinite(puzzle.rating) || !Number.isFinite(puzzle.rd) || puzzle.rd < 0) {
    throw new TypeError('Invalid rated attempt')
  }
  const elapsedDays = n ? Math.max(0, now - last) / DAY_MS : 0
  const priorVariance = Math.min(RD_CEILING ** 2, rd ** 2 + DAILY_VARIANCE * elapsedDays)
  const g = 1 / Math.sqrt(1 + 3 * (Q * puzzle.rd / Math.PI) ** 2)
  const expected = 1 / (1 + 10 ** (g * (puzzle.rating - r) / 400))
  const variance = 1 / (1 / priorVariance + (Q * g) ** 2 * expected * (1 - expected))
  const change = Q * g * variance * (Number(won) - expected)
  return {
    ...rating, r: bounded(r + change), rd: Math.max(RD_FLOOR, Math.sqrt(variance)),
    last: Math.max(now, last), n: n + 1, wins: wins + Number(won)
  }
}

export function displayRating(rating) {
  return Math.round(bounded(rating.r + rating.offset))
}

export function calibrate(rating, value) {
  if (value === null) return {...rating, offset: 0, anchor: null}
  if (!Number.isInteger(value) || value < 100 || value > 5000) {
    throw new RangeError('Expected an integer rating from 100 to 5000')
  }
  // Match a personal reference at this point in time. Keep all future skill
  // updates and puzzle selection on the same underlying scale as before.
  return {...rating, offset: value - rating.r, anchor: {value, n: rating.n}}
}

export function pickPuzzle(bank, seen, rating, difficulty, random = Math.random) {
  const target = rating.r - (difficulty === 'extra' ? 0 : difficulty === 'hard' ? 90 : 180)
  let nearest = Infinity
  const candidates = []
  for (const puzzle of bank) {
    if (seen.has(puzzle.id)) continue
    const distance = Math.abs(puzzle.rating - target)
    if (distance <= BAND) candidates.push(puzzle)
    if (distance < nearest) nearest = distance
  }
  if (nearest === Infinity) return null
  if (!candidates.length) {
    // At a sparse edge or after exhausting this band, sample near the closest
    // remaining difficulty, instead of reusing a previously seen position.
    for (const puzzle of bank) {
      if (!seen.has(puzzle.id) && Math.abs(puzzle.rating - target) <= nearest + BAND) {
        candidates.push(puzzle)
      }
    }
  }
  return candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))]
}
