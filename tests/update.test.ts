import { expect, it } from 'vitest'
import { shouldReopen } from '../src/lib/update'

const NOW = 1_800_000_000_000

it('reopens the app the first time a file is missing', () => {
  expect(shouldReopen(0, NOW)).toBe(true)
})
it('does not go round and round when that did not help', () => {
  expect(shouldReopen(NOW - 5_000, NOW)).toBe(false)
})
it('is ready for the next update later on', () => {
  expect(shouldReopen(NOW - 3_600_000, NOW)).toBe(true)
})
