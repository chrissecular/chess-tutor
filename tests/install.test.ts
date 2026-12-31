import { describe, expect, it } from 'vitest'
import { browserFrom } from '../src/lib/install'

const iPhone = (rest: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${rest}`
const safari = (version: string) => iPhone(`Version/${version} Mobile/15E148 Safari/604.1`)
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15'
const android = (build: string, rest = '') =>
  `Mozilla/5.0 (Linux; Android 10; ${build}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36${rest}`

describe('which Home Screen steps to show', () => {
  it.each([
    ['iPhone, iOS 27', safari('27.1'), 5, 'safari-menu'],
    ['iPhone, a later iOS', safari('28.0'), 5, 'safari-menu'],
    ['iPhone, iOS 26', safari('26.0'), 5, 'safari-more'],
    ['iPhone, iOS 18', safari('18.6'), 5, 'safari'],
    ['iPad, which says it is a Mac', mac, 5, 'safari-ipad'],
    ['Chrome on iPhone', iPhone('CriOS/148.0.0.0 Mobile/15E148 Safari/604.1'), 5, 'chrome-ios'],
    ['Firefox on iPhone', iPhone('FxiOS/148.0 Mobile/15E148 Safari/605.1.15'), 5, 'other-ios'],
    ['inside Instagram on iPhone', iPhone('Mobile/15E148 Instagram 400.0.0.0'), 5, 'in-app-ios'],
    ['inside an app that does not say its name', iPhone('Mobile/15E148'), 5, 'in-app-ios'],
    ['Chrome on Android', android('K'), 5, 'android'],
    ['inside an app on Android', android('Pixel 9; wv', ' [FB_IAB/FB4A;FBAV/500.0]'), 5, 'in-app-android'],
    ['a Mac', mac, 0, null],
    ['a Windows PC with a touchscreen', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/148.0.0.0 Safari/537.36', 10, null],
  ])('%s', (_, ua, touchPoints, expected) => {
    expect(browserFrom(ua, touchPoints)).toBe(expected)
  })
})
