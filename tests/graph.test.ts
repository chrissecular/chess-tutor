import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { lead, WinGraph } from '../src/components/WinGraph'
import type { Analysis, Color, MoveClass, MoveReview } from '../src/lib/types'

const move = (ply: number, cls: MoveClass) => ({ ply, color: ply % 2 ? 'b' : 'w', cls, san: 'e4' }) as MoveReview

/** White is winning, then blunders, and Black is. */
const analysis = {
  curve: [50, 80, 80, 10, 10],
  moves: [move(0, 'best'), move(1, 'mistake'), move(2, 'blunder'), move(3, 'inaccuracy')],
} as Analysis

const draw = (me: Color, ply = 0) =>
  renderToStaticMarkup(createElement(WinGraph, { analysis, me, ply, onSeek: () => {} }))
/** How far up the graph your colour reaches at each position, 0 to 100. */
const filled = (html: string) =>
  [...html.match(/<path d="([^"]+)"/)![1].matchAll(/[ML][\d.]+ ([\d.]+)/g)].slice(0, analysis.curve.length).map((m) => (200 - +m[1]) / 2)

describe('who’s winning graph', () => {
  it('names whoever is ahead by the colour of their pieces', () => {
    expect(lead(72.4)).toBe('White 72%')
    expect(lead(28)).toBe('Black 72%')
    expect(lead(50.3)).toBe('Even')
    expect(lead(0)).toBe('Black 100%')
  })

  it('fills from the bottom with your share, whichever side you played', () => {
    expect(draw('w')).toContain('data-me="w"')
    expect(filled(draw('w'))).toEqual([50, 80, 80, 10, 10])
    expect(draw('b')).toContain('data-me="b"')
    expect(filled(draw('b'))).toEqual([50, 20, 20, 90, 90])
  })

  it('says the same thing out loud for both sides', () => {
    expect(draw('w', 3)).toContain('Move 2, Black 90%, you’re White')
    expect(draw('b', 3)).toContain('Move 2, Black 90%, you’re Black')
  })

  it('marks only your own mistakes and blunders', () => {
    const marks = (html: string) => [...html.matchAll(/data-cls="(\w+)"/g)].map((m) => m[1])
    expect(marks(draw('w'))).toEqual(['blunder'])
    expect(marks(draw('b'))).toEqual(['mistake'])
  })
})
