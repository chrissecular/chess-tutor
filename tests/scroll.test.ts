import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** Swiped sideways on purpose. Anything else that scrolls only goes up and down. */
const SIDEWAYS = ['.pages', '.combo', '.segments, .line-tabs']

/** Each rule's own declarations, without those of the rules nested inside it. */
function rules(css: string) {
  const open: { selector: string; body: string }[] = []
  const done: { selector: string; body: string }[] = []
  let text = ''
  for (const c of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (c === '{') {
      open.push({ selector: text.trim(), body: '' })
      text = ''
    } else if (c === '}') {
      const rule = open.pop()!
      done.push({ ...rule, body: rule.body + text })
      text = ''
    } else {
      text += c
      if (c === ';') {
        if (open.length) open.at(-1)!.body += text
        text = ''
      }
    }
  }
  return done
}

/** What `overflow` works out to. A direction left alone scrolls too, once the other one does. */
function overflow(body: string) {
  let x = 'visible'
  let y = 'visible'
  for (const [, prop, value] of body.matchAll(/(?:^|[;\s])(overflow(?:-[xy])?)\s*:\s*([^;]+)/g)) {
    const [first, second = first] = value.trim().split(/\s+/)
    if (prop !== 'overflow-y') x = first
    if (prop !== 'overflow-x') y = second
  }
  const scrolls = (v: string) => v === 'auto' || v === 'scroll'
  return { sideways: scrolls(x) || (x === 'visible' && scrolls(y)), down: scrolls(y) }
}

describe('scrolling', () => {
  const all = globSync('src/**/*.css').flatMap((file) => rules(readFileSync(file, 'utf8')).map((r) => ({ file, ...r })))

  it('knows that scrolling down allows scrolling sideways', () => {
    expect(overflow('overflow-y: auto;')).toEqual({ sideways: true, down: true })
    expect(overflow('overflow: auto;')).toEqual({ sideways: true, down: true })
    expect(overflow('overflow: hidden auto;')).toEqual({ sideways: false, down: true })
    expect(overflow('overflow: auto hidden;')).toEqual({ sideways: true, down: false })
    expect(overflow('text-overflow: ellipsis; overflow: hidden;')).toEqual({ sideways: false, down: false })
  })

  it('only goes sideways where it is meant to', () => {
    const scrolling = all.filter((r) => overflow(r.body).down)
    expect(scrolling.length).toBeGreaterThan(3)
    const stray = all
      .filter((r) => overflow(r.body).sideways && !SIDEWAYS.includes(r.selector.replace(/^& /, '')))
      .map((r) => `${r.file}: ${r.selector}`)
    expect(stray).toEqual([])
  })
})
