import { expect, it, vi } from 'vitest'

vi.stubGlobal('location', { hash: '' })
const { href, parse } = await import('../src/router')

it('reads an address back as the room it was made for', () => {
  expect(parse(href.game('12/3', 34))).toMatchObject({ room: 'review', id: '12/3', sub: '34', today: false })
  expect(parse(href.today)).toMatchObject({ room: 'today', today: false })
  expect(parse('')).toMatchObject({ room: 'title' })
})

it('opens a won game where it was last yours, or any game from any move', () => {
  expect(parse(href.won)).toMatchObject({ room: 'won' })
  const own = parse(href.finish('12/3'))
  expect(own).toMatchObject({ room: 'finish', id: '12/3', today: false })
  expect(own.sub).toBeUndefined()
  expect(parse(href.finish('123', 0))).toMatchObject({ room: 'finish', id: '123', sub: '0' })
  const bonus = parse(href.round(href.finish('123')))
  expect(bonus).toMatchObject({ room: 'finish', id: '123', today: true })
  expect(bonus.sub).toBeUndefined()
})

it('marks a round of today without changing what it opens', () => {
  expect(parse(href.round(href.game('123', 34)))).toMatchObject({ room: 'review', id: '123', sub: '34', today: true })
  expect(parse(href.round(href.opening('french', 'exchange')))).toMatchObject({ room: 'lesson', id: 'french', sub: 'exchange', today: true })
  const deck = parse(href.round(href.rematch()))
  expect(deck).toMatchObject({ room: 'rematch', today: true })
  expect(deck.id).toBeUndefined()
})
