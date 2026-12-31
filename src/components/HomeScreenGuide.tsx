import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useInstall, type Browser } from '../lib/install'
import { useStore } from '../store'
import './account.css'
import './install.css'

/** An offer to put the site on the Home Screen. Never there once it has been. */
export function HomeScreenCard() {
  const { browser, added, prompt } = useInstall()
  const [open, setOpen] = useState(false)
  if (!browser || added) return null

  const start = () => {
    if (!prompt) return setOpen(true)
    // A prompt works once. If they say no, the card shows the steps next time.
    useInstall.setState({ prompt: null })
    void prompt.prompt()
  }

  return (
    <>
      <button type="button" className="install-card slab" aria-haspopup={prompt ? undefined : 'dialog'} onClick={start}>
        <img src="./icon-192.png" alt="" width="44" height="44" />
        <span>
          <strong>Get the app</strong>
          Add it to your Home Screen
        </span>
        <svg viewBox="0 0 24 24" width="20" aria-hidden>
          <path d="m8 4 10 8-10 8z" fill="currentColor" />
        </svg>
      </button>
      {open && <Guide browser={browser} onClose={() => setOpen(false)} />}
    </>
  )
}

function Guide({ browser, onClose }: { browser: Browser; onClose: () => void }) {
  const markAdded = useInstall((s) => s.markAdded)
  const profile = useStore((s) => s.profile)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])

  const inApp = browser === 'in-app-ios' || browser === 'in-app-android'
  const android = browser === 'android'

  return (
    <dialog
      ref={dialog}
      className="account install"
      aria-labelledby="install-title"
      onClose={onClose}
      // A click on the dialog itself, not its contents, is a click on the backdrop.
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
    >
      <form method="dialog">
        <header>
          <h2 id="install-title" className="display">
            {inApp ? 'First, leave this app' : 'Add to Home Screen'}
          </h2>
          <button className="account-x" aria-label="Close">
            <svg viewBox="0 0 24 24" width="22" aria-hidden>
              <path d="m5 5 14 14M19 5 5 19" stroke="currentColor" strokeWidth="3.500" />
            </svg>
          </button>
        </header>
        <ol>
          {STEPS[browser].map(({ say, look }, i) => (
            <li key={i}>
              <b className="display" aria-hidden>
                {i + 1}
              </b>
              <div>{say}</div>
              {look}
            </li>
          ))}
        </ol>
        {!inApp && (
          <p className="account-hint">
            Then open Chess Tutor from its new icon.
            {!android && ' The app keeps its own saved games, so type your username again there.'}
            {!android && profile && ' Your Rematch progress stays in this browser.'}
          </p>
        )}
        <footer>
          {inApp ? (
            <button className="btn yellow">Got it</button>
          ) : (
            <>
              <button className="btn yellow" onClick={markAdded}>
                I’ve added it
              </button>
              <button className="btn ghost">Not now</button>
            </>
          )}
        </footer>
      </form>
    </dialog>
  )
}

/* What to look for on the screen */

const Icon = ({ children }: { children: ReactNode }) => (
  <span className="look" aria-hidden>
    <svg viewBox="0 0 24 24" width="26" fill="none" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  </span>
)

const share = (
  <Icon>
    <path d="M8.500 9.500H6.500v11h11v-11h-2M12 14.500v-11M8.500 6.500 12 3l3.500 3.500" />
  </Icon>
)
const addSquare = (
  <Icon>
    <rect x="3.500" y="3.500" width="17" height="17" rx="4" />
    <path d="M12 8v8M8 12h8" />
  </Icon>
)
const dots = (
  <Icon>
    <path d="M12 5v.01M12 12v.01M12 19v.01" strokeWidth="3.500" />
  </Icon>
)
const check = (
  <Icon>
    <path d="m5 12.500 5 5 9-11" strokeWidth="3" />
  </Icon>
)

