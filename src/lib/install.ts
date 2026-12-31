import { create } from 'zustand'

/** Each browser hides "Add to Home Screen" somewhere else, so each gets its own steps. */
export type Browser =
  | 'safari-menu' // iPhone, iOS 27 on: Share is in the menu at the left of the address bar
  | 'safari-more' // iPhone, iOS 26: Share is behind the ••• button
  | 'safari' // iPhone, before iOS 26: Share is on the toolbar
  | 'safari-ipad'
  | 'chrome-ios'
  | 'other-ios'
  | 'in-app-ios' // a page opened inside Instagram, Facebook and so on, which can't add anything
  | 'android'
  | 'in-app-android'

const IN_APP = /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|musical_ly|LinkedInApp|Pinterest|GSA\//

/** Which steps fit this browser, or null on a computer, where there's no Home Screen. */
export function browserFrom(ua: string, touchPoints: number): Browser | null {
  if (/Android/.test(ua)) return IN_APP.test(ua) || /; wv\)/.test(ua) ? 'in-app-android' : 'android'
  // iPads say they're Macs, but no Mac has a touchscreen.
  const iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
  if (!iPad && !/iPhone|iPod/.test(ua)) return null
  if (IN_APP.test(ua)) return 'in-app-ios'
  if (/CriOS/.test(ua)) return 'chrome-ios'
  if (/FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo|Brave/.test(ua)) return 'other-ios'
  // Safari's own version number is the one to trust. The iOS version in the same text stopped at 18.
  const safari = Number(/Version\/(\d+)/.exec(ua)?.[1])
  if (!safari) return 'in-app-ios'
  if (iPad) return 'safari-ipad'
  return safari >= 27 ? 'safari-menu' : safari === 26 ? 'safari-more' : 'safari'
}

/** Chrome on Android hands this over when it can add the app itself, no steps needed. */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>
}

interface Install {
  browser: Browser | null
  /** Running from the Home Screen, or the player says it's there. */
  added: boolean
  prompt: InstallPrompt | null
  markAdded(): void
}

const KEY = 'chess-tutor:on-home-screen'

const openedFromHomeScreen = () =>
  (navigator as { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches

const remembered = () => {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    return false
  }
}

export const useInstall = create<Install>()((set) => ({
  browser: null,
  added: true,
  prompt: null,
  markAdded() {
    set({ added: true, prompt: null })
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      // Private browsing: it's hidden for this visit at least.
    }
  },
}))

/** Call once, before the first render: Chrome offers its prompt early and only once. */
export function watchInstall() {
  const { markAdded } = useInstall.getState()
  const browser = browserFrom(navigator.userAgent, navigator.maxTouchPoints)
  // On Android the app and the browser share storage, so opening the app also clears the card from the website.
  if (openedFromHomeScreen()) {
    // Browsers may clear a site's data when space runs short, unless it asks them not to. There's no copy of yours.
    void navigator.storage?.persist?.().catch(() => {})
    return markAdded()
  }
  useInstall.setState({ browser, added: remembered() })
  if (browser !== 'android') return
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    useInstall.setState({ prompt: e as InstallPrompt })
  })
  addEventListener('appinstalled', markAdded)
}