/** The bottom of Safari, with the button to tap picked out. */
const AddressBar = ({ tap }: { tap: 'menu' | 'more' }) => (
  <span className="bar" aria-hidden>
    <span className="bar-address">
      <i data-tap={tap === 'menu' || undefined}>
        <svg viewBox="0 0 24 24" width="20" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round">
          <path d="M5 7h14M5 12h14M5 17h9" />
        </svg>
      </i>
      {location.host}
    </span>
    {tap === 'more' && (
      <i data-tap>
        <svg viewBox="0 0 24 24" width="20" stroke="currentColor" strokeWidth="3.500" strokeLinecap="round">
          <path d="M5 12h.01M12 12h.01M19 12h.01" />
        </svg>
      </i>
    )}
  </span>
)

interface Step {
  say: ReactNode
  look?: ReactNode
}

const tapShare: Step = {
  say: (
    <p>
      Tap <strong>Share</strong>.
    </p>
  ),
  look: share,
}
const findIt: Step = {
  say: (
    <>
      <p>
        Tap <strong>Add to Home Screen</strong>.
      </p>
      <small>Not there? Scroll down, or tap View More.</small>
    </>
  ),
  look: addSquare,
}
const finish: Step = {
  say: (
    <p>
      Tap <strong>Add</strong>, at the top.
    </p>
  ),
  look: check,
}
/** From iOS 26 there's a switch that decides whether it opens as an app. */
const finishAsApp: Step = {
  say: (
    <p>
      Leave <strong>Open as Web App</strong> on, then tap <strong>Add</strong>.
    </p>
  ),
  look: check,
}
const alreadyShare = <small>If you can already see a Share button, tap that and skip step 2.</small>
const comeBack: Step = {
  say: (
    <p>
      Tap <strong>Get the app</strong> again there.
    </p>
  ),
}

const STEPS: Record<Browser, Step[]> = {
  'safari-menu': [
    {
      say: (
        <>
          <p>Tap the menu button at the left end of the address bar.</p>
          {alreadyShare}
        </>
      ),
      look: <AddressBar tap="menu" />,
    },
    tapShare,
    findIt,
    finishAsApp,
  ],
  'safari-more': [
    {
      say: (
        <>
          <p>
            Tap <strong>•••</strong> beside the address bar.
          </p>
          {alreadyShare}
        </>
      ),
      look: <AddressBar tap="more" />,
    },
    tapShare,
    findIt,
    finishAsApp,
  ],
  safari: [
    {
      say: (
        <p>
          Tap <strong>Share</strong> in Safari’s toolbar.
        </p>
      ),
      look: share,
    },
    findIt,
    finish,
  ],
  'safari-ipad': [
    {
      say: (
        <p>
          Tap <strong>Share</strong>, near the top right of the screen.
        </p>
      ),
      look: share,
    },
    findIt,
    finish,
  ],
  'chrome-ios': [
    {
      say: (
        <p>
          Tap <strong>Share</strong>, at the right end of the address bar.
        </p>
      ),
      look: share,
    },
    findIt,
    finish,
  ],
  'other-ios': [
    {
      say: (
        <p>
          Open your browser’s menu and tap <strong>Share</strong>.
        </p>
      ),
      look: share,
    },
    findIt,
    finish,
  ],
  'in-app-ios': [
    {
      say: (
        <>
          <p>
            Open this app’s menu and choose <strong>Open in Safari</strong>.
          </p>
          <small>It may say “Open in browser”. This app can’t add things to your Home Screen.</small>
        </>
      ),
    },
    comeBack,
  ],
  android: [
    {
      say: (
        <>
          <p>Open your browser’s menu.</p>
          <small>In Chrome it’s the three dots beside the address bar.</small>
        </>
      ),
      look: dots,
    },
    {
      say: (
        <p>
          Tap the option with <strong>Install</strong> or <strong>Add to Home screen</strong> in its name.
        </p>
      ),
      look: addSquare,
    },
    {
      say: (
        <p>
          Tap <strong>Install</strong> or <strong>Add</strong> to finish.
        </p>
      ),
      look: check,
    },
  ],
  'in-app-android': [
    {
      say: (
        <>
          <p>
            Open this app’s menu and choose <strong>Open in browser</strong>.
          </p>
          <small>It may name your browser, such as Chrome. This app can’t add things to your Home Screen.</small>
        </>
      ),
    },
    comeBack,
  ],
}
